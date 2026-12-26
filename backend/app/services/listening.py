import json
import re
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

from app.schemas.listening import (
    PronunciationAudio,
    PronunciationInfo,
)

DICTIONARY_API_URL = "https://api.dictionaryapi.dev/api/v2/entries/en"
TTS_AUDIO_API_URL = "https://translate.google.com/translate_tts"
YOUGLISH_BASE_URL = "https://youglish.com/pronounce"
PRONUNCIATION_CACHE_TTL_SECONDS = 3600
PRONUNCIATION_NOT_FOUND_TTL_SECONDS = 600
MAX_PRONUNCIATION_CACHE_SIZE = 500
AUDIO_CACHE_TTL_SECONDS = 3600
MAX_AUDIO_CACHE_SIZE = 300

_ACCENT_URL_PATTERN = re.compile(r"[-_/](us|uk|au)(?:[-_.]|$)", re.IGNORECASE)
_TTS_LANG_BY_ACCENT: dict[str, str] = {
    "us": "en-US",
    "uk": "en-GB",
    "au": "en-AU",
    "all": "en-US",
}
_YOUGLISH_ACCENT_SEGMENT: dict[str, str] = {
    "us": "/us",
    "uk": "/uk",
    "au": "/aus",
}

# Simple bounded in-memory cache: {lowercase_word: (expires_at_timestamp, PronunciationInfo)}
_PRONUNCIATION_CACHE: dict[str, tuple[float, PronunciationInfo]] = {}

# Bounded in-memory cache for MP3 pronunciation bytes: {(lowercase_word, lang): (expires_at, bytes)}
_AUDIO_CACHE: dict[tuple[str, str], tuple[float, bytes]] = {}


# Collapse repeated spaces, normalize curly apostrophes, and trim whitespace so searches stay clean.
def normalize_search_query(raw_query: str) -> str:
    normalized = raw_query.replace("\u2019", "'").replace("\u2018", "'")
    return " ".join(normalized.strip().split())


# Build the direct YouGlish web URL for a searched English word/phrase and optional accent filter.
def build_youglish_url(word: str, accent: str = "all") -> str:
    cleaned = normalize_search_query(word)
    encoded_word = quote(cleaned, safe="")
    accent_suffix = _YOUGLISH_ACCENT_SEGMENT.get(accent.lower(), "")
    return f"{YOUGLISH_BASE_URL}/{encoded_word}/english{accent_suffix}"


# Clean a word for dictionaryapi.dev by stripping surrounding punctuation while keeping apostrophes/hyphens.
def _clean_dictionary_lookup_word(word: str) -> str:
    return normalize_search_query(word).strip(".,!?;:\"'()[]{}")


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


# Build backend audio endpoint URLs for US, UK, and AU accents so playback never relies on dead external MP3 links.
def _build_pronunciation_audios(word: str) -> list[PronunciationAudio]:
    cleaned = normalize_search_query(word)
    if not cleaned:
        return []
    return [
        PronunciationAudio(
            accent=accent_code,
            audio_url=f"/api/listening/audio?{urlencode({'word': cleaned, 'accent': accent_code})}",
        )
        for accent_code in ("us", "uk", "au")
    ]


# Store MP3 bytes in the bounded audio cache and evict expired or oldest entries.
def _store_cached_audio(cache_key: tuple[str, str], audio_bytes: bytes) -> None:
    now = time.time()
    if len(_AUDIO_CACHE) >= MAX_AUDIO_CACHE_SIZE:
        expired_keys = [k for k, (exp, _) in _AUDIO_CACHE.items() if now >= exp]
        for k in expired_keys:
            _AUDIO_CACHE.pop(k, None)
        if len(_AUDIO_CACHE) >= MAX_AUDIO_CACHE_SIZE:
            oldest_key = next(iter(_AUDIO_CACHE))
            _AUDIO_CACHE.pop(oldest_key, None)
    _AUDIO_CACHE[cache_key] = (now + AUDIO_CACHE_TTL_SECONDS, audio_bytes)


# Fetch MP3 pronunciation audio bytes for a word/phrase in the requested English accent.
def fetch_pronunciation_audio(word: str, accent: str = "all") -> bytes | None:
    cleaned = normalize_search_query(word)
    if not cleaned or len(cleaned) > 60:
        return None

    lang = _TTS_LANG_BY_ACCENT.get(accent.lower(), "en-US")
    cache_key = (cleaned.lower(), lang)
    now = time.time()

    cached = _AUDIO_CACHE.get(cache_key)
    if cached is not None:
        expires_at, audio_bytes = cached
        if now < expires_at:
            return audio_bytes
        _AUDIO_CACHE.pop(cache_key, None)

    query_string = urlencode(
        {
            "ie": "UTF-8",
            "client": "tw-ob",
            "tl": lang,
            "q": cleaned,
        }
    )
    url = f"{TTS_AUDIO_API_URL}?{query_string}"
    request = Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
            "Accept": "audio/mpeg, audio/*;q=0.9, */*;q=0.8",
        },
    )

    try:
        with urlopen(request, timeout=6) as response:
            content_type = str(response.headers.get("Content-Type") or "").lower()
            audio_bytes = response.read()
        if not audio_bytes or "audio" not in content_type:
            return None
        _store_cached_audio(cache_key, audio_bytes)
        return audio_bytes
    except (HTTPError, URLError, TimeoutError, ValueError):
        return None


# Fetch IPA phonetics and audio pronunciation for a word from dictionaryapi.dev with reliable backend MP3 tracks.
def fetch_pronunciation(word: str, preferred_accent: str = "all") -> PronunciationInfo:
    normalized = normalize_search_query(word)
    cleaned = _clean_dictionary_lookup_word(word)
    cache_key = cleaned.lower()
    now = time.time()
    backend_audios = _build_pronunciation_audios(cleaned or normalized)

    # Free Dictionary API mainly indexes single words; skip dictionary lookup for long phrases but still provide audio.
    if not cleaned or len(cleaned.split()) > 2:
        return PronunciationInfo(
            word=normalized,
            audio_url=_select_preferred_audio(backend_audios, preferred_accent),
            audios=backend_audios,
            source="fallback",
        )

    cached = _PRONUNCIATION_CACHE.get(cache_key)
    if cached is not None:
        expires_at, cached_info = cached
        if now < expires_at:
            audios = backend_audios or cached_info.audios
            return cached_info.model_copy(
                update={
                    "audios": audios,
                    "audio_url": _select_preferred_audio(audios, preferred_accent),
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

    # Prefer our reliable backend MP3 tracks over dictionaryapi.dev media links (which often return 404).
    audios = backend_audios or info.audios
    return info.model_copy(
        update={
            "audios": audios,
            "audio_url": _select_preferred_audio(audios, preferred_accent),
        }
    )
