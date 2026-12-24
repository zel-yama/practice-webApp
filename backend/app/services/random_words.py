"""Loader for the JSON-backed English word bank used in 'Random Words (Just Play)' mode."""

from dataclasses import dataclass
from functools import lru_cache
import json
from pathlib import Path
import random

RANDOM_WORDS_JSON_PATH = Path(__file__).resolve().parent.parent / "data" / "random_words.json"


@dataclass(frozen=True)
class RandomWordEntry:
    """Single curated vocabulary entry loaded from backend/app/data/random_words.json."""

    id: int
    word: str
    meaning: str
    example: str
    category_name: str
    level: str


LEVEL_NEIGHBORS: dict[str, set[str]] = {
    "A1": {"A1", "A2"},
    "A2": {"A1", "A2", "B1"},
    "B1": {"A2", "B1", "B2"},
    "B2": {"B1", "B2", "C1"},
    "C1": {"B2", "C1", "C2"},
    "C2": {"B2", "C1", "C2"},
}


# Load and cache all curated random words from the JSON file once into memory.
@lru_cache(maxsize=1)
def load_random_word_bank() -> tuple[RandomWordEntry, ...]:
    raw_items = json.loads(RANDOM_WORDS_JSON_PATH.read_text(encoding="utf-8"))
    return tuple(
        RandomWordEntry(
            id=index,
            word=str(item["word"]).strip(),
            meaning=str(item["meaning"]).strip(),
            example=str(item["example"]).strip(),
            category_name=str(item["category_name"]).strip(),
            level=str(item["level"]).strip().upper(),
        )
        for index, item in enumerate(raw_items, start=1)
    )


# Return the total number of curated random words available for Just Play mode.
def get_random_pool_size() -> int:
    return len(load_random_word_bank())


# Return a shuffled list of curated random words, prioritizing words near the user's CEFR level.
def pick_random_words_for_level(english_level: str | None = None) -> list[RandomWordEntry]:
    bank = load_random_word_bank()
    preferred_levels = LEVEL_NEIGHBORS.get((english_level or "").upper())
    if not preferred_levels:
        pool = list(bank)
        random.shuffle(pool)
        return pool

    primary = [entry for entry in bank if entry.level in preferred_levels]
    secondary = [entry for entry in bank if entry.level not in preferred_levels]
    random.shuffle(primary)
    random.shuffle(secondary)
    return primary + secondary
