from typing import cast

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.routes.auth import get_current_user
from app.core.config import get_settings
from app.models.user import User
from app.schemas.news import AdaptedNewsArticle, NewsAdaptRequest, NewsFeedResponse
from app.schemas.user import EnglishLevel
from app.services.news import (
    INTEREST_TO_GUARDIAN_SECTION,
    NewsServiceError,
    fetch_guardian_news,
)
from app.services.news_adapt import NewsAdaptServiceError, adapt_news_article

router = APIRouter()


# Return English news articles from The Guardian matched to the logged-in user's interests
# (or filtered to a single interest topic when `topic` is specified).
@router.get("", response_model=NewsFeedResponse)
def get_personalized_news(
    topic: str = Query(default="all"),
    limit: int = Query(default=12, ge=1, le=20),
    refresh: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
) -> NewsFeedResponse:
    cleaned_topic = topic.strip().lower() or "all"
    user_interests = list(current_user.interests or [])

    if cleaned_topic == "all":
        target_interests = user_interests or ["world"]
    else:
        if cleaned_topic not in INTEREST_TO_GUARDIAN_SECTION:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported news topic: {cleaned_topic}",
            )
        target_interests = [cleaned_topic]

    settings = get_settings()
    try:
        articles, cached = fetch_guardian_news(
            interests=target_interests,
            api_key=settings.guardian_api_key,
            limit=limit,
            cache_ttl_seconds=settings.news_cache_ttl_seconds,
            force_refresh=refresh,
        )
    except NewsServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    return NewsFeedResponse(
        topic=cleaned_topic,
        interests=target_interests,
        english_level=current_user.english_level,
        articles=articles,
        cached=cached,
    )


# Adapt a news article to the logged-in user's CEFR English level (or a chosen preview level).
@router.post("/adapt", response_model=AdaptedNewsArticle)
def adapt_news_for_user(
    payload: NewsAdaptRequest,
    current_user: User = Depends(get_current_user),
) -> AdaptedNewsArticle:
    valid_levels = {"A1", "A2", "B1", "B2", "C1", "C2"}
    user_level = (current_user.english_level or "B1").upper()
    default_level = cast(EnglishLevel, user_level if user_level in valid_levels else "B1")
    target_level: EnglishLevel = payload.target_level or default_level

    settings = get_settings()
    try:
        return adapt_news_article(
            article_id=payload.article_id,
            title=payload.title,
            summary=payload.summary,
            content=payload.content,
            target_level=target_level,
            settings=settings,
        )
    except NewsAdaptServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
