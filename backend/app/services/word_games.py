"""Word Buffer Games engine: spaced-repetition word selection, crossword builder, and mastery tracking."""

from dataclasses import dataclass
from datetime import datetime, timezone
import random
import re
from typing import Any, cast
from urllib.parse import urlencode

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.game import WordGameSession
from app.models.word import SavedWord
from app.schemas.game import (
    BUFFER_WORDLE_MIN_WORDS,
    MATCH_SPRINT_MIN_WORDS,
    MINI_CROSSWORD_MIN_WORDS,
    CrosswordDirection,
    CrosswordPlacedWord,
    CrosswordPuzzleResponse,
    GameResultCreate,
    GameResultResponse,
    GameSessionRead,
    GamesOverviewResponse,
    GameType,
    GameUnlockStatus,
    GameWordSource,
    MasteryLevel,
    MatchSprintCard,
    MatchSprintRoundResponse,
    WordlePuzzleResponse,
)
from app.schemas.word import MAX_WORDS_PER_USER
from app.services.random_words import (
    get_random_pool_size,
    pick_random_words_for_level,
)

CROSSWORD_WORD_PATTERN = re.compile(r"^[A-Za-z]{3,12}$")
WORDLE_WORD_PATTERN = re.compile(r"^[A-Za-z]{4,10}$")


@dataclass(frozen=True)
class _GameWordItem:
    """Unified word shape so buffer words and random words share the same puzzle builders."""

    word_id: int
    word: str
    meaning: str
    example: str
    category_name: str
    mastery_level: MasteryLevel


class WordGameServiceError(Exception):
    """Error raised when a word game cannot be generated or saved."""

    # Store both a user-friendly error message and an HTTP status code for FastAPI.
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


# Compute a word's mastery state ('new', 'learning', or 'mastered') from its play counters.
def compute_mastery_level(times_correct: int, times_wrong: int) -> MasteryLevel:
    if times_correct >= 3 and times_correct >= times_wrong + 2:
        return "mastered"
    if times_correct + times_wrong > 0:
        return "learning"
    return "new"


# Check whether a saved word is a clean single English word eligible for Mini Crossword (3-12 letters).
def _is_crossword_eligible(word_text: str) -> bool:
    return bool(CROSSWORD_WORD_PATTERN.fullmatch(word_text.strip()))


# Check whether a saved word is a clean single English word eligible for Buffer Wordle (4-10 letters).
def _is_wordle_eligible(word_text: str) -> bool:
    return bool(WORDLE_WORD_PATTERN.fullmatch(word_text.strip()))


# Replace occurrences of the target word inside an example sentence with blanks so clues do not leak the answer.
def mask_word_in_example(example: str, word: str) -> str:
    cleaned_example = example.strip()
    cleaned_word = word.strip()
    if not cleaned_example or not cleaned_word:
        return cleaned_example

    pattern = re.compile(rf"\b{re.escape(cleaned_word)}\w*\b", re.IGNORECASE)
    masked = pattern.sub("____", cleaned_example)
    if masked != cleaned_example:
        return masked

    # Fallback substring replacement if word boundaries did not match (e.g. punctuation).
    fallback = re.compile(re.escape(cleaned_word), re.IGNORECASE)
    return fallback.sub("____", cleaned_example)


# Load all of a user's saved words along with their category relationships in one query.
def _load_user_words(db: Session, user_id: int) -> list[SavedWord]:
    return list(
        db.scalars(
            select(SavedWord)
            .options(selectinload(SavedWord.category))
            .where(SavedWord.user_id == user_id)
            .order_by(SavedWord.id.asc())
        ).all()
    )


# Sort words so weak, unplayed, and least-recently-practiced entries surface first, with light randomness.
def _prioritize_words(words: list[SavedWord]) -> list[SavedWord]:
    def priority_key(item: SavedWord) -> tuple[int, int, float, float]:
        # Tier 0: missed more than mastered, Tier 1: brand new, Tier 2: learning, Tier 3: mastered.
        if item.times_wrong > item.times_correct:
            tier = 0
        elif item.mastery_level == "new":
            tier = 1
        elif item.mastery_level == "learning":
            tier = 2
        else:
            tier = 3

        weakness_score = item.times_correct - item.times_wrong
        last_ts = item.last_played_at.timestamp() if item.last_played_at else 0.0
        # Small random jitter keeps repeated rounds feeling fresh within the same priority band.
        return (tier, weakness_score, last_ts, random.random())

    return sorted(words, key=priority_key)


# Convert a SQLAlchemy SavedWord row into the lightweight shared word item format.
def _saved_word_to_game_item(item: SavedWord) -> _GameWordItem:
    level: MasteryLevel = cast(
        MasteryLevel,
        item.mastery_level if item.mastery_level in ("new", "learning", "mastered") else "new",
    )
    return _GameWordItem(
        word_id=item.id,
        word=item.word,
        meaning=item.meaning,
        example=item.example,
        category_name=item.category.name if item.category else "General",
        mastery_level=level,
    )


# Load prioritized words from either the user's Word Buffer or the curated Random Word Bank.
def _load_game_word_pool(
    db: Session,
    user_id: int,
    source: GameWordSource,
    english_level: str | None = None,
) -> list[_GameWordItem]:
    if source == "random":
        random_entries = pick_random_words_for_level(english_level=english_level)
        return [
            _GameWordItem(
                word_id=entry.id,
                word=entry.word,
                meaning=entry.meaning,
                example=entry.example,
                category_name=entry.category_name,
                mastery_level="new",
            )
            for entry in random_entries
        ]

    saved_words = _prioritize_words(_load_user_words(db, user_id))
    return [_saved_word_to_game_item(item) for item in saved_words]


# Count how many words are in each mastery bucket ('new', 'learning', 'mastered').
def _count_mastery_buckets(words: list[SavedWord]) -> tuple[int, int, int]:
    new_count = sum(1 for item in words if item.mastery_level == "new")
    learning_count = sum(1 for item in words if item.mastery_level == "learning")
    mastered_count = sum(1 for item in words if item.mastery_level == "mastered")
    return new_count, learning_count, mastered_count


# Build the Word Games Hub overview including unlock progress, mastery counts, and recent sessions.
def get_games_overview(db: Session, user_id: int) -> GamesOverviewResponse:
    words = _load_user_words(db, user_id)
    total_words = len(words)
    new_count, learning_count, mastered_count = _count_mastery_buckets(words)

    crossword_eligible = sum(1 for item in words if _is_crossword_eligible(item.word))
    wordle_eligible = sum(1 for item in words if _is_wordle_eligible(item.word))

    stats_rows = db.execute(
        select(
            WordGameSession.game_type,
            func.count(WordGameSession.id),
            func.coalesce(func.max(WordGameSession.score), 0),
        )
        .where(WordGameSession.user_id == user_id)
        .group_by(WordGameSession.game_type)
    ).all()
    stats_by_type: dict[str, tuple[int, int]] = {
        str(game_type): (int(played), int(best))
        for game_type, played, best in stats_rows
    }

    recent_rows = list(
        db.scalars(
            select(WordGameSession)
            .where(WordGameSession.user_id == user_id)
            .order_by(WordGameSession.created_at.desc(), WordGameSession.id.desc())
            .limit(8)
        ).all()
    )
    total_sessions = sum(played for played, _ in stats_by_type.values())

    games: list[GameUnlockStatus] = [
        GameUnlockStatus(
            game_type="match_sprint",
            title="Match Sprint",
            subtitle="Fast 60-second pair matching with combo streaks — works with words and idioms.",
            unlocked=total_words >= MATCH_SPRINT_MIN_WORDS,
            required_words=MATCH_SPRINT_MIN_WORDS,
            eligible_words=total_words,
            requirement_note=f"Needs {MATCH_SPRINT_MIN_WORDS} saved words or phrases",
            best_score=stats_by_type.get("match_sprint", (0, 0))[1],
            sessions_played=stats_by_type.get("match_sprint", (0, 0))[0],
        ),
        GameUnlockStatus(
            game_type="mini_crossword",
            title="Mini Crossword",
            subtitle="Auto-generated intersecting puzzle from your saved words using meaning & example clues.",
            unlocked=crossword_eligible >= MINI_CROSSWORD_MIN_WORDS,
            required_words=MINI_CROSSWORD_MIN_WORDS,
            eligible_words=crossword_eligible,
            requirement_note=f"Needs {MINI_CROSSWORD_MIN_WORDS} single words (3–12 letters)",
            best_score=stats_by_type.get("mini_crossword", (0, 0))[1],
            sessions_played=stats_by_type.get("mini_crossword", (0, 0))[0],
        ),
        GameUnlockStatus(
            game_type="buffer_wordle",
            title="My Buffer Wordle",
            subtitle="Guess a secret word from your buffer in 6 tries with optional meaning & audio clues.",
            unlocked=wordle_eligible >= BUFFER_WORDLE_MIN_WORDS,
            required_words=BUFFER_WORDLE_MIN_WORDS,
            eligible_words=wordle_eligible,
            requirement_note=f"Needs {BUFFER_WORDLE_MIN_WORDS} single words (4–10 letters)",
            best_score=stats_by_type.get("buffer_wordle", (0, 0))[1],
            sessions_played=stats_by_type.get("buffer_wordle", (0, 0))[0],
        ),
    ]

    buffer_empty = total_words == 0
    has_unlocked_buffer_game = any(game.unlocked for game in games)
    recommended_source: GameWordSource = "buffer" if has_unlocked_buffer_game else "random"

    return GamesOverviewResponse(
        total_words=total_words,
        max_words=MAX_WORDS_PER_USER,
        new_count=new_count,
        learning_count=learning_count,
        mastered_count=mastered_count,
        total_sessions=total_sessions,
        buffer_empty=buffer_empty,
        has_unlocked_buffer_game=has_unlocked_buffer_game,
        recommended_source=recommended_source,
        random_pool_size=get_random_pool_size(),
        games=games,
        recent_sessions=[GameSessionRead.model_validate(row) for row in recent_rows],
    )


# Generate a batch of words from the user's buffer or random bank for a Match Sprint round.
def build_match_sprint_round(
    db: Session,
    user_id: int,
    batch_size: int = 15,
    source: GameWordSource = "buffer",
    english_level: str | None = None,
) -> MatchSprintRoundResponse:
    items = _load_game_word_pool(
        db=db,
        user_id=user_id,
        source=source,
        english_level=english_level,
    )
    if source == "buffer" and len(items) < MATCH_SPRINT_MIN_WORDS:
        if len(items) == 0:
            raise WordGameServiceError(
                "Your Word Buffer is empty. Save words to memorize them, or switch to Random Words to play right away.",
                status_code=400,
            )
        raise WordGameServiceError(
            f"Save at least {MATCH_SPRINT_MIN_WORDS} words in your Word Buffer to play Match Sprint in Buffer mode, or switch to Random Words.",
            status_code=400,
        )

    selected = items[: min(batch_size, len(items))]
    random.shuffle(selected)

    cards = [
        MatchSprintCard(
            word_id=item.word_id,
            word=item.word,
            meaning=item.meaning,
            example=item.example,
            category_name=item.category_name,
            mastery_level=item.mastery_level,
        )
        for item in selected
    ]
    return MatchSprintRoundResponse(source=source, cards=cards, time_limit_seconds=60)


# Verify whether a candidate word can be placed cleanly on the crossword grid without collisions.
def _can_place_word(
    *,
    grid: dict[tuple[int, int], str],
    used_directions: dict[tuple[int, int], set[str]],
    answer: str,
    row: int,
    col: int,
    direction: CrosswordDirection,
    require_intersection: bool,
) -> int:
    dr, dc = (0, 1) if direction == "across" else (1, 0)

    # Cells right before the start and right after the end must stay empty so words do not merge.
    if (row - dr, col - dc) in grid or (row + dr * len(answer), col + dc * len(answer)) in grid:
        return -1

    intersections = 0
    for idx, ch in enumerate(answer):
        r = row + dr * idx
        c = col + dc * idx
        existing = grid.get((r, c))

        if existing is not None:
            if existing != ch or direction in used_directions.get((r, c), set()):
                return -1
            intersections += 1
        else:
            # Ensure non-intersecting parallel neighbors are empty to avoid unintended side-by-side letters.
            if (r - dc, c - dr) in grid or (r + dc, c + dr) in grid:
                return -1

    if require_intersection and intersections == 0:
        return -1
    return intersections


# Write a validated word placement into the mutable crossword grid and direction map.
def _place_word(
    *,
    grid: dict[tuple[int, int], str],
    used_directions: dict[tuple[int, int], set[str]],
    answer: str,
    row: int,
    col: int,
    direction: CrosswordDirection,
) -> None:
    dr, dc = (0, 1) if direction == "across" else (1, 0)
    for idx, ch in enumerate(answer):
        coord = (row + dr * idx, col + dc * idx)
        grid[coord] = ch
        used_directions.setdefault(coord, set()).add(direction)


# Try placing an ordered list of words into a compact intersecting crossword grid.
def _attempt_crossword_layout(
    ordered_words: list[tuple[_GameWordItem, str]],
    target_count: int,
) -> tuple[list[dict[str, Any]], int]:
    grid: dict[tuple[int, int], str] = {}
    used_directions: dict[tuple[int, int], set[str]] = {}
    placed: list[dict[str, Any]] = []
    total_intersections = 0

    first_word, first_answer = ordered_words[0]
    _place_word(
        grid=grid,
        used_directions=used_directions,
        answer=first_answer,
        row=0,
        col=0,
        direction="across",
    )
    placed.append(
        {
            "item": first_word,
            "answer": first_answer,
            "row": 0,
            "col": 0,
            "direction": "across",
        }
    )

    for item, answer in ordered_words[1:]:
        if len(placed) >= target_count:
            break

        best_candidate: tuple[int, int, int, CrosswordDirection] | None = None

        for idx, ch in enumerate(answer):
            for (gr, gc), existing_ch in list(grid.items()):
                if existing_ch != ch:
                    continue
                for direction in ("down", "across"):
                    dr, dc = (0, 1) if direction == "across" else (1, 0)
                    start_r = gr - dr * idx
                    start_c = gc - dc * idx
                    crossings = _can_place_word(
                        grid=grid,
                        used_directions=used_directions,
                        answer=answer,
                        row=start_r,
                        col=start_c,
                        direction=cast(CrosswordDirection, direction),
                        require_intersection=True,
                    )
                    if crossings > 0:
                        if best_candidate is None or crossings > best_candidate[0]:
                            best_candidate = (
                                crossings,
                                start_r,
                                start_c,
                                cast(CrosswordDirection, direction),
                            )

        if best_candidate is not None:
            crossings, start_r, start_c, direction = best_candidate
            _place_word(
                grid=grid,
                used_directions=used_directions,
                answer=answer,
                row=start_r,
                col=start_c,
                direction=direction,
            )
            placed.append(
                {
                    "item": item,
                    "answer": answer,
                    "row": start_r,
                    "col": start_c,
                    "direction": direction,
                }
            )
            total_intersections += crossings

    return placed, total_intersections


# Build a 4-to-6 word intersecting Mini Crossword puzzle from buffer or random single words.
def build_mini_crossword_puzzle(
    db: Session,
    user_id: int,
    max_words: int = 6,
    source: GameWordSource = "buffer",
    english_level: str | None = None,
) -> CrosswordPuzzleResponse:
    all_items = _load_game_word_pool(
        db=db,
        user_id=user_id,
        source=source,
        english_level=english_level,
    )
    eligible = [
        (item, item.word.strip().upper())
        for item in all_items
        if _is_crossword_eligible(item.word)
    ]

    if source == "buffer" and len(eligible) < MINI_CROSSWORD_MIN_WORDS:
        if len(all_items) == 0:
            raise WordGameServiceError(
                "Your Word Buffer is empty. Save single words to memorize them, or switch to Random Words to play right away.",
                status_code=400,
            )
        raise WordGameServiceError(
            f"Save at least {MINI_CROSSWORD_MIN_WORDS} single words (3–12 letters, no spaces) to play Mini Crossword in Buffer mode, or switch to Random Words.",
            status_code=400,
        )

    pool = eligible[: min(18, len(eligible))]
    target_count = min(max_words, len(pool))

    best_placed: list[dict[str, Any]] = []
    best_score = (-1, -1)

    # Run multiple layout attempts so we find a tightly connected intersecting grid.
    for attempt in range(18):
        candidate_order = list(pool)
        if attempt == 0:
            candidate_order.sort(key=lambda pair: len(pair[1]), reverse=True)
        else:
            random.shuffle(candidate_order)
            # Keep one of the longer words first so it offers more shared letters.
            top_slice = sorted(candidate_order[:5], key=lambda pair: len(pair[1]), reverse=True)
            candidate_order = top_slice + candidate_order[5:]

        placed, intersections = _attempt_crossword_layout(candidate_order, target_count)
        score = (len(placed), intersections)
        if score > best_score:
            best_score = score
            best_placed = placed
            if len(placed) >= target_count and intersections >= target_count - 1:
                break

    # If a small buffer has words without shared letters, add remaining words on separated rows cleanly.
    placed_ids = {entry["item"].word_id for entry in best_placed}
    if len(best_placed) < min(MINI_CROSSWORD_MIN_WORDS, len(pool)):
        max_row = max(
            entry["row"] + (len(entry["answer"]) - 1 if entry["direction"] == "down" else 0)
            for entry in best_placed
        )
        next_row = max_row + 2
        for item, answer in pool:
            if item.word_id in placed_ids:
                continue
            best_placed.append(
                {
                    "item": item,
                    "answer": answer,
                    "row": next_row,
                    "col": 0,
                    "direction": "across",
                }
            )
            placed_ids.add(item.word_id)
            next_row += 2
            if len(best_placed) >= MINI_CROSSWORD_MIN_WORDS:
                break

    # Shift coordinates so the bounding box starts cleanly at (0, 0).
    min_row = min(entry["row"] for entry in best_placed)
    min_col = min(entry["col"] for entry in best_placed)
    for entry in best_placed:
        entry["row"] -= min_row
        entry["col"] -= min_col

    rows = max(
        entry["row"] + (len(entry["answer"]) if entry["direction"] == "down" else 1)
        for entry in best_placed
    )
    cols = max(
        entry["col"] + (len(entry["answer"]) if entry["direction"] == "across" else 1)
        for entry in best_placed
    )

    # Number clues in standard crossword order (top-to-bottom, left-to-right), sharing numbers at the same start cell.
    best_placed.sort(key=lambda e: (e["row"], e["col"], 0 if e["direction"] == "across" else 1))
    cell_numbers: dict[tuple[int, int], int] = {}
    placed_models: list[CrosswordPlacedWord] = []
    letter_set: set[str] = set()

    for entry in best_placed:
        start_cell = (entry["row"], entry["col"])
        if start_cell not in cell_numbers:
            cell_numbers[start_cell] = len(cell_numbers) + 1
        clue_num = cell_numbers[start_cell]
        item: _GameWordItem = entry["item"]
        answer: str = entry["answer"]
        letter_set.update(answer)

        placed_models.append(
            CrosswordPlacedWord(
                number=clue_num,
                direction=cast(CrosswordDirection, entry["direction"]),
                word_id=item.word_id,
                answer=answer,
                row=entry["row"],
                col=entry["col"],
                length=len(answer),
                meaning=item.meaning,
                blanked_example=mask_word_in_example(item.example, item.word),
                category_name=item.category_name,
            )
        )

    return CrosswordPuzzleResponse(
        source=source,
        rows=rows,
        cols=cols,
        words=placed_models,
        letter_bank=sorted(letter_set),
    )


# Select one single word (4-10 letters) from the user's buffer or random bank for a Wordle puzzle.
def build_wordle_puzzle(
    db: Session,
    user_id: int,
    exclude_word_id: int | None = None,
    source: GameWordSource = "buffer",
    english_level: str | None = None,
) -> WordlePuzzleResponse:
    all_items = _load_game_word_pool(
        db=db,
        user_id=user_id,
        source=source,
        english_level=english_level,
    )
    eligible = [item for item in all_items if _is_wordle_eligible(item.word)]

    if source == "buffer" and len(eligible) < BUFFER_WORDLE_MIN_WORDS:
        if len(all_items) == 0:
            raise WordGameServiceError(
                "Your Word Buffer is empty. Save single words to memorize them, or switch to Random Words to play right away.",
                status_code=400,
            )
        raise WordGameServiceError(
            f"Save at least {BUFFER_WORDLE_MIN_WORDS} single words (4–10 letters, no spaces) to play Buffer Wordle, or switch to Random Words.",
            status_code=400,
        )

    candidates = [item for item in eligible if item.word_id != exclude_word_id] or eligible
    # Buffer mode focuses on top 5 highest-priority words; random mode draws from a wider shuffled slice.
    slice_limit = 5 if source == "buffer" else 15
    chosen = random.choice(candidates[: min(slice_limit, len(candidates))])
    answer = chosen.word.strip().upper()
    audio_url = f"/api/listening/audio?{urlencode({'word': chosen.word.strip(), 'accent': 'us'})}"

    return WordlePuzzleResponse(
        source=source,
        word_id=chosen.word_id,
        answer=answer,
        length=len(answer),
        meaning=chosen.meaning,
        blanked_example=mask_word_in_example(chosen.example, chosen.word),
        category_name=chosen.category_name,
        mastery_level=chosen.mastery_level,
        audio_url=audio_url,
    )


# Save a completed game session and update buffer word mastery only when playing in 'buffer' mode.
def record_game_result(
    db: Session,
    user_id: int,
    payload: GameResultCreate,
) -> GameResultResponse:
    now = datetime.now(timezone.utc)
    correct_count = 0
    wrong_count = 0
    practiced_ids: set[int] = set()
    newly_mastered: list[str] = []

    if payload.source == "random":
        # Random-mode rounds record session history/scores without touching the user's Word Buffer mastery.
        for outcome in payload.outcomes:
            practiced_ids.add(outcome.word_id)
            if outcome.correct:
                correct_count += 1
            else:
                wrong_count += 1
    else:
        requested_ids = list({outcome.word_id for outcome in payload.outcomes})
        word_rows = list(
            db.scalars(
                select(SavedWord).where(
                    SavedWord.user_id == user_id,
                    SavedWord.id.in_(requested_ids),
                )
            ).all()
        )
        words_by_id = {row.id: row for row in word_rows}

        for outcome in payload.outcomes:
            word_row = words_by_id.get(outcome.word_id)
            if word_row is None:
                continue

            previous_level = word_row.mastery_level
            practiced_ids.add(word_row.id)
            if outcome.correct:
                word_row.times_correct += 1
                correct_count += 1
            else:
                word_row.times_wrong += 1
                wrong_count += 1

            word_row.last_played_at = now
            word_row.mastery_level = compute_mastery_level(
                word_row.times_correct,
                word_row.times_wrong,
            )
            if previous_level != "mastered" and word_row.mastery_level == "mastered":
                if word_row.word not in newly_mastered:
                    newly_mastered.append(word_row.word)

    session_row = WordGameSession(
        user_id=user_id,
        game_type=cast(GameType, payload.game_type),
        score=payload.score,
        words_practiced=len(practiced_ids),
        correct_count=correct_count,
        wrong_count=wrong_count,
        duration_seconds=payload.duration_seconds,
    )
    db.add(session_row)
    db.commit()
    db.refresh(session_row)

    all_words = _load_user_words(db, user_id)
    new_count, learning_count, mastered_count = _count_mastery_buckets(all_words)

    return GameResultResponse(
        session=GameSessionRead.model_validate(session_row),
        newly_mastered_words=newly_mastered,
        new_count=new_count,
        learning_count=learning_count,
        mastered_count=mastered_count,
    )
