from datetime import datetime
import re

from pydantic import BaseModel, Field, field_validator

DEFAULT_FIXED_CATEGORIES: tuple[str, ...] = (
    "Daily Life",
    "Work & Business",
    "Travel",
    "Academic & Tech",
    "Idioms & Phrases",
)

MAX_CUSTOM_CATEGORIES = 5
MAX_WORDS_PER_USER = 200
MAX_CATEGORY_NAME_LENGTH = 40
MAX_WORD_LENGTH = 60
MAX_MEANING_LENGTH = 300
MAX_EXAMPLE_LENGTH = 400

LETTER_PATTERN = re.compile(r"[A-Za-z]")


# Normalize extra whitespace inside a string into single spaces and trim both ends.
def _normalize_spaces(value: str) -> str:
    return " ".join(value.split()).strip()


class WordCategoryWrite(BaseModel):
    name: str = Field(min_length=2, max_length=MAX_CATEGORY_NAME_LENGTH)

    # Clean the category name and ensure it contains at least one letter and fits the limits.
    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = _normalize_spaces(value)
        if len(cleaned) < 2:
            raise ValueError("Category name must be at least 2 characters.")
        if len(cleaned) > MAX_CATEGORY_NAME_LENGTH:
            raise ValueError(
                f"Category name must be {MAX_CATEGORY_NAME_LENGTH} characters or fewer."
            )
        if not LETTER_PATTERN.search(cleaned):
            raise ValueError("Category name must include at least one letter.")
        return cleaned


class WordCategoryRead(BaseModel):
    id: int
    name: str
    is_fixed: bool
    word_count: int
    created_at: datetime


class WordCategoryListResponse(BaseModel):
    categories: list[WordCategoryRead]
    fixed_count: int
    custom_count: int
    max_custom_categories: int
    total_words: int
    max_words: int


class WordCategoryDeleteResponse(BaseModel):
    deleted_id: int
    moved_words_count: int
    fallback_category_name: str


class SavedWordWrite(BaseModel):
    word: str = Field(min_length=1, max_length=MAX_WORD_LENGTH)
    meaning: str = Field(min_length=2, max_length=MAX_MEANING_LENGTH)
    example: str = Field(min_length=3, max_length=MAX_EXAMPLE_LENGTH)
    category_id: int = Field(ge=1)

    # Trim spaces and validate that the word has letters and respects the max length.
    @field_validator("word")
    @classmethod
    def validate_word(cls, value: str) -> str:
        cleaned = _normalize_spaces(value)
        if not cleaned:
            raise ValueError("Word cannot be empty.")
        if len(cleaned) > MAX_WORD_LENGTH:
            raise ValueError(f"Word must be {MAX_WORD_LENGTH} characters or fewer.")
        if not LETTER_PATTERN.search(cleaned):
            raise ValueError("Word must include at least one letter.")
        return cleaned

    # Clean the meaning text and verify it meets the minimum and maximum length rules.
    @field_validator("meaning")
    @classmethod
    def validate_meaning(cls, value: str) -> str:
        cleaned = _normalize_spaces(value)
        if len(cleaned) < 2:
            raise ValueError("Meaning must be at least 2 characters.")
        if len(cleaned) > MAX_MEANING_LENGTH:
            raise ValueError(f"Meaning must be {MAX_MEANING_LENGTH} characters or fewer.")
        return cleaned

    # Clean the example sentence and verify it meets the minimum and maximum length rules.
    @field_validator("example")
    @classmethod
    def validate_example(cls, value: str) -> str:
        cleaned = _normalize_spaces(value)
        if len(cleaned) < 3:
            raise ValueError("Example sentence must be at least 3 characters.")
        if len(cleaned) > MAX_EXAMPLE_LENGTH:
            raise ValueError(
                f"Example sentence must be {MAX_EXAMPLE_LENGTH} characters or fewer."
            )
        return cleaned


class SavedWordRead(BaseModel):
    id: int
    word: str
    meaning: str
    example: str
    category_id: int
    category_name: str
    category_is_fixed: bool
    mastery_level: str = "new"
    times_correct: int = 0
    times_wrong: int = 0
    created_at: datetime
    updated_at: datetime


class SavedWordListResponse(BaseModel):
    items: list[SavedWordRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    total_user_words: int
    max_words: int


class SavedWordDeleteResponse(BaseModel):
    deleted_id: int
