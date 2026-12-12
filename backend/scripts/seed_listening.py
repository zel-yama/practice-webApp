"""Seed curated English YouTube video transcripts into PostgreSQL for Listening Practice.

Usage (from backend/):
    .venv/bin/python scripts/seed_listening.py
    .venv/bin/python scripts/seed_listening.py --video arj7oStGLkU --title "Inside the mind of a master procrastinator" --accent us
"""

import argparse
import html
import re
import sys
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

# Make sure `app` can be imported when running `python scripts/seed_listening.py` from backend/.
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db.session import SessionLocal  # noqa: E402
from app.models.listening import ListeningVideo, TranscriptSegment  # noqa: E402

# Curated high-quality English talks with clear speech and reliable English captions.
CURATED_VIDEOS: list[dict[str, str]] = [
    {
        "youtube_id": "arj7oStGLkU",
        "title": "Inside the mind of a master procrastinator",
        "channel_name": "TED • Tim Urban",
        "accent": "us",
    },
    {
        "youtube_id": "Ks-_Mh1QhMc",
        "title": "Your body language may shape who you are",
        "channel_name": "TED • Amy Cuddy",
        "accent": "us",
    },
    {
        "youtube_id": "qp0HIF3SfI4",
        "title": "How great leaders inspire action",
        "channel_name": "TED • Simon Sinek",
        "accent": "us",
    },
    {
        "youtube_id": "iCvmsMzlF7o",
        "title": "The power of vulnerability",
        "channel_name": "TED • Brené Brown",
        "accent": "us",
    },
    {
        "youtube_id": "c0KYU2j0TM4",
        "title": "The power of introverts",
        "channel_name": "TED • Susan Cain",
        "accent": "us",
    },
    {
        "youtube_id": "H14bBuluwB8",
        "title": "Grit: The power of passion and perseverance",
        "channel_name": "TED • Angela Lee Duckworth",
        "accent": "us",
    },
    {
        "youtube_id": "R1vskiVDwl4",
        "title": "10 ways to have a better conversation",
        "channel_name": "TED • Celeste Headlee",
        "accent": "us",
    },
    {
        "youtube_id": "8KkKuTCFvzI",
        "title": "What makes a good life? Lessons from the longest study on happiness",
        "channel_name": "TED • Robert Waldinger",
        "accent": "us",
    },
    {
        "youtube_id": "fLJsdqxnZb0",
        "title": "The happy secret to better work",
        "channel_name": "TED • Shawn Achor",
        "accent": "us",
    },
    {
        "youtube_id": "RcGyVTAoXEU",
        "title": "How to make stress your friend",
        "channel_name": "TED • Kelly McGonigal",
        "accent": "us",
    },
    {
        "youtube_id": "rrkrvAUbU9Y",
        "title": "The puzzle of motivation",
        "channel_name": "TED • Dan Pink",
        "accent": "us",
    },
    {
        "youtube_id": "JnfBXjWm7hc",
        "title": "Try something new for 30 days",
        "channel_name": "TED • Matt Cutts",
        "accent": "us",
    },
    {
        "youtube_id": "36m1o-tM05g",
        "title": "My philosophy for a happy life",
        "channel_name": "TEDx • Sam Berns",
        "accent": "us",
    },
    {
        "youtube_id": "iG9CE55wbtY",
        "title": "Do schools kill creativity?",
        "channel_name": "TED • Sir Ken Robinson",
        "accent": "uk",
    },
    {
        "youtube_id": "eIho2S0ZahI",
        "title": "How to speak so that people want to listen",
        "channel_name": "TED • Julian Treasure",
        "accent": "uk",
    },
    {
        "youtube_id": "_QdPW8JrYzQ",
        "title": "This is what happens when you reply to spam email",
        "channel_name": "TED • James Veitch",
        "accent": "uk",
    },
    {
        "youtube_id": "_-0J49_9lwc",
        "title": "TED's secret to great public speaking",
        "channel_name": "TED • Chris Anderson",
        "accent": "uk",
    },
    {
        "youtube_id": "5MgBikgcWnY",
        "title": "The first 20 hours — how to learn anything",
        "channel_name": "TEDx • Josh Kaufman",
        "accent": "us",
    },
    {
        "youtube_id": "Lp7E973zozc",
        "title": "How to stop screwing yourself over",
        "channel_name": "TEDx • Mel Robbins",
        "accent": "us",
    },
]

# Matches pure stage-direction captions like "(Laughter)", "(Applause)", or "[Music]".
_STAGE_DIRECTION_PATTERN = re.compile(r"^\s*(?:\([^)]+\)|\[[^\]]+\])\s*$")


# Clean HTML entities, newlines, and extra spaces, and skip pure stage-direction tags like (Laughter).
def _clean_caption_text(raw_text: str) -> str:
    unescaped = html.unescape(raw_text).replace("\xa0", " ")
    cleaned = " ".join(unescaped.replace("\n", " ").split()).strip()
    if not cleaned or _STAGE_DIRECTION_PATTERN.fullmatch(cleaned):
        return ""
    return cleaned


# Verify youtube-transcript-api is installed before looping through all videos.
def _load_transcript_api_class() -> Any:
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except ImportError as exc:
        raise RuntimeError(
            "youtube-transcript-api is not installed. Run: backend/.venv/bin/pip install -r backend/requirements.txt"
        ) from exc
    return YouTubeTranscriptApi


# Fetch English transcript entries for a YouTube video (supports both v0.6.x and v1.x library APIs).
def fetch_youtube_transcript(youtube_id: str) -> list[dict[str, Any]]:
    YouTubeTranscriptApi = _load_transcript_api_class()

    languages = ["en", "en-US", "en-GB", "en-AU"]

    # youtube-transcript-api >= 1.0 uses an instance with `.fetch(...)`.
    if hasattr(YouTubeTranscriptApi, "fetch"):
        api = YouTubeTranscriptApi()
        fetched = api.fetch(youtube_id, languages=languages)
        return [
            {
                "start": float(snippet.start),
                "duration": float(snippet.duration),
                "text": str(snippet.text),
            }
            for snippet in fetched
        ]

    # youtube-transcript-api 0.6.x uses classmethod `.get_transcript(...)`.
    raw_entries = YouTubeTranscriptApi.get_transcript(youtube_id, languages=languages)
    return [
        {
            "start": float(item["start"]),
            "duration": float(item.get("duration", 0.0)),
            "text": str(item["text"]),
        }
        for item in raw_entries
    ]


# Index a single YouTube video and its transcript segments into PostgreSQL if not already stored.
def seed_single_video(
    youtube_id: str,
    title: str,
    channel_name: str = "",
    accent: str = "us",
) -> tuple[bool, int]:
    with SessionLocal() as db:
        existing = db.scalar(
            select(ListeningVideo).where(ListeningVideo.youtube_id == youtube_id)
        )
        if existing is not None:
            return False, 0

        entries = fetch_youtube_transcript(youtube_id)
        video = ListeningVideo(
            youtube_id=youtube_id,
            title=title.strip()[:200],
            channel_name=channel_name.strip()[:100],
            accent=accent.lower(),
        )
        try:
            db.add(video)
            db.flush()

            segments: list[TranscriptSegment] = []
            for entry in entries:
                cleaned = _clean_caption_text(entry["text"])
                if not cleaned:
                    continue
                segments.append(
                    TranscriptSegment(
                        video_id=video.id,
                        start_seconds=entry["start"],
                        duration_seconds=entry["duration"],
                        text=cleaned,
                    )
                )

            if not segments:
                db.rollback()
                return False, 0

            db.add_all(segments)
            db.commit()
            return True, len(segments)
        except IntegrityError:
            # Another concurrent seed run already inserted this video.
            db.rollback()
            return False, 0


# Parse CLI flags and seed either one custom video or the full curated starter library.
def main() -> None:
    parser = argparse.ArgumentParser(
        description="Index English YouTube transcripts into PostgreSQL for Listening Practice."
    )
    parser.add_argument("--video", help="Single YouTube video ID to index (e.g. arj7oStGLkU)")
    parser.add_argument("--title", default="English Listening Video", help="Video title")
    parser.add_argument("--channel", default="YouTube", help="Channel or speaker name")
    parser.add_argument(
        "--accent",
        choices=["us", "uk", "au"],
        default="us",
        help="Speaker accent tag",
    )
    args = parser.parse_args()

    try:
        _load_transcript_api_class()
    except RuntimeError as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        sys.exit(1)

    videos_to_seed = (
        [
            {
                "youtube_id": args.video.strip(),
                "title": args.title,
                "channel_name": args.channel,
                "accent": args.accent,
            }
        ]
        if args.video
        else CURATED_VIDEOS
    )

    added_videos = 0
    added_segments = 0
    skipped_videos = 0

    for item in videos_to_seed:
        yt_id = item["youtube_id"]
        title = item["title"]
        try:
            created, seg_count = seed_single_video(
                youtube_id=yt_id,
                title=title,
                channel_name=item.get("channel_name", ""),
                accent=item.get("accent", "us"),
            )
            if created:
                added_videos += 1
                added_segments += seg_count
                print(f"[OK] Indexed '{title}' ({yt_id}) — {seg_count} caption lines")
            else:
                skipped_videos += 1
                print(f"[SKIP] Already indexed or empty captions: '{title}' ({yt_id})")
        except Exception as exc:
            print(f"[WARN] Could not index '{title}' ({yt_id}): {exc}")

    print(
        f"\nDone! Added {added_videos} video(s) ({added_segments} caption lines). "
        f"Skipped: {skipped_videos}."
    )


if __name__ == "__main__":
    main()
