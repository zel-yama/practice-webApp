from datetime import date, datetime
import re

from pydantic import BaseModel, Field, field_validator

MAX_NOTE_TITLE_LENGTH = 120
MIN_NOTE_CONTENT_LENGTH = 10
MAX_NOTE_CONTENT_LENGTH = 4000
MAX_LESSONS_PER_NOTE = 6
MAX_SYNTAX_RULES_PER_NOTE = 5
MAX_SUGGESTED_WORDS_PER_NOTE = 4

LETTER_PATTERN = re.compile(r"[A-Za-z]")


# Normalize extra whitespace on a single line (used for note titles).
def _normalize_single_line(value: str) -> str:
    return " ".join(value.split()).strip()


# Preserve paragraph breaks while trimming trailing spaces on each line.
def _normalize_note_content(value: str) -> str:
    normalized = value.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in normalized.split("\n")]
    return "\n".join(lines).strip()


class SyntaxRuleSummary(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    pattern: str = Field(min_length=1, max_length=180)
    short_tip: str = Field(min_length=1, max_length=240)


class WritingLesson(BaseModel):
    id: int = Field(ge=1)
    category: str = Field(min_length=1, max_length=60)
    rule_title: str = Field(min_length=1, max_length=100)
    rule_formula: str = Field(min_length=1, max_length=180)
    original_snippet: str = Field(min_length=1, max_length=300)
    corrected_snippet: str = Field(min_length=1, max_length=300)
    why_wrong: str = Field(min_length=1, max_length=360)
    quick_example: str = Field(min_length=1, max_length=240)


class SuggestedWord(BaseModel):
    word: str = Field(min_length=1, max_length=60)
    meaning: str = Field(min_length=2, max_length=300)
    example: str = Field(min_length=3, max_length=400)


class WritingFeedback(BaseModel):
    ai_source: str = Field(min_length=1, max_length=40)
    ai_model: str = Field(min_length=1, max_length=120)
    overall_encouragement: str = Field(min_length=1, max_length=320)
    corrected_text: str = Field(min_length=1, max_length=5000)
    natural_version: str = Field(min_length=1, max_length=5000)
    syntax_rules: list[SyntaxRuleSummary] = Field(default_factory=list)
    lessons: list[WritingLesson] = Field(default_factory=list)
    suggested_words: list[SuggestedWord] = Field(default_factory=list)


class DailyNoteCreate(BaseModel):
    note_date: date
    title: str = Field(min_length=2, max_length=MAX_NOTE_TITLE_LENGTH)
    content: str = Field(min_length=MIN_NOTE_CONTENT_LENGTH, max_length=MAX_NOTE_CONTENT_LENGTH)
    run_ai_review: bool = True

    # Clean the note title and make sure it has letters and fits length limits.
    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        cleaned = _normalize_single_line(value)
        if len(cleaned) < 2:
            raise ValueError("Title must be at least 2 characters.")
        if len(cleaned) > MAX_NOTE_TITLE_LENGTH:
            raise ValueError(f"Title must be {MAX_NOTE_TITLE_LENGTH} characters or fewer.")
        if not LETTER_PATTERN.search(cleaned):
            raise ValueError("Title must include at least one letter.")
        return cleaned

    # Clean the daily note paragraph while keeping line breaks intact.
    @field_validator("content")
    @classmethod
    def validate_content(cls, value: str) -> str:
        cleaned = _normalize_note_content(value)
        if len(cleaned) < MIN_NOTE_CONTENT_LENGTH:
            raise ValueError(
                f"Write at least {MIN_NOTE_CONTENT_LENGTH} characters so the AI can give helpful feedback."
            )
        if len(cleaned) > MAX_NOTE_CONTENT_LENGTH:
            raise ValueError(
                f"Daily note must be {MAX_NOTE_CONTENT_LENGTH} characters or fewer."
            )
        if not LETTER_PATTERN.search(cleaned):
            raise ValueError("Daily note must include English text.")
        return cleaned


class DailyNoteUpdate(BaseModel):
    note_date: date | None = None
    title: str | None = Field(default=None, min_length=2, max_length=MAX_NOTE_TITLE_LENGTH)
    content: str | None = Field(
        default=None,
        min_length=MIN_NOTE_CONTENT_LENGTH,
        max_length=MAX_NOTE_CONTENT_LENGTH,
    )
    run_ai_review: bool = False

    # Clean and validate an optional updated title.
    @field_validator("title")
    @classmethod
    def validate_optional_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _normalize_single_line(value)
        if len(cleaned) < 2:
            raise ValueError("Title must be at least 2 characters.")
        if len(cleaned) > MAX_NOTE_TITLE_LENGTH:
            raise ValueError(f"Title must be {MAX_NOTE_TITLE_LENGTH} characters or fewer.")
        if not LETTER_PATTERN.search(cleaned):
            raise ValueError("Title must include at least one letter.")
        return cleaned

    # Clean and validate an optional updated daily note paragraph.
    @field_validator("content")
    @classmethod
    def validate_optional_content(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _normalize_note_content(value)
        if len(cleaned) < MIN_NOTE_CONTENT_LENGTH:
            raise ValueError(
                f"Write at least {MIN_NOTE_CONTENT_LENGTH} characters so the AI can give helpful feedback."
            )
        if len(cleaned) > MAX_NOTE_CONTENT_LENGTH:
            raise ValueError(
                f"Daily note must be {MAX_NOTE_CONTENT_LENGTH} characters or fewer."
            )
        if not LETTER_PATTERN.search(cleaned):
            raise ValueError("Daily note must include English text.")
        return cleaned


class DailyNoteRead(BaseModel):
    id: int
    note_date: date
    title: str
    content: str
    word_count: int
    corrected_text: str | None = None
    feedback: WritingFeedback | None = None
    created_at: datetime
    updated_at: datetime


class DailyNoteListResponse(BaseModel):
    items: list[DailyNoteRead]
    total: int
    streak_days: int
    reviewed_count: int


class DailyNoteDeleteResponse(BaseModel):
    deleted_id: int
