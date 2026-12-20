"""create daily_notes table

Revision ID: 0005_create_daily_notes_table
Revises: 0004_create_listening_tables
Create Date: 2026-12-20 19:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0005_create_daily_notes_table"
down_revision: Union[str, None] = "0004_create_listening_tables"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# Create the daily_notes table for the Writing Practice feature.
def upgrade() -> None:
    op.create_table(
        "daily_notes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("note_date", sa.Date(), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("corrected_text", sa.Text(), nullable=True),
        sa.Column("feedback_json", sa.JSON(), nullable=True),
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
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "note_date", name="uq_daily_notes_user_date"),
    )
    op.create_index(op.f("ix_daily_notes_id"), "daily_notes", ["id"], unique=False)
    op.create_index(
        op.f("ix_daily_notes_user_id"),
        "daily_notes",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_daily_notes_note_date"),
        "daily_notes",
        ["note_date"],
        unique=False,
    )


# Drop the daily_notes table when rolling back this migration.
def downgrade() -> None:
    op.drop_index(op.f("ix_daily_notes_note_date"), table_name="daily_notes")
    op.drop_index(op.f("ix_daily_notes_user_id"), table_name="daily_notes")
    op.drop_index(op.f("ix_daily_notes_id"), table_name="daily_notes")
    op.drop_table("daily_notes")
