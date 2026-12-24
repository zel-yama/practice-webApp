from pydantic import BaseModel, Field

from app.schemas.user import EnglishLevel

MAX_ADAPTED_PARAGRAPHS = 10
MAX_KEY_VOCABULARY_ITEMS = 6


class NewsArticle(BaseModel):
    id: str
    title: str
    summary: str
    content: str
    topic: str
    source: str
    url: str
    image_url: str | None = None
    published_at: str | None = None
    reading_time_minutes: int


class NewsFeedResponse(BaseModel):
    topic: str
    interests: list[str]
    english_level: str
    articles: list[NewsArticle]
    cached: bool


class NewsAdaptRequest(BaseModel):
    article_id: str = Field(min_length=1, max_length=300)
    title: str = Field(min_length=1, max_length=400)
    summary: str = Field(default="", max_length=1200)
    content: str = Field(min_length=10, max_length=25000)
    target_level: EnglishLevel | None = None


class AdaptedVocabularyItem(BaseModel):
    word: str
    meaning: str
    example: str


class AdaptedNewsArticle(BaseModel):
    article_id: str
    target_level: EnglishLevel
    level_label: str
    adapted_title: str
    adapted_summary: str
    adapted_paragraphs: list[str]
    key_vocabulary: list[AdaptedVocabularyItem] = []
    reading_time_minutes: int
    ai_source: str
    ai_model: str
    cached: bool = False
