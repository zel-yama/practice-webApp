import json
import re
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.listening import ListeningVideo, TranscriptSegment
from app.schemas.listening import (
    ListeningClip,
    PronunciationAudio,
    PronunciationInfo,
)

DICTIONARY_API_URL = "https://api.dictionaryapi.dev/api/v2/entries/en"
PRONUNCIATION_CACHE_TTL_SECONDS = 3600
CLIP_LEAD_IN_SECONDS = 1.5

# Simple in-memory cache: {lowercase_word: (expires_at_timestamp, PronunciationInfo)}
_PRONUNCIATION_CACHE: dict[str, tuple[float, PronunciationInfo]] = {}


# Collapse repeated spaces and trim whitespace so searches stay clean and consistent.
def normalize_search_query(raw_query: str) -> str:
    return " ".join(raw_query.strip().split())


# Guess the accent label (us, uk, au, or other) from a dictionary audio filename.
def _detect_audio_accent(audio_url: str) -> str:
    lower = audio_url.lower()
    if "-us." in lower or "_us." in lower or "/us/" in lower:
        return "us"
    if "-uk." in lower or "_uk." in lower or "/uk/" in lower:
        return "uk"
    if "-au." in lower or "_au." in lower or "/au/" in lower:
        return "au"
    return "other"


# Extract phonetic text, accent audio URLs, and a short definition from dictionaryapi.dev JSON.
def _parse_dictionary_payload(word: str, payload: Any) -> PronunciationInfo:
    if not isinstance(payload, list) or not payload:
        return PronunciationInfo(word=word, source="fallback")

    phonetic_text: str | None = None
    audios: list[PronunciationAudio] = []
    seen_urls: set[str] = set()
    part_of_speech: str | None = None
    definition: str | None = None

    for entry in payload:
        if not isinstance(entry, dict):
            continue

        if not phonetic_text and isinstance(entry.get("phonetic"), str):
            candidate = entry["phonetic"].strip()
            if candidate:
                phonetic_text = candidate

        for item in entry.get("phonetics") or []:
            if not isinstance(item, dict):
                continue

            if not phonetic_text and isinstance(item.get("text"), str):
                candidate = item["text"].strip()
                if candidate:
                    phonetic_text = candidate

            raw_audio = str(item.get("audio") or "").strip()
            if raw_audio.startswith("//"):
                raw_audio = f"https:{raw_audio}"

            if raw_audio.startswith(("http://", "https://")) and raw_audio not in seen_urls:
                seen_urls.add(raw_audio)
                audios.append(
                    PronunciationAudio(
                        accent=_detect_audio_accent(raw_audio),
                        audio_url=raw_audio,
                    )
                )

        if not definition:
            for meaning in entry.get("meanings") or []:
                if not isinstance(meaning, dict):
                    continue
                defs = meaning.get("definitions") or []
                for def_item in defs:
                    if isinstance(def_item, dict) and isinstance(def_item.get("definition"), str):
                        cleaned_def = def_item["definition"].strip()
                        if cleaned_def:
                            definition = cleaned_def
                            raw_pos = str(meaning.get("partOfSpeech") or "").strip()
                            part_of_speech = raw_pos or None
                            break
                if definition:
                    break

    # Prefer US audio as default if available, otherwise pick the first audio clip found.
    preferred_audio = next((a.audio_url for a in audios if a.accent == "us"), None)
    if preferred_audio is None and audios:
        preferred_audio = audios[0].audio_url

    return PronunciationInfo(
        word=word,
        phonetic=phonetic_text,
        audio_url=preferred_audio,
        audios=audios,
        part_of_speech=part_of_speech,
        definition=definition,
        source="dictionaryapi.dev",
    )


# Fetch IPA phonetics and audio pronunciation for a word from dictionaryapi.dev with caching.
def fetch_pronunciation(word: str) -> PronunciationInfo:
    cleaned = normalize_search_query(word)
    cache_key = cleaned.lower()
    now = time.time()

    if cache_key in _PRONUNCIATION_CACHE:
        expires_at, cached_info = _PRONUNCIATION_CACHE[cache_key]
        if now < expires_at:
            return cached_info

    # Free Dictionary API mainly indexes single words; skip network call for long phrases.
    if not cleaned or len(cleaned.split()) > 2:
        return PronunciationInfo(word=cleaned, source="fallback")

    url = f"{DICTIONARY_API_URL}/{quote(cache_key)}"
    request = Request(url, headers={"User-Agent": "PracticeWebApp/1.0"})

    try:
        with urlopen(request, timeout=6) as response:
            payload = json.loads(response.read().decode("utf-8"))
        info = _parse_dictionary_payload(cleaned, payload)
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError):
        # Gracefully fall back so video clips and browser speech still work offline or on 404.
        info = PronunciationInfo(word=cleaned, source="fallback")

    _PRONUNCIATION_CACHE[cache_key] = (now + PRONUNCIATION_CACHE_TTL_SECONDS, info)
    return info


# Load the caption line right before and right after a matched segment for reading context.
def _get_neighbor_context(
    db: Session,
    video_id: int,
    segment_id: int,
    start_seconds: float,
) -> tuple[str | None, str | None]:
    before = db.scalar(
        select(TranscriptSegment.text)
        .where(
            TranscriptSegment.video_id == video_id,
            TranscriptSegment.id != segment_id,
            TranscriptSegment.start_seconds < start_seconds,
        )
        .order_by(TranscriptSegment.start_seconds.desc())
        .limit(1)
    )
    after = db.scalar(
        select(TranscriptSegment.text)
        .where(
            TranscriptSegment.video_id == video_id,
            TranscriptSegment.id != segment_id,
            TranscriptSegment.start_seconds > start_seconds,
        )
        .order_by(TranscriptSegment.start_seconds.asc())
        .limit(1)
    )
    return before, after


# Check whether a segment contains the searched phrase as a whole word (for ranking best clips first).
def _is_exact_word_match(text: str, query: str) -> bool:
    pattern = rf"\b{re.escape(query)}\b"
    return bool(re.search(pattern, text, re.IGNORECASE))


# Search indexed YouTube transcript segments in PostgreSQL using Full-Text Search and accent filtering.
def search_listening_clips(
    db: Session,
    query: str,
    accent: str = "all",
    limit: int = 10,
) -> tuple[list[ListeningClip], int, int]:
    cleaned = normalize_search_query(query)
    indexed_video_count = int(db.scalar(select(func.count(ListeningVideo.id))) or 0)

    if not cleaned or indexed_video_count == 0:
        return [], 0, indexed_video_count

    ts_vector = func.to_tsvector("english", TranscriptSegment.text)
    ts_query = func.plainto_tsquery("english", cleaned)
    like_pattern = f"%{cleaned}%"

    filters = [
        or_(
            ts_vector.op("@@")(ts_query),
            TranscriptSegment.text.ilike(like_pattern),
        )
    ]

    if accent != "all":
        filters.append(ListeningVideo.accent == accent)

    total_clips = int(
        db.scalar(
            select(func.count(TranscriptSegment.id))
            .join(ListeningVideo, TranscriptSegment.video_id == ListeningVideo.id)
            .where(*filters)
        )
        or 0
    )

    if total_clips == 0:
        return [], 0, indexed_video_count

    # Fetch slightly more rows than needed so we can put exact word matches first and avoid duplicates.
    candidate_rows = list(
        db.scalars(
            select(TranscriptSegment)
            .join(ListeningVideo, TranscriptSegment.video_id == ListeningVideo.id)
            .options(selectinload(TranscriptSegment.video))
            .where(*filters)
            .order_by(
                func.ts_rank(ts_vector, ts_query).desc(),
                TranscriptSegment.id.asc(),
            )
            .limit(limit * 3)
        ).all()
    )

    # Sort exact word matches ahead of stemmed/partial matches while keeping variety across videos.
    candidate_rows.sort(
        key=lambda row: (0 if _is_exact_word_match(row.text, cleaned) else 1, row.id)
    )

    selected_rows: list[TranscriptSegment] = []
    clips_per_video: dict[int, int] = {}

    # Prefer up to 2 clips per video first so the user hears different speakers.
    for row in candidate_rows:
        if clips_per_video.get(row.video_id, 0) < 2:
            selected_rows.append(row)
            clips_per_video[row.video_id] = clips_per_video.get(row.video_id, 0) + 1
        if len(selected_rows) >= limit:
            break

    # If we still have room, fill with remaining matches.
    if len(selected_rows) < limit:
        selected_ids = {row.id for row in selected_rows}
        for row in candidate_rows:
            if row.id not in selected_ids:
                selected_rows.append(row)
                selected_ids.add(row.id)
            if len(selected_rows) >= limit:
                break

    clips: list[ListeningClip] = []
    for row in selected_rows:
        context_before, context_after = _get_neighbor_context(
            db,
            row.video_id,
            row.id,
            row.start_seconds,
        )
        clips.append(
            ListeningClip(
                segment_id=row.id,
                youtube_id=row.video.youtube_id,
                video_title=row.video.title,
                channel_name=row.video.channel_name,
                accent=row.video.accent,
                start_seconds=round(max(0.0, row.start_seconds - CLIP_LEAD_IN_SECONDS), 2),
                exact_start_seconds=round(row.start_seconds, 2),
                duration_seconds=round(row.duration_seconds, 2),
                text=row.text,
                context_before=context_before,
                context_after=context_after,
            )
        )

    return clips, total_clips, indexed_video_count
