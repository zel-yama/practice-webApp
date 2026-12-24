from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class WordCategory(Base):
    __tablename__ = "word_categories"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_word_categories_user_name"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(40), nullable=False)
    is_fixed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    words: Mapped[list["SavedWord"]] = relationship(back_populates="category")


class SavedWord(Base):
    __tablename__ = "saved_words"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    category_id: Mapped[int] = mapped_column(
        ForeignKey("word_categories.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    word: Mapped[str] = mapped_column(String(60), nullable=False)
    meaning: Mapped[str] = mapped_column(String(300), nullable=False)
    example: Mapped[str] = mapped_column(String(400), nullable=False)
    mastery_level: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="new",
        server_default="new",
        index=True,
    )
    times_correct: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    times_wrong: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    last_played_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    category: Mapped[WordCategory] = relationship(back_populates="words")
