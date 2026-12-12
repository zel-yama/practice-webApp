import json
import re
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.listening import ListeningVideo, TranscriptSegment
from app.schemas.listening import (
    ListeningClip,
    PronunciationAudio,
    PronunciationInfo,
)

DICTIONARY_API_URL = "https://api.dictionaryapi.dev/api/v2/entries/en"
PRONUNCIATION_CACHE_TTL_SECONDS = 3600
PRONUNCIATION_NOT_FOUND_TTL_SECONDS = 600
MAX_PRONUNCIATION_CACHE_SIZE = 500
CLIP_LEAD_IN_SECONDS = 1.5

_ACCENT_URL_PATTERN = re.compile(r"[-_/](us|uk|au)(?:[-_.]|$)", re.IGNORECASE)

# Simple bounded in-memory cache: {lowercase_word: (expires_at_timestamp, PronunciationInfo)}
_PRONUNCIATION_CACHE: dict[str, tuple[float, PronunciationInfo]] = {}


# Collapse repeated spaces, normalize curly apostrophes, and trim whitespace so searches stay clean.
def normalize_search_query(raw_query: str) -> str:
    normalized = raw_query.replace("\u2019", "'").replace("\u2018", "'")
    return " ".join(normalized.strip().split())


# Clean a word for dictionaryapi.dev by stripping surrounding punctuation while keeping apostrophes/hyphens.
def _clean_dictionary_lookup_word(word: str) -> str:
    return normalize_search_query(word).strip(".,!?;:\"'()[]{}")


# Escape PostgreSQL LIKE/ILIKE wildcard characters so '%' and '_' are searched as literal characters.
def _escape_like_pattern(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


# Detect whether an IPA string from dictionaryapi.dev is a broken suffix/prefix fragment (e.g. '/-mɪnt/').
def _is_valid_phonetic(candidate: str) -> bool:
    cleaned = candidate.strip()
    if not cleaned:
        return False
    if cleaned.startswith(("/-", "[-")) or cleaned.endswith(("-/", "-]")):
        return False
    return True


# Guess the accent label (us, uk, au, or other) from a dictionary audio filename.
def _detect_audio_accent(audio_url: str) -> str:
    match = _ACCENT_URL_PATTERN.search(audio_url)
    if match:
        return match.group(1).lower()
    return "other"


# Pick the best audio URL for a requested accent (e.g. uk -> UK first, then US, then first available).
def _select_preferred_audio(
    audios: list[PronunciationAudio],
    preferred_accent: str = "all",
) -> str | None:
    if not audios:
        return None
    if preferred_accent in ("us", "uk", "au"):
        accent_match = next((a.audio_url for a in audios if a.accent == preferred_accent), None)
        if accent_match is not None:
            return accent_match
    us_match = next((a.audio_url for a in audios if a.accent == "us"), None)
    return us_match or audios[0].audio_url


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
            if _is_valid_phonetic(candidate):
                phonetic_text = candidate

        for item in entry.get("phonetics") or []:
            if not isinstance(item, dict):
                continue

            if not phonetic_text and isinstance(item.get("text"), str):
                candidate = item["text"].strip()
                if _is_valid_phonetic(candidate):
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

    preferred_audio = _select_preferred_audio(audios, preferred_accent="all")

    return PronunciationInfo(
        word=word,
        phonetic=phonetic_text,
        audio_url=preferred_audio,
        audios=audios,
        part_of_speech=part_of_speech,
        definition=definition,
        source="dictionaryapi.dev",
    )


# Store a pronunciation lookup in the bounded in-memory cache and evict expired or oldest entries.
def _store_cached_pronunciation(cache_key: str, info: PronunciationInfo, ttl_seconds: int) -> None:
    now = time.time()
    if len(_PRONUNCIATION_CACHE) >= MAX_PRONUNCIATION_CACHE_SIZE:
        expired_keys = [k for k, (exp, _) in _PRONUNCIATION_CACHE.items() if now >= exp]
        for k in expired_keys:
            _PRONUNCIATION_CACHE.pop(k, None)
        if len(_PRONUNCIATION_CACHE) >= MAX_PRONUNCIATION_CACHE_SIZE:
            oldest_key = next(iter(_PRONUNCIATION_CACHE))
            _PRONUNCIATION_CACHE.pop(oldest_key, None)
    _PRONUNCIATION_CACHE[cache_key] = (now + ttl_seconds, info)


# Fetch IPA phonetics and audio pronunciation for a word from dictionaryapi.dev with accent-aware selection.
def fetch_pronunciation(word: str, preferred_accent: str = "all") -> PronunciationInfo:
    cleaned = _clean_dictionary_lookup_word(word)
    cache_key = cleaned.lower()
    now = time.time()

    # Free Dictionary API mainly indexes single words; skip network call for long phrases.
    if not cleaned or len(cleaned.split()) > 2:
        return PronunciationInfo(word=normalize_search_query(word), source="fallback")

    cached = _PRONUNCIATION_CACHE.get(cache_key)
    if cached is not None:
        expires_at, cached_info = cached
        if now < expires_at:
            return cached_info.model_copy(
                update={
                    "audio_url": _select_preferred_audio(cached_info.audios, preferred_accent),
                }
            )
        _PRONUNCIATION_CACHE.pop(cache_key, None)

    url = f"{DICTIONARY_API_URL}/{quote(cache_key)}"
    request = Request(url, headers={"User-Agent": "PracticeWebApp/1.0"})

    try:
        with urlopen(request, timeout=6) as response:
            payload = json.loads(response.read().decode("utf-8"))
        info = _parse_dictionary_payload(cleaned, payload)
        _store_cached_pronunciation(cache_key, info, PRONUNCIATION_CACHE_TTL_SECONDS)
    except HTTPError as exc:
        info = PronunciationInfo(word=cleaned, source="fallback")
        # Cache genuine 404 (word not in dictionary) briefly, but never cache 5xx/429 outages.
        if exc.code == 404:
            _store_cached_pronunciation(cache_key, info, PRONUNCIATION_NOT_FOUND_TTL_SECONDS)
    except (URLError, TimeoutError, json.JSONDecodeError, ValueError):
        # Transient network/timeout errors return fallback immediately without poisoning the cache.
        info = PronunciationInfo(word=cleaned, source="fallback")

    return info.model_copy(
        update={
            "audio_url": _select_preferred_audio(info.audios, preferred_accent),
        }
    )


# Load the previous and next caption line for all selected segments in one SQL query using LAG/LEAD.
def _get_neighbor_contexts_batch(
    db: Session,
    selected_rows: list[TranscriptSegment],
) -> dict[int, tuple[str | None, str | None]]:
    if not selected_rows:
        return {}

    segment_ids = [row.id for row in selected_rows]
    video_ids = list({row.video_id for row in selected_rows})

    ordered_window = select(
        TranscriptSegment.id.label("id"),
        func.lag(TranscriptSegment.text)
        .over(
            partition_by=TranscriptSegment.video_id,
            order_by=(TranscriptSegment.start_seconds.asc(), TranscriptSegment.id.asc()),
        )
        .label("context_before"),
        func.lead(TranscriptSegment.text)
        .over(
            partition_by=TranscriptSegment.video_id,
            order_by=(TranscriptSegment.start_seconds.asc(), TranscriptSegment.id.asc()),
        )
        .label("context_after"),
    ).where(TranscriptSegment.video_id.in_(video_ids)).subquery()

    rows = db.execute(
        select(
            ordered_window.c.id,
            ordered_window.c.context_before,
            ordered_window.c.context_after,
        ).where(ordered_window.c.id.in_(segment_ids))
    ).all()

    return {int(row.id): (row.context_before, row.context_after) for row in rows}


# Check whether a segment contains the searched phrase as a whole word (for ranking best clips first).
def _is_exact_word_match(text: str, query: str) -> bool:
    pattern = rf"\b{re.escape(query)}\b"
    return bool(re.search(pattern, text, re.IGNORECASE))


# Run a GIN-indexed PostgreSQL Full-Text Search query and return (total_count, ranked_rows).
def _query_segments_fts(
    db: Session,
    cleaned: str,
    accent: str,
    limit: int,
    use_phrase: bool,
) -> tuple[int, list[TranscriptSegment]]:
    ts_vector = func.to_tsvector("english", TranscriptSegment.text)
    ts_query = (
        func.phraseto_tsquery("english", cleaned)
        if use_phrase
        else func.plainto_tsquery("english", cleaned)
    )

    filters = [ts_vector.op("@@")(ts_query)]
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
        return 0, []

    rows = list(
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
    return total_clips, rows


# Fallback search for stop words (e.g. 'the') or symbols (e.g. '100%') using escaped ILIKE / word boundaries.
def _query_segments_fallback(
    db: Session,
    cleaned: str,
    accent: str,
    limit: int,
) -> tuple[int, list[TranscriptSegment]]:
    # For pure alphabetic queries (stop words like "the"), require whole-word boundaries so "art" won't match "start".
    if re.fullmatch(r"[A-Za-z0-9' -]+", cleaned):
        regex_pattern = rf"\m{re.escape(cleaned)}\M"
        match_filter = TranscriptSegment.text.op("~*")(regex_pattern)
    else:
        escaped = _escape_like_pattern(cleaned)
        match_filter = TranscriptSegment.text.ilike(f"%{escaped}%", escape="\\")

    filters = [match_filter]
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
        return 0, []

    rows = list(
        db.scalars(
            select(TranscriptSegment)
            .join(ListeningVideo, TranscriptSegment.video_id == ListeningVideo.id)
            .options(selectinload(TranscriptSegment.video))
            .where(*filters)
            .order_by(TranscriptSegment.id.asc())
            .limit(limit * 3)
        ).all()
    )
    return total_clips, rows


# Search indexed YouTube transcript segments in PostgreSQL using GIN Full-Text Search and accent filtering.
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

    is_multi_word = len(cleaned.split()) > 1
    total_clips = 0
    candidate_rows: list[TranscriptSegment] = []

    # 1. For multi-word queries, try exact adjacent phrase FTS first (uses GIN index).
    if is_multi_word:
        total_clips, candidate_rows = _query_segments_fts(
            db, cleaned, accent, limit, use_phrase=True
        )

    # 2. Standard GIN-indexed Full-Text Search (matches word stems like speak/speaking).
    if total_clips == 0:
        total_clips, candidate_rows = _query_segments_fts(
            db, cleaned, accent, limit, use_phrase=False
        )

    # 3. Fallback only when FTS yields 0 matches (e.g. stop words like "the" or symbols like "100%").
    if total_clips == 0:
        total_clips, candidate_rows = _query_segments_fallback(
            db, cleaned, accent, limit
        )

    if total_clips == 0:
        return [], 0, indexed_video_count

    # Put exact whole-word matches ahead of stemmed matches while preserving PostgreSQL's ts_rank order.
    ranked_candidates = [
        row
        for _, row in sorted(
            enumerate(candidate_rows),
            key=lambda pair: (0 if _is_exact_word_match(pair[1].text, cleaned) else 1, pair[0]),
        )
    ]

    selected_rows: list[TranscriptSegment] = []
    clips_per_video: dict[int, int] = {}

    # Prefer up to 2 clips per video first so the user hears different speakers.
    for row in ranked_candidates:
        if clips_per_video.get(row.video_id, 0) < 2:
            selected_rows.append(row)
            clips_per_video[row.video_id] = clips_per_video.get(row.video_id, 0) + 1
        if len(selected_rows) >= limit:
            break

    # If we still have room, fill with remaining matches.
    if len(selected_rows) < limit:
        selected_ids = {row.id for row in selected_rows}
        for row in ranked_candidates:
            if row.id not in selected_ids:
                selected_rows.append(row)
                selected_ids.add(row.id)
            if len(selected_rows) >= limit:
                break

    context_map = _get_neighbor_contexts_batch(db, selected_rows)

    clips: list[ListeningClip] = []
    for row in selected_rows:
        context_before, context_after = context_map.get(row.id, (None, None))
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
