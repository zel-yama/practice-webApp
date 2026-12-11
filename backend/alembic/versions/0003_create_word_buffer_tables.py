"""create word_categories and saved_words tables

Revision ID: 0003_create_word_buffer_tables
Revises: 0002_add_user_interests
Create Date: 2026-12-11 15:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0003_create_word_buffer_tables"
down_revision: Union[str, None] = "0002_add_user_interests"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# Create the word_categories and saved_words tables for the Word Buffer feature.
def upgrade() -> None:
    op.create_table(
        "word_categories",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=40), nullable=False),
        sa.Column(
            "is_fixed",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "name", name="uq_word_categories_user_name"),
    )
    op.create_index(op.f("ix_word_categories_id"), "word_categories", ["id"], unique=False)
    op.create_index(
        op.f("ix_word_categories_user_id"),
        "word_categories",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "saved_words",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("category_id", sa.Integer(), nullable=False),
        sa.Column("word", sa.String(length=60), nullable=False),
        sa.Column("meaning", sa.String(length=300), nullable=False),
        sa.Column("example", sa.String(length=400), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["category_id"], ["word_categories.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_saved_words_id"), "saved_words", ["id"], unique=False)
    op.create_index(op.f("ix_saved_words_user_id"), "saved_words", ["user_id"], unique=False)
    op.create_index(
        op.f("ix_saved_words_category_id"),
        "saved_words",
        ["category_id"],
        unique=False,
    )


# Drop the saved_words and word_categories tables when rolling back this migration.
def downgrade() -> None:
    op.drop_index(op.f("ix_saved_words_category_id"), table_name="saved_words")
    op.drop_index(op.f("ix_saved_words_user_id"), table_name="saved_words")
    op.drop_index(op.f("ix_saved_words_id"), table_name="saved_words")
    op.drop_table("saved_words")

    op.drop_index(op.f("ix_word_categories_user_id"), table_name="word_categories")
    op.drop_index(op.f("ix_word_categories_id"), table_name="word_categories")
    op.drop_table("word_categories")
