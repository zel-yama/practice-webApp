from pydantic import BaseModel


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
