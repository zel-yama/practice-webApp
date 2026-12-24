from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

GameType = Literal["match_sprint", "mini_crossword", "buffer_wordle"]
GameWordSource = Literal["buffer", "random"]
MasteryLevel = Literal["new", "learning", "mastered"]
CrosswordDirection = Literal["across", "down"]

MATCH_SPRINT_MIN_WORDS = 5
MINI_CROSSWORD_MIN_WORDS = 4
BUFFER_WORDLE_MIN_WORDS = 3


class GameSessionRead(BaseModel):
    id: int
    game_type: GameType
    score: int
    words_practiced: int
    correct_count: int
    wrong_count: int
    duration_seconds: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class GameUnlockStatus(BaseModel):
    game_type: GameType
    title: str
    subtitle: str
    unlocked: bool
    required_words: int
    eligible_words: int
    requirement_note: str
    best_score: int
    sessions_played: int


class GamesOverviewResponse(BaseModel):
    total_words: int
    max_words: int
    new_count: int
    learning_count: int
    mastered_count: int
    total_sessions: int
    buffer_empty: bool
    has_unlocked_buffer_game: bool
    recommended_source: GameWordSource
    random_pool_size: int
    games: list[GameUnlockStatus]
    recent_sessions: list[GameSessionRead]


class MatchSprintCard(BaseModel):
    word_id: int
    word: str
    meaning: str
    example: str
    category_name: str
    mastery_level: MasteryLevel


class MatchSprintRoundResponse(BaseModel):
    source: GameWordSource = "buffer"
    cards: list[MatchSprintCard]
    time_limit_seconds: int = 60


class CrosswordPlacedWord(BaseModel):
    number: int
    direction: CrosswordDirection
    word_id: int
    answer: str
    row: int
    col: int
    length: int
    meaning: str
    blanked_example: str
    category_name: str


class CrosswordPuzzleResponse(BaseModel):
    source: GameWordSource = "buffer"
    rows: int
    cols: int
    words: list[CrosswordPlacedWord]
    letter_bank: list[str]


class WordlePuzzleResponse(BaseModel):
    source: GameWordSource = "buffer"
    word_id: int
    answer: str
    length: int
    meaning: str
    blanked_example: str
    category_name: str
    mastery_level: MasteryLevel
    audio_url: str


class WordOutcomeItem(BaseModel):
    word_id: int = Field(ge=1)
    correct: bool


class GameResultCreate(BaseModel):
    game_type: GameType
    source: GameWordSource = "buffer"
    score: int = Field(ge=0, le=100000)
    duration_seconds: int = Field(default=0, ge=0, le=7200)
    outcomes: list[WordOutcomeItem] = Field(min_length=1, max_length=100)


class GameResultResponse(BaseModel):
    session: GameSessionRead
    newly_mastered_words: list[str]
    new_count: int
    learning_count: int
    mastered_count: int
