from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.routes.auth import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.user import User
from app.models.writing import DailyNote
from app.schemas.writing import (
    DailyNoteCreate,
    DailyNoteDeleteResponse,
    DailyNoteListResponse,
    DailyNoteRead,
    DailyNoteUpdate,
    WritingFeedback,
)
from app.services.writing_ai import WritingAIServiceError, analyze_daily_note

router = APIRouter()


# Count the number of words in a daily note paragraph.
def _count_words(text: str) -> int:
    return len(text.split())


# Escape LIKE wildcard characters so user search text matches literally.
def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


# Convert a DailyNote ORM row into the API response schema with parsed AI feedback.
def _to_note_read(note: DailyNote) -> DailyNoteRead:
    parsed_feedback: WritingFeedback | None = None
    if isinstance(note.feedback_json, dict):
        try:
            parsed_feedback = WritingFeedback.model_validate(note.feedback_json)
        except ValidationError:
            parsed_feedback = None

    return DailyNoteRead(
        id=note.id,
        note_date=note.note_date,
        title=note.title,
        content=note.content,
        word_count=_count_words(note.content),
        corrected_text=note.corrected_text,
        feedback=parsed_feedback,
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


# Calculate the current consecutive-day writing streak ending today or yesterday.
def _calculate_streak_days(dates: list[date]) -> int:
    if not dates:
        return 0

    unique_dates = set(dates)
    today = date.today()
    if today in unique_dates:
        cursor = today
    elif (today - timedelta(days=1)) in unique_dates:
        cursor = today - timedelta(days=1)
    else:
        return 0

    streak = 0
    while cursor in unique_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


# Fetch a single daily note owned by the current user or raise a 404 error.
def _get_user_note_or_404(db: Session, user_id: int, note_id: int) -> DailyNote:
    note = db.scalar(
        select(DailyNote).where(
            DailyNote.id == note_id,
            DailyNote.user_id == user_id,
        )
    )
    if note is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Daily note card not found.",
        )
    return note


# Run the writing AI service and translate provider errors into FastAPI HTTP errors.
def _run_ai_feedback(
    *,
    title: str,
    content: str,
    english_level: str,
) -> WritingFeedback:
    settings = get_settings()
    try:
        return analyze_daily_note(
            title=title,
            content=content,
            english_level=english_level,
            settings=settings,
        )
    except WritingAIServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc


# List all daily note cards for the logged-in user (newest date first) with streak stats.
@router.get("/notes", response_model=DailyNoteListResponse)
def list_daily_notes(
    search: str | None = Query(default=None, max_length=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyNoteListResponse:
    all_dates = list(
        db.scalars(
            select(DailyNote.note_date).where(DailyNote.user_id == current_user.id)
        ).all()
    )
    reviewed_count = int(
        db.scalar(
            select(func.count(DailyNote.id)).where(
                DailyNote.user_id == current_user.id,
                DailyNote.corrected_text.is_not(None),
                DailyNote.feedback_json.is_not(None),
            )
        )
        or 0
    )

    query = select(DailyNote).where(DailyNote.user_id == current_user.id)
    if search and search.strip():
        pattern = f"%{_escape_like(search.strip())}%"
        query = query.where(
            or_(
                DailyNote.title.ilike(pattern, escape="\\"),
                DailyNote.content.ilike(pattern, escape="\\"),
            )
        )

    notes = list(
        db.scalars(query.order_by(DailyNote.note_date.desc(), DailyNote.id.desc())).all()
    )

    return DailyNoteListResponse(
        items=[_to_note_read(note) for note in notes],
        total=len(all_dates),
        streak_days=_calculate_streak_days(all_dates),
        reviewed_count=reviewed_count,
    )


# Create a new daily note card for any chosen date and optionally analyze it with AI.
@router.post("/notes", response_model=DailyNoteRead, status_code=status.HTTP_201_CREATED)
def create_daily_note(
    payload: DailyNoteCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyNoteRead:
    existing = db.scalar(
        select(DailyNote).where(
            DailyNote.user_id == current_user.id,
            DailyNote.note_date == payload.note_date,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"You already have a note card for {payload.note_date.isoformat()}. "
                "Open it to edit or choose another date."
            ),
        )

    feedback: WritingFeedback | None = None
    if payload.run_ai_review:
        feedback = _run_ai_feedback(
            title=payload.title,
            content=payload.content,
            english_level=current_user.english_level,
        )

    note = DailyNote(
        user_id=current_user.id,
        note_date=payload.note_date,
        title=payload.title,
        content=payload.content,
        corrected_text=feedback.corrected_text if feedback else None,
        feedback_json=feedback.model_dump() if feedback else None,
    )
    db.add(note)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"You already have a note card for {payload.note_date.isoformat()}. "
                "Open it to edit or choose another date."
            ),
        ) from exc

    db.refresh(note)
    return _to_note_read(note)


# Retrieve a single daily note card owned by the logged-in user.
@router.get("/notes/{note_id}", response_model=DailyNoteRead)
def get_daily_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyNoteRead:
    note = _get_user_note_or_404(db, current_user.id, note_id)
    return _to_note_read(note)


# Update a daily note card's date, title, or paragraph, and optionally refresh AI feedback.
@router.patch("/notes/{note_id}", response_model=DailyNoteRead)
def update_daily_note(
    note_id: int,
    payload: DailyNoteUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyNoteRead:
    note = _get_user_note_or_404(db, current_user.id, note_id)

    if payload.note_date is not None and payload.note_date != note.note_date:
        duplicate = db.scalar(
            select(DailyNote).where(
                DailyNote.user_id == current_user.id,
                DailyNote.note_date == payload.note_date,
                DailyNote.id != note.id,
            )
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Another note card already exists for {payload.note_date.isoformat()}. "
                    "Choose a different date."
                ),
            )
        note.note_date = payload.note_date

    if payload.title is not None:
        note.title = payload.title

    content_changed = False
    if payload.content is not None and payload.content != note.content:
        note.content = payload.content
        content_changed = True

    if payload.run_ai_review:
        feedback = _run_ai_feedback(
            title=note.title,
            content=note.content,
            english_level=current_user.english_level,
        )
        note.corrected_text = feedback.corrected_text
        note.feedback_json = feedback.model_dump()
    elif content_changed:
        # Clear outdated feedback when the paragraph changes without re-running AI.
        note.corrected_text = None
        note.feedback_json = None

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A note card already exists for that date.",
        ) from exc

    db.refresh(note)
    return _to_note_read(note)


# Run or refresh AI syntax analysis on an existing daily note card and store the lessons.
@router.post("/notes/{note_id}/analyze", response_model=DailyNoteRead)
def analyze_existing_daily_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyNoteRead:
    note = _get_user_note_or_404(db, current_user.id, note_id)
    feedback = _run_ai_feedback(
        title=note.title,
        content=note.content,
        english_level=current_user.english_level,
    )
    note.corrected_text = feedback.corrected_text
    note.feedback_json = feedback.model_dump()
    db.commit()
    db.refresh(note)
    return _to_note_read(note)


# Delete a daily note card owned by the logged-in user.
@router.delete("/notes/{note_id}", response_model=DailyNoteDeleteResponse)
def delete_daily_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyNoteDeleteResponse:
    note = _get_user_note_or_404(db, current_user.id, note_id)
    deleted_id = note.id
    db.delete(note)
    db.commit()
    return DailyNoteDeleteResponse(deleted_id=deleted_id)
