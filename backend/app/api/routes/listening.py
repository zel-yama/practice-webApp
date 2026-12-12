from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.routes.auth import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.listening import AccentFilter, ListeningSearchResponse
from app.services.listening import (
    fetch_pronunciation,
    normalize_search_query,
    search_listening_clips,
)

router = APIRouter()


# Search dictionary pronunciation and indexed YouTube clips for an English word or short phrase.
@router.get("/search", response_model=ListeningSearchResponse)
def search_listening(
    word: str = Query(..., min_length=1, max_length=60),
    accent: AccentFilter = Query(default="all"),
    limit: int = Query(default=10, ge=1, le=25),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ListeningSearchResponse:
    _ = current_user
    cleaned_word = normalize_search_query(word)
    if not cleaned_word:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a word or short phrase to search.",
        )

    pronunciation = fetch_pronunciation(cleaned_word, preferred_accent=accent)
    clips, total_clips, indexed_video_count = search_listening_clips(
        db=db,
        query=cleaned_word,
        accent=accent,
        limit=limit,
    )

    return ListeningSearchResponse(
        query=cleaned_word,
        accent=accent,
        pronunciation=pronunciation,
        clips=clips,
        total_clips=total_clips,
        indexed_video_count=indexed_video_count,
    )
