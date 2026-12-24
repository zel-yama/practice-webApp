from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.routes.auth import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.game import (
    CrosswordPuzzleResponse,
    GameResultCreate,
    GameResultResponse,
    GamesOverviewResponse,
    GameWordSource,
    MatchSprintRoundResponse,
    WordlePuzzleResponse,
)
from app.services.word_games import (
    WordGameServiceError,
    build_match_sprint_round,
    build_mini_crossword_puzzle,
    build_wordle_puzzle,
    get_games_overview,
    record_game_result,
)

router = APIRouter()


# Return Word Games hub stats: word mastery counts, game unlock states, personal bests, and recent sessions.
@router.get("/overview", response_model=GamesOverviewResponse)
def games_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GamesOverviewResponse:
    return get_games_overview(db=db, user_id=current_user.id)


# Generate a batch of buffer or random words for a 60-second Match Sprint round.
@router.get("/match-sprint", response_model=MatchSprintRoundResponse)
def get_match_sprint_round(
    batch_size: int = Query(default=15, ge=5, le=25),
    source: GameWordSource = Query(default="buffer"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MatchSprintRoundResponse:
    try:
        return build_match_sprint_round(
            db=db,
            user_id=current_user.id,
            batch_size=batch_size,
            source=source,
            english_level=current_user.english_level,
        )
    except WordGameServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


# Auto-generate an intersecting Mini Crossword puzzle from buffer or random single words.
@router.get("/mini-crossword", response_model=CrosswordPuzzleResponse)
def get_mini_crossword_puzzle(
    max_words: int = Query(default=6, ge=4, le=8),
    source: GameWordSource = Query(default="buffer"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CrosswordPuzzleResponse:
    try:
        return build_mini_crossword_puzzle(
            db=db,
            user_id=current_user.id,
            max_words=max_words,
            source=source,
            english_level=current_user.english_level,
        )
    except WordGameServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


# Pick a single word (4-10 letters) from the user's buffer or random bank for Wordle.
@router.get("/wordle", response_model=WordlePuzzleResponse)
def get_wordle_puzzle(
    exclude_word_id: int | None = Query(default=None, ge=1),
    source: GameWordSource = Query(default="buffer"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WordlePuzzleResponse:
    try:
        return build_wordle_puzzle(
            db=db,
            user_id=current_user.id,
            exclude_word_id=exclude_word_id,
            source=source,
            english_level=current_user.english_level,
        )
    except WordGameServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


# Record a finished game round, save the session score, and update word mastery counters.
@router.post(
    "/results",
    response_model=GameResultResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_game_result(
    payload: GameResultCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GameResultResponse:
    return record_game_result(db=db, user_id=current_user.id, payload=payload)
