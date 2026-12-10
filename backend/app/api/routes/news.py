from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.routes.auth import get_current_user
from app.core.config import get_settings
from app.models.user import User
from app.schemas.news import NewsFeedResponse
from app.services.news import (
    INTEREST_TO_GUARDIAN_SECTION,
    NewsServiceError,
    fetch_guardian_news,
)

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
