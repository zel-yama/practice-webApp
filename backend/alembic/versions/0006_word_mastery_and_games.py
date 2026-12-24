"""add word mastery columns and word_game_sessions table

Revision ID: 0006_word_mastery_and_games
Revises: 0005_create_daily_notes_table
Create Date: 2026-12-24 12:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0006_word_mastery_and_games"
down_revision: Union[str, None] = "0005_create_daily_notes_table"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# Add mastery tracking columns to saved_words and create the word_game_sessions table.
def upgrade() -> None:
    op.add_column(
        "saved_words",
        sa.Column(
            "mastery_level",
            sa.String(length=16),
            server_default="new",
            nullable=False,
        ),
    )
    op.add_column(
        "saved_words",
        sa.Column(
            "times_correct",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
    )
    op.add_column(
        "saved_words",
        sa.Column(
            "times_wrong",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
    )
    op.add_column(
        "saved_words",
        sa.Column("last_played_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        op.f("ix_saved_words_mastery_level"),
        "saved_words",
        ["mastery_level"],
        unique=False,
    )

    op.create_table(
        "word_game_sessions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("game_type", sa.String(length=32), nullable=False),
        sa.Column("score", sa.Integer(), server_default="0", nullable=False),
        sa.Column("words_practiced", sa.Integer(), server_default="0", nullable=False),
        sa.Column("correct_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("wrong_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("duration_seconds", sa.Integer(), server_default="0", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_word_game_sessions_id"),
        "word_game_sessions",
        ["id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_word_game_sessions_user_id"),
        "word_game_sessions",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_word_game_sessions_game_type"),
        "word_game_sessions",
        ["game_type"],
        unique=False,
    )


# Drop word_game_sessions and remove mastery columns from saved_words on rollback.
def downgrade() -> None:
    op.drop_index(op.f("ix_word_game_sessions_game_type"), table_name="word_game_sessions")
    op.drop_index(op.f("ix_word_game_sessions_user_id"), table_name="word_game_sessions")
    op.drop_index(op.f("ix_word_game_sessions_id"), table_name="word_game_sessions")
    op.drop_table("word_game_sessions")

    op.drop_index(op.f("ix_saved_words_mastery_level"), table_name="saved_words")
    op.drop_column("saved_words", "last_played_at")
    op.drop_column("saved_words", "times_wrong")
    op.drop_column("saved_words", "times_correct")
    op.drop_column("saved_words", "mastery_level")
