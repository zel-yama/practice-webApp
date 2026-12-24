import math

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, selectinload

from app.api.routes.auth import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.models.word import SavedWord, WordCategory
from app.schemas.word import (
    DEFAULT_FIXED_CATEGORIES,
    MAX_CUSTOM_CATEGORIES,
    MAX_WORDS_PER_USER,
    SavedWordDeleteResponse,
    SavedWordListResponse,
    SavedWordRead,
    SavedWordWrite,
    WordCategoryDeleteResponse,
    WordCategoryListResponse,
    WordCategoryRead,
    WordCategoryWrite,
)

router = APIRouter()


# Create the 5 fixed starter categories for a user if any of them are missing.
def _ensure_fixed_categories(db: Session, user_id: int) -> list[WordCategory]:
    existing_fixed = list(
        db.scalars(
            select(WordCategory)
            .where(WordCategory.user_id == user_id, WordCategory.is_fixed.is_(True))
            .order_by(WordCategory.id.asc())
        ).all()
    )
    existing_names = {cat.name.lower() for cat in existing_fixed}

    created_any = False
    for name in DEFAULT_FIXED_CATEGORIES:
        if name.lower() not in existing_names:
            db.add(WordCategory(user_id=user_id, name=name, is_fixed=True))
            created_any = True

    if created_any:
        db.commit()
        existing_fixed = list(
            db.scalars(
                select(WordCategory)
                .where(WordCategory.user_id == user_id, WordCategory.is_fixed.is_(True))
                .order_by(WordCategory.id.asc())
            ).all()
        )

    return existing_fixed


# Convert a SavedWord ORM model and its category into the API response schema.
def _to_word_read(word: SavedWord, category: WordCategory) -> SavedWordRead:
    return SavedWordRead(
        id=word.id,
        word=word.word,
        meaning=word.meaning,
        example=word.example,
        category_id=category.id,
        category_name=category.name,
        category_is_fixed=category.is_fixed,
        mastery_level=word.mastery_level,
        times_correct=word.times_correct,
        times_wrong=word.times_wrong,
        created_at=word.created_at,
        updated_at=word.updated_at,
    )


# Count how many total words the user currently has stored in their buffer.
def _count_user_words(db: Session, user_id: int) -> int:
    return int(
        db.scalar(select(func.count(SavedWord.id)).where(SavedWord.user_id == user_id)) or 0
    )


# Find a single category owned by the user or raise a 404 HTTP error.
def _get_user_category_or_404(db: Session, user_id: int, category_id: int) -> WordCategory:
    category = db.scalar(
        select(WordCategory).where(
            WordCategory.id == category_id,
            WordCategory.user_id == user_id,
        )
    )
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found.",
        )
    return category


# List all fixed and custom categories for the current user along with word counts and limits.
@router.get("/categories", response_model=WordCategoryListResponse)
def list_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WordCategoryListResponse:
    _ensure_fixed_categories(db, current_user.id)

    categories = list(
        db.scalars(
            select(WordCategory)
            .where(WordCategory.user_id == current_user.id)
            .order_by(WordCategory.is_fixed.desc(), WordCategory.id.asc())
        ).all()
    )

    counts_rows = db.execute(
        select(SavedWord.category_id, func.count(SavedWord.id))
        .where(SavedWord.user_id == current_user.id)
        .group_by(SavedWord.category_id)
    ).all()
    counts_by_category = {int(cat_id): int(count) for cat_id, count in counts_rows}

    category_items = [
        WordCategoryRead(
            id=cat.id,
            name=cat.name,
            is_fixed=cat.is_fixed,
            word_count=counts_by_category.get(cat.id, 0),
            created_at=cat.created_at,
        )
        for cat in categories
    ]

    fixed_count = sum(1 for cat in categories if cat.is_fixed)
    custom_count = sum(1 for cat in categories if not cat.is_fixed)
    total_words = sum(counts_by_category.values())

    return WordCategoryListResponse(
        categories=category_items,
        fixed_count=fixed_count,
        custom_count=custom_count,
        max_custom_categories=MAX_CUSTOM_CATEGORIES,
        total_words=total_words,
        max_words=MAX_WORDS_PER_USER,
    )


# Create a new custom word category if the user has not reached the custom category limit.
@router.post(
    "/categories",
    response_model=WordCategoryRead,
    status_code=status.HTTP_201_CREATED,
)
def create_category(
    payload: WordCategoryWrite,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WordCategoryRead:
    _ensure_fixed_categories(db, current_user.id)

    custom_count = int(
        db.scalar(
            select(func.count(WordCategory.id)).where(
                WordCategory.user_id == current_user.id,
                WordCategory.is_fixed.is_(False),
            )
        )
        or 0
    )
    if custom_count >= MAX_CUSTOM_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can create up to {MAX_CUSTOM_CATEGORIES} custom categories.",
        )

    duplicate = db.scalar(
        select(WordCategory).where(
            WordCategory.user_id == current_user.id,
            func.lower(WordCategory.name) == payload.name.lower(),
        )
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A category with this name already exists.",
        )

    category = WordCategory(
        user_id=current_user.id,
        name=payload.name,
        is_fixed=False,
    )
    db.add(category)
    db.commit()
    db.refresh(category)

    return WordCategoryRead(
        id=category.id,
        name=category.name,
        is_fixed=category.is_fixed,
        word_count=0,
        created_at=category.created_at,
    )


# Rename an existing custom category owned by the current user.
@router.put("/categories/{category_id}", response_model=WordCategoryRead)
def update_category(
    category_id: int,
    payload: WordCategoryWrite,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WordCategoryRead:
    category = _get_user_category_or_404(db, current_user.id, category_id)
    if category.is_fixed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fixed categories cannot be renamed.",
        )

    duplicate = db.scalar(
        select(WordCategory).where(
            WordCategory.user_id == current_user.id,
            WordCategory.id != category.id,
            func.lower(WordCategory.name) == payload.name.lower(),
        )
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A category with this name already exists.",
        )

    category.name = payload.name
    db.commit()
    db.refresh(category)

    word_count = int(
        db.scalar(
            select(func.count(SavedWord.id)).where(
                SavedWord.user_id == current_user.id,
                SavedWord.category_id == category.id,
            )
        )
        or 0
    )

    return WordCategoryRead(
        id=category.id,
        name=category.name,
        is_fixed=category.is_fixed,
        word_count=word_count,
        created_at=category.created_at,
    )


# Delete a custom category and safely move any words inside it to the default fixed category.
@router.delete("/categories/{category_id}", response_model=WordCategoryDeleteResponse)
def delete_category(
    category_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WordCategoryDeleteResponse:
    fixed_categories = _ensure_fixed_categories(db, current_user.id)
    category = _get_user_category_or_404(db, current_user.id, category_id)

    if category.is_fixed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fixed categories cannot be deleted.",
        )

    fallback = fixed_categories[0]
    moved_words_count = int(
        db.scalar(
            select(func.count(SavedWord.id)).where(
                SavedWord.user_id == current_user.id,
                SavedWord.category_id == category.id,
            )
        )
        or 0
    )

    if moved_words_count > 0:
        db.execute(
            update(SavedWord)
            .where(
                SavedWord.user_id == current_user.id,
                SavedWord.category_id == category.id,
            )
            .values(category_id=fallback.id)
        )

    db.delete(category)
    db.commit()

    return WordCategoryDeleteResponse(
        deleted_id=category_id,
        moved_words_count=moved_words_count,
        fallback_category_name=fallback.name,
    )


# List paginated words from the user's buffer, optionally filtered by category and search query.
@router.get("", response_model=SavedWordListResponse)
def list_words(
    category_id: int | None = Query(default=None, ge=1),
    search: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=9, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavedWordListResponse:
    _ensure_fixed_categories(db, current_user.id)

    filters = [SavedWord.user_id == current_user.id]
    if category_id is not None:
        _get_user_category_or_404(db, current_user.id, category_id)
        filters.append(SavedWord.category_id == category_id)

    cleaned_search = (search or "").strip()
    if cleaned_search:
        pattern = f"%{cleaned_search}%"
        filters.append(
            or_(
                SavedWord.word.ilike(pattern),
                SavedWord.meaning.ilike(pattern),
                SavedWord.example.ilike(pattern),
            )
        )

    total = int(db.scalar(select(func.count(SavedWord.id)).where(*filters)) or 0)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size

    rows = list(
        db.scalars(
            select(SavedWord)
            .options(selectinload(SavedWord.category))
            .where(*filters)
            .order_by(SavedWord.created_at.desc(), SavedWord.id.desc())
            .offset(offset)
            .limit(page_size)
        ).all()
    )

    items = [_to_word_read(row, row.category) for row in rows]
    total_user_words = _count_user_words(db, current_user.id)

    return SavedWordListResponse(
        items=items,
        total=total,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
        total_user_words=total_user_words,
        max_words=MAX_WORDS_PER_USER,
    )


# Save a new word into the current user's Word Buffer after checking duplicates and buffer size.
@router.post("", response_model=SavedWordRead, status_code=status.HTTP_201_CREATED)
def create_word(
    payload: SavedWordWrite,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavedWordRead:
    _ensure_fixed_categories(db, current_user.id)

    total_user_words = _count_user_words(db, current_user.id)
    if total_user_words >= MAX_WORDS_PER_USER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Word buffer is full (maximum {MAX_WORDS_PER_USER} words).",
        )

    category = _get_user_category_or_404(db, current_user.id, payload.category_id)

    duplicate = db.scalar(
        select(SavedWord).where(
            SavedWord.user_id == current_user.id,
            func.lower(SavedWord.word) == payload.word.lower(),
        )
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This word is already in your Word Buffer.",
        )

    saved_word = SavedWord(
        user_id=current_user.id,
        category_id=category.id,
        word=payload.word,
        meaning=payload.meaning,
        example=payload.example,
    )
    db.add(saved_word)
    db.commit()
    db.refresh(saved_word)

    return _to_word_read(saved_word, category)


# Update an existing word's text, meaning, example sentence, or category.
@router.put("/{word_id}", response_model=SavedWordRead)
def update_word(
    word_id: int,
    payload: SavedWordWrite,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavedWordRead:
    saved_word = db.scalar(
        select(SavedWord).where(
            SavedWord.id == word_id,
            SavedWord.user_id == current_user.id,
        )
    )
    if saved_word is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Word not found.",
        )

    category = _get_user_category_or_404(db, current_user.id, payload.category_id)

    duplicate = db.scalar(
        select(SavedWord).where(
            SavedWord.user_id == current_user.id,
            SavedWord.id != saved_word.id,
            func.lower(SavedWord.word) == payload.word.lower(),
        )
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another entry with this word already exists in your buffer.",
        )

    saved_word.word = payload.word
    saved_word.meaning = payload.meaning
    saved_word.example = payload.example
    saved_word.category_id = category.id
    db.commit()
    db.refresh(saved_word)

    return _to_word_read(saved_word, category)


# Permanently delete a saved word from the current user's Word Buffer.
@router.delete("/{word_id}", response_model=SavedWordDeleteResponse)
def delete_word(
    word_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavedWordDeleteResponse:
    saved_word = db.scalar(
        select(SavedWord).where(
            SavedWord.id == word_id,
            SavedWord.user_id == current_user.id,
        )
    )
    if saved_word is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Word not found.",
        )

    db.delete(saved_word)
    db.commit()

    return SavedWordDeleteResponse(deleted_id=word_id)
