"""AI-powered CEFR level adaptation service for Reading Practice news articles.

Rewrites real English news articles from The Guardian to match a learner's
CEFR English level (A1 through C2) while preserving the article's true facts.
Reuses the shared AI provider configuration (Gemini, Groq, OpenRouter, or
built-in local fallback) from ``writing_ai.py`` and caches adapted articles in
memory by ``(article_id, target_level)`` to stay fast and protect API quotas.
"""

import math
import re
import time
from typing import Any

from app.core.config import Settings
from app.schemas.news import (
    MAX_ADAPTED_PARAGRAPHS,
    MAX_KEY_VOCABULARY_ITEMS,
    AdaptedNewsArticle,
    AdaptedVocabularyItem,
)
from app.schemas.user import EnglishLevel
from app.services.writing_ai import (
    GROQ_CHAT_URL,
    OPENROUTER_CHAT_URL,
    WritingAIServiceError,
    _call_gemini,
    _call_openai_compatible,
    _clip_text,
    _resolve_provider,
)

# Cap source text sent to the LLM so very long articles stay fast and within token limits.
MAX_SOURCE_CONTENT_CHARS = 4500
MAX_ADAPTED_CACHE_SIZE = 200

# Human-readable labels and rewriting instructions for every CEFR level.
CEFR_LEVEL_PROFILES: dict[str, dict[str, Any]] = {
    "A1": {
        "label": "A1 • Beginner",
        "max_sentences": 8,
        "max_words_per_sentence": 12,
        "guidance": (
            "Use very simple, everyday English words (top 1,000 common words). "
            "Write short sentences (6 to 11 words each) using simple present and simple past tenses. "
            "Break ideas into 3 to 4 very short paragraphs and explain any unavoidable news term simply."
        ),
    },
    "A2": {
        "label": "A2 • Elementary",
        "max_sentences": 10,
        "max_words_per_sentence": 15,
        "guidance": (
            "Use clear elementary English with familiar everyday vocabulary. "
            "Write short, direct sentences (9 to 14 words) joined with simple connectors like 'and', 'but', and 'because'. "
            "Keep the article to 4 to 5 concise paragraphs."
        ),
    },
    "B1": {
        "label": "B1 • Intermediate",
        "max_sentences": 13,
        "max_words_per_sentence": 20,
        "guidance": (
            "Use natural everyday intermediate English. "
            "Replace rare journalistic idioms or heavy jargon with clear phrasing while keeping the key story details. "
            "Write 4 to 6 well-paced paragraphs."
        ),
    },
    "B2": {
        "label": "B2 • Upper-Intermediate",
        "max_sentences": 16,
        "max_words_per_sentence": 25,
        "guidance": (
            "Use confident, engaging English with richer vocabulary and varied sentence structure, "
            "while keeping arguments easy to follow and avoiding overly obscure references. "
            "Write 5 to 6 clear paragraphs."
        ),
    },
    "C1": {
        "label": "C1 • Advanced",
        "max_sentences": 20,
        "max_words_per_sentence": 30,
        "guidance": (
            "Use nuanced, fluent journalistic English with strong transitions, precise vocabulary, "
            "and full factual depth. Write 5 to 7 cohesive paragraphs."
        ),
    },
    "C2": {
        "label": "C2 • Proficiency",
        "max_sentences": 24,
        "max_words_per_sentence": 35,
        "guidance": (
            "Use sophisticated, publication-grade English preserving subtle tone, complex phrasing, "
            "and advanced vocabulary. Write 5 to 7 polished paragraphs."
        ),
    },
}

# Common words skipped when extracting fallback vocabulary in offline mode.
_COMMON_STOP_WORDS = {
    "about", "after", "again", "against", "almost", "along", "already", "also",
    "although", "always", "among", "another", "around", "because", "before",
    "being", "between", "could", "during", "every", "first", "found", "going",
    "great", "having", "however", "including", "into", "large", "later", "least",
    "made", "making", "might", "more", "most", "much", "never", "other", "people",
    "place", "public", "really", "right", "said", "same", "several", "should",
    "since", "small", "some", "something", "state", "still", "such", "taken",
    "than", "that", "their", "them", "then", "there", "these", "they", "thing",
    "things", "think", "this", "those", "though", "three", "through", "time",
    "today", "under", "until", "using", "very", "want", "water", "well", "were",
    "what", "when", "where", "which", "while", "will", "with", "within", "without",
    "world", "would", "year", "years", "your",
}

# Bounded in-memory cache: {(article_id, target_level): (expires_at, AdaptedNewsArticle)}
_ADAPTED_NEWS_CACHE: dict[tuple[str, str], tuple[float, AdaptedNewsArticle]] = {}


class NewsAdaptServiceError(Exception):
    """Error raised when adapting a news article to a CEFR level fails."""

    # Store both a user-friendly message and an HTTP status code for FastAPI routes.
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


# Estimate reading time in minutes (~180 words/min for language learners).
def _estimate_adapted_reading_time(paragraphs: list[str]) -> int:
    total_words = sum(len(paragraph.split()) for paragraph in paragraphs)
    return max(1, math.ceil(total_words / 180))


# Trim long source article text cleanly at a sentence boundary before sending to an LLM.
def _trim_source_content(content: str) -> str:
    cleaned = " ".join(content.strip().split())
    if len(cleaned) <= MAX_SOURCE_CONTENT_CHARS:
        return cleaned
    clipped = cleaned[:MAX_SOURCE_CONTENT_CHARS]
    last_period = clipped.rfind(".")
    if last_period > MAX_SOURCE_CONTENT_CHARS // 2:
        return clipped[: last_period + 1]
    return clipped.rstrip() + "..."


# Build the system and user prompts instructing the LLM to rewrite the article for one CEFR level.
def _build_adapt_prompts(
    *,
    title: str,
    summary: str,
    content: str,
    target_level: EnglishLevel,
) -> tuple[str, str]:
    profile = CEFR_LEVEL_PROFILES[target_level]
    system_prompt = (
        "You are an expert English language teacher adapting real news articles for learners.\n"
        f"Target CEFR Level: {profile['label']}\n"
        f"Level Guidelines: {profile['guidance']}\n"
        "Strict Rules:\n"
        "- Keep all facts accurate to the original article. Never invent quotes, numbers, or events.\n"
        "- Rewrite the headline, short summary, and body paragraphs to clearly match the target CEFR level.\n"
        "- Extract 3 to 5 useful English vocabulary words from your adapted article that fit this CEFR level.\n"
        "- Return ONLY valid JSON (no markdown fences, no commentary outside JSON).\n"
        "Required JSON shape:\n"
        "{\n"
        '  "adapted_title": "Clear headline rewritten for the target CEFR level",\n'
        '  "adapted_summary": "2 concise sentences summarizing the story at the target CEFR level",\n'
        '  "adapted_paragraphs": [\n'
        '    "Paragraph 1...",\n'
        '    "Paragraph 2..."\n'
        "  ],\n"
        '  "key_vocabulary": [\n'
        "    {\n"
        '      "word": "useful word from the adapted article",\n'
        '      "meaning": "short learner-friendly meaning at this CEFR level",\n'
        '      "example": "one clear example sentence using the word"\n'
        "    }\n"
        "  ]\n"
        "}"
    )

    user_prompt = (
        f"Target Level: {target_level}\n"
        f"Original Headline: {title}\n"
        f"Original Summary: {summary or 'None'}\n"
        f"Original Article:\n{_trim_source_content(content)}"
    )
    return system_prompt, user_prompt


# Split raw text into clean paragraphs when an LLM omits or flattens the paragraphs array.
def _fallback_split_paragraphs(text: str) -> list[str]:
    cleaned = text.strip()
    if not cleaned:
        return []
    if "\n" in cleaned:
        parts = [part.strip() for part in re.split(r"\n+", cleaned) if part.strip()]
        if parts:
            return parts[:MAX_ADAPTED_PARAGRAPHS]
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
    paragraphs: list[str] = []
    for idx in range(0, len(sentences), 3):
        paragraphs.append(" ".join(sentences[idx : idx + 3]))
        if len(paragraphs) >= MAX_ADAPTED_PARAGRAPHS:
            break
    return paragraphs


# Validate and sanitize untrusted AI JSON into a strict AdaptedNewsArticle model.
def _normalize_adapted_article(
    raw_data: dict[str, Any],
    *,
    article_id: str,
    original_title: str,
    original_summary: str,
    original_content: str,
    target_level: EnglishLevel,
    ai_source: str,
    ai_model: str,
) -> AdaptedNewsArticle:
    profile = CEFR_LEVEL_PROFILES[target_level]
    adapted_title = _clip_text(raw_data.get("adapted_title"), 260, fallback=original_title)
    adapted_summary = _clip_text(raw_data.get("adapted_summary"), 600, fallback=original_summary)

    paragraphs: list[str] = []
    raw_paragraphs = raw_data.get("adapted_paragraphs")
    if isinstance(raw_paragraphs, list):
        for item in raw_paragraphs[:MAX_ADAPTED_PARAGRAPHS]:
            cleaned = _clip_text(item, 1500)
            if cleaned:
                paragraphs.append(cleaned)
    elif isinstance(raw_paragraphs, str):
        paragraphs = _fallback_split_paragraphs(raw_paragraphs)

    if not paragraphs:
        paragraphs = _fallback_split_paragraphs(original_content)

    key_vocabulary: list[AdaptedVocabularyItem] = []
    seen_words: set[str] = set()
    raw_vocab = raw_data.get("key_vocabulary")
    if isinstance(raw_vocab, list):
        for item in raw_vocab[:MAX_KEY_VOCABULARY_ITEMS]:
            if not isinstance(item, dict):
                continue
            word = _clip_text(item.get("word"), 60)
            meaning = _clip_text(item.get("meaning"), 280)
            example = _clip_text(item.get("example"), 360)
            lower_word = word.lower()
            if word and meaning and example and lower_word not in seen_words:
                seen_words.add(lower_word)
                key_vocabulary.append(
                    AdaptedVocabularyItem(word=word, meaning=meaning, example=example)
                )

    return AdaptedNewsArticle(
        article_id=article_id,
        target_level=target_level,
        level_label=str(profile["label"]),
        adapted_title=adapted_title,
        adapted_summary=adapted_summary,
        adapted_paragraphs=paragraphs,
        key_vocabulary=key_vocabulary,
        reading_time_minutes=_estimate_adapted_reading_time(paragraphs),
        ai_source=ai_source,
        ai_model=ai_model,
        cached=False,
    )


# Shorten a sentence on punctuation clauses when running the offline local adapter for lower CEFR levels.
def _shorten_sentence_for_level(sentence: str, max_words: int) -> str:
    words = sentence.split()
    if len(words) <= max_words:
        return sentence

    # Prefer cutting at a clause separator (", " or "; ") when possible.
    clauses = re.split(r"[;,]\s+", sentence)
    if clauses and 4 <= len(clauses[0].split()) <= max_words:
        shortened = clauses[0].rstrip(".!?,;:")
        return shortened + "."

    shortened = " ".join(words[:max_words]).rstrip(".!?,;:")
    return shortened + "."


# Provide an instant offline level adaptation when AI_PROVIDER=local or no external AI key is configured.
def _adapt_with_local_simplifier(
    *,
    article_id: str,
    title: str,
    summary: str,
    content: str,
    target_level: EnglishLevel,
) -> AdaptedNewsArticle:
    profile = CEFR_LEVEL_PROFILES[target_level]
    max_sentences = int(profile["max_sentences"])
    max_words = int(profile["max_words_per_sentence"])

    cleaned = " ".join(content.strip().split())
    raw_sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
    selected = raw_sentences[:max_sentences]

    adapted_sentences = [_shorten_sentence_for_level(s, max_words) for s in selected]
    group_size = 2 if target_level in ("A1", "A2") else 3
    paragraphs: list[str] = []
    for idx in range(0, len(adapted_sentences), group_size):
        chunk = " ".join(adapted_sentences[idx : idx + group_size]).strip()
        if chunk:
            paragraphs.append(chunk)
        if len(paragraphs) >= MAX_ADAPTED_PARAGRAPHS:
            break

    if not paragraphs:
        paragraphs = _fallback_split_paragraphs(content or summary)

    adapted_summary = (
        _shorten_sentence_for_level(summary.strip(), max_words + 4)
        if summary.strip()
        else (paragraphs[0] if paragraphs else title)
    )

    # Extract up to 4 notable words from the adapted text so the vocab box still works offline.
    vocab: list[AdaptedVocabularyItem] = []
    seen_words: set[str] = set()
    min_word_len = 5 if target_level in ("A1", "A2") else 7
    for sentence in adapted_sentences:
        for token in re.findall(r"\b[a-z]{5,18}\b", sentence):
            if len(token) < min_word_len or token in _COMMON_STOP_WORDS or token in seen_words:
                continue
            seen_words.add(token)
            vocab.append(
                AdaptedVocabularyItem(
                    word=token,
                    meaning="Key word from this article (look it up in Listening or save to Word Buffer).",
                    example=_clip_text(sentence, 220),
                )
            )
            if len(vocab) >= 4:
                break
        if len(vocab) >= 4:
            break

    return AdaptedNewsArticle(
        article_id=article_id,
        target_level=target_level,
        level_label=str(profile["label"]),
        adapted_title=title.strip(),
        adapted_summary=adapted_summary,
        adapted_paragraphs=paragraphs,
        key_vocabulary=vocab,
        reading_time_minutes=_estimate_adapted_reading_time(paragraphs),
        ai_source="local_adapter",
        ai_model="built-in-level-adapter",
        cached=False,
    )


# Store an adapted article in the bounded in-memory cache, evicting expired or oldest entries first.
def _store_cached_adaptation(
    cache_key: tuple[str, str],
    adapted: AdaptedNewsArticle,
    ttl_seconds: int,
) -> None:
    if ttl_seconds <= 0:
        return
    now = time.time()
    if len(_ADAPTED_NEWS_CACHE) >= MAX_ADAPTED_CACHE_SIZE:
        expired_keys = [k for k, (exp, _) in _ADAPTED_NEWS_CACHE.items() if now >= exp]
        for k in expired_keys:
            _ADAPTED_NEWS_CACHE.pop(k, None)
        if len(_ADAPTED_NEWS_CACHE) >= MAX_ADAPTED_CACHE_SIZE:
            oldest_key = next(iter(_ADAPTED_NEWS_CACHE))
            _ADAPTED_NEWS_CACHE.pop(oldest_key, None)
    _ADAPTED_NEWS_CACHE[cache_key] = (now + ttl_seconds, adapted)


# Adapt a news article to the requested CEFR English level using cache + configured AI provider.
def adapt_news_article(
    *,
    article_id: str,
    title: str,
    summary: str,
    content: str,
    target_level: EnglishLevel,
    settings: Settings,
) -> AdaptedNewsArticle:
    cache_key = (article_id.strip(), target_level)
    now = time.time()

    cached = _ADAPTED_NEWS_CACHE.get(cache_key)
    if cached is not None:
        expires_at, cached_article = cached
        if now < expires_at:
            return cached_article.model_copy(update={"cached": True})
        _ADAPTED_NEWS_CACHE.pop(cache_key, None)

    try:
        provider, model, api_key = _resolve_provider(settings)
    except WritingAIServiceError as exc:
        raise NewsAdaptServiceError(exc.message, status_code=exc.status_code) from exc

    if provider == "local_coach":
        adapted = _adapt_with_local_simplifier(
            article_id=article_id,
            title=title,
            summary=summary,
            content=content,
            target_level=target_level,
        )
        _store_cached_adaptation(cache_key, adapted, settings.news_cache_ttl_seconds)
        return adapted

    system_prompt, user_prompt = _build_adapt_prompts(
        title=title,
        summary=summary,
        content=content,
        target_level=target_level,
    )

    try:
        if provider == "gemini":
            raw_data = _call_gemini(
                api_key=api_key,
                model=model,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
            )
        elif provider == "groq":
            raw_data = _call_openai_compatible(
                url=GROQ_CHAT_URL,
                api_key=api_key,
                model=model,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                provider_label="Groq API",
            )
        else:
            raw_data = _call_openai_compatible(
                url=OPENROUTER_CHAT_URL,
                api_key=api_key,
                model=model,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                provider_label="OpenRouter API",
                extra_headers={"X-Title": "Practice WebApp"},
            )
    except WritingAIServiceError as exc:
        raise NewsAdaptServiceError(exc.message, status_code=exc.status_code) from exc

    adapted = _normalize_adapted_article(
        raw_data,
        article_id=article_id,
        original_title=title,
        original_summary=summary,
        original_content=content,
        target_level=target_level,
        ai_source=provider,
        ai_model=model,
    )
    _store_cached_adaptation(cache_key, adapted, settings.news_cache_ttl_seconds)
    return adapted
