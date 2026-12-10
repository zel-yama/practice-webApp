import html
import json
import math
import re
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.schemas.news import NewsArticle

GUARDIAN_SEARCH_URL = "https://content.guardianapis.com/search"
HTML_TAG_PATTERN = re.compile(r"<[^>]+>")

# Map each user interest from registration to its matching section in The Guardian API.
INTEREST_TO_GUARDIAN_SECTION: dict[str, str] = {
    "technology": "technology",
    "business": "business",
    "science": "science",
    "sports": "sport",
    "health": "lifeandstyle",
    "entertainment": "culture",
    "world": "world",
    "travel": "travel",
}

# Reverse mapping so each Guardian article is labeled with our app's interest name.
GUARDIAN_SECTION_TO_INTEREST: dict[str, str] = {
    section: interest for interest, section in INTEREST_TO_GUARDIAN_SECTION.items()
}

# Simple in-memory cache: {(section_query, limit): (expires_at_timestamp, articles)}
_NEWS_CACHE: dict[tuple[str, int], tuple[float, list[NewsArticle]]] = {}


class NewsServiceError(Exception):
    """Error raised when fetching news from The Guardian API fails."""

    # Store both a user-friendly error message and an HTTP status code for FastAPI.
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


# Remove HTML tags and decode HTML entities (like &amp; or &#39;) so text displays cleanly.
def _clean_text(raw_text: str) -> str:
    without_tags = HTML_TAG_PATTERN.sub(" ", raw_text)
    unescaped = html.unescape(without_tags)
    return " ".join(unescaped.split()).strip()


# Estimate how many minutes an average reader needs to read the article (~200 words/min).
def _estimate_reading_time(text: str) -> int:
    word_count = len(text.split())
    return max(1, math.ceil(word_count / 200))


# Convert one raw Guardian API result dictionary into our clean NewsArticle schema.
def _parse_guardian_article(
    item: dict[str, Any],
    fallback_topic: str,
) -> NewsArticle | None:
    fields = item.get("fields") or {}
    title = _clean_text(str(fields.get("headline") or item.get("webTitle") or ""))
    url = str(item.get("webUrl") or "")
    if not title or not url:
        return None

    content = str(fields.get("bodyText") or "").strip()
    raw_summary = str(fields.get("trailText") or "")
    summary = _clean_text(raw_summary)

    if not summary and content:
        summary = content[:220].rstrip() + ("..." if len(content) > 220 else "")

    section_id = str(item.get("sectionId") or "").lower()
    topic = GUARDIAN_SECTION_TO_INTEREST.get(section_id, fallback_topic)
    byline = _clean_text(str(fields.get("byline") or ""))
    source = f"The Guardian • {byline}" if byline else "The Guardian"

    return NewsArticle(
        id=str(item.get("id") or url),
        title=title,
        summary=summary,
        content=content or summary,
        topic=topic,
        source=source,
        url=url,
        image_url=fields.get("thumbnail"),
        published_at=item.get("webPublicationDate"),
        reading_time_minutes=_estimate_reading_time(content or summary),
    )


# Convert a list of user interests into a sorted, deduplicated Guardian "section" query string.
def _build_section_query(interests: list[str]) -> str:
    sections: list[str] = []
    for interest in interests:
        section = INTEREST_TO_GUARDIAN_SECTION.get(interest.lower())
        if section and section not in sections:
            sections.append(section)

    if not sections:
        sections.append("world")

    return "|".join(sorted(sections))


# Fetch real English news articles from The Guardian API for the given interests,
# using a short in-memory cache so we do not waste daily API quota.
def fetch_guardian_news(
    *,
    interests: list[str],
    api_key: str,
    limit: int = 12,
    cache_ttl_seconds: int = 900,
    force_refresh: bool = False,
) -> tuple[list[NewsArticle], bool]:
    cleaned_key = api_key.strip()
    if not cleaned_key:
        raise NewsServiceError(
            "Guardian API key is missing. Set GUARDIAN_API_KEY in backend/.env.",
            status_code=503,
        )

    section_query = _build_section_query(interests)
    cache_key = (section_query, limit)
    now = time.time()

    if not force_refresh and cache_key in _NEWS_CACHE:
        expires_at, cached_articles = _NEWS_CACHE[cache_key]
        if now < expires_at:
            return cached_articles, True

    params = urlencode(
        {
            "api-key": cleaned_key,
            "section": section_query,
            "type": "article",
            "lang": "en",
            "order-by": "newest",
            "page-size": str(limit),
            "show-fields": "headline,trailText,bodyText,thumbnail,byline",
        }
    )
    request = Request(
        f"{GUARDIAN_SEARCH_URL}?{params}",
        headers={"User-Agent": "PracticeWebApp/1.0"},
    )

    try:
        with urlopen(request, timeout=12) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        if exc.code in (401, 403):
            raise NewsServiceError(
                "Invalid Guardian API key. Check GUARDIAN_API_KEY in backend/.env.",
                status_code=502,
            ) from exc
        if exc.code == 429:
            raise NewsServiceError(
                "Guardian API rate limit reached. Please wait a moment and try again.",
                status_code=429,
            ) from exc
        raise NewsServiceError(
            f"Guardian API returned HTTP {exc.code}.",
            status_code=502,
        ) from exc
    except (URLError, TimeoutError) as exc:
        raise NewsServiceError(
            "Could not reach The Guardian API. Check your internet connection.",
            status_code=503,
        ) from exc
    except json.JSONDecodeError as exc:
        raise NewsServiceError(
            "Received an unreadable response from The Guardian API.",
            status_code=502,
        ) from exc

    results = payload.get("response", {}).get("results", [])
    fallback_topic = interests[0] if interests else "world"

    articles: list[NewsArticle] = []
    for item in results:
        if isinstance(item, dict):
            parsed = _parse_guardian_article(item, fallback_topic)
            if parsed is not None:
                articles.append(parsed)

    if cache_ttl_seconds > 0:
        _NEWS_CACHE[cache_key] = (now + cache_ttl_seconds, articles)

    return articles, False
