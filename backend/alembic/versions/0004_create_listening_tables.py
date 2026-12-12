"""create listening_videos and transcript_segments tables

Revision ID: 0004_create_listening_tables
Revises: 0003_create_word_buffer_tables
Create Date: 2026-12-12 11:25:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0004_create_listening_tables"
down_revision: Union[str, None] = "0003_create_word_buffer_tables"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# Create listening_videos and transcript_segments tables plus a PostgreSQL Full-Text Search index.
def upgrade() -> None:
    op.create_table(
        "listening_videos",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("youtube_id", sa.String(length=20), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("channel_name", sa.String(length=100), nullable=False, server_default=""),
        sa.Column("accent", sa.String(length=10), nullable=False, server_default="us"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("youtube_id", name="uq_listening_videos_youtube_id"),
    )
    op.create_index(op.f("ix_listening_videos_id"), "listening_videos", ["id"], unique=False)
    op.create_index(
        op.f("ix_listening_videos_youtube_id"),
        "listening_videos",
        ["youtube_id"],
        unique=True,
    )
    op.create_index(
        op.f("ix_listening_videos_accent"),
        "listening_videos",
        ["accent"],
        unique=False,
    )

    op.create_table(
        "transcript_segments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("video_id", sa.Integer(), nullable=False),
        sa.Column("start_seconds", sa.Float(), nullable=False),
        sa.Column("duration_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("text", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(["video_id"], ["listening_videos.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_transcript_segments_id"),
        "transcript_segments",
        ["id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_transcript_segments_video_id"),
        "transcript_segments",
        ["video_id"],
        unique=False,
    )
    # GIN index lets PostgreSQL search English transcript words very fast.
    op.execute(
        "CREATE INDEX ix_transcript_segments_text_fts "
        "ON transcript_segments USING gin (to_tsvector('english', text))"
    )


# Drop transcript_segments and listening_videos tables when rolling back this migration.
def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_transcript_segments_text_fts")
    op.drop_index(op.f("ix_transcript_segments_video_id"), table_name="transcript_segments")
    op.drop_index(op.f("ix_transcript_segments_id"), table_name="transcript_segments")
    op.drop_table("transcript_segments")

    op.drop_index(op.f("ix_listening_videos_accent"), table_name="listening_videos")
    op.drop_index(op.f("ix_listening_videos_youtube_id"), table_name="listening_videos")
    op.drop_index(op.f("ix_listening_videos_id"), table_name="listening_videos")
    op.drop_table("listening_videos")
