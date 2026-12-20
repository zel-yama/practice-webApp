"""AI-powered English writing analysis service for daily practice notes.

This module reviews a learner's daily journal entry and produces structured,
bite-sized syntax and grammar micro-lessons wrapped in a ``WritingFeedback``
schema.

Supported Providers
-------------------
Controlled by ``Settings.ai_provider`` (``auto | gemini | groq | openrouter | local``):

- **Gemini** (``gemini``): Calls Google AI Studio (``generativelanguage.googleapis.com``)
  for standard ``AIza...`` keys, or Vertex AI Express Mode
  (``aiplatform.googleapis.com``) for ``AQ....`` keys.
- **Groq** (``groq``): Calls Groq's OpenAI-compatible chat completions endpoint
  with JSON mode enabled.
- **OpenRouter** (``openrouter``): Calls OpenRouter's chat completions endpoint.
- **Local Syntax Coach** (``local``): Built-in, zero-cost, offline rule-based
  analyzer used when ``AI_PROVIDER=local`` or when no external API key is set in
  ``auto`` mode.

Processing Pipeline
-------------------
1. ``analyze_daily_note()`` resolves the active provider via ``_resolve_provider()``.
2. For external LLMs, ``_build_prompts()`` constructs CEFR-aware prompts enforcing
   a strict JSON response shape.
3. ``_call_gemini()`` or ``_call_openai_compatible()`` sends the HTTP request
   through ``_post_json()`` (stdlib ``urllib`` with a custom ``User-Agent`` header).
4. ``_extract_json_object()`` strips optional markdown fences and parses JSON.
5. ``_normalize_feedback()`` clips fields and validates them into ``WritingFeedback``.

Error Handling
--------------
All external provider failures raise ``WritingAIServiceError`` carrying an
appropriate HTTP status code (``429`` for rate limits, ``502`` for upstream/key
errors or malformed replies, ``503`` for network outages or missing config) so
FastAPI routes can translate them directly into ``HTTPException``.
"""

import json
import re
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.core.config import Settings
from app.schemas.writing import (
    MAX_LESSONS_PER_NOTE,
    MAX_SUGGESTED_WORDS_PER_NOTE,
    MAX_SYNTAX_RULES_PER_NOTE,
    SuggestedWord,
    SyntaxRuleSummary,
    WritingFeedback,
    WritingLesson,
)

# External LLM REST API endpoints.
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
VERTEX_EXPRESS_GEMINI_API_BASE = "https://aiplatform.googleapis.com/v1/publishers/google/models"
GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"
OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions"

# Irregular past-tense verbs mapped to their base form for "didn't + past verb" fixes.
DIDNT_PAST_TO_BASE: dict[str, str] = {
    "went": "go",
    "ate": "eat",
    "saw": "see",
    "did": "do",
    "came": "come",
    "had": "have",
    "made": "make",
    "took": "take",
    "got": "get",
    "bought": "buy",
    "wrote": "write",
    "spoke": "speak",
    "slept": "sleep",
}

# Uncountable or irregular nouns commonly pluralized incorrectly with "-s".
UNCOUNTABLE_FIXES: dict[str, str] = {
    "informations": "information",
    "advices": "advice",
    "homeworks": "homework",
    "equipments": "equipment",
    "peoples": "people",
}

# Frequent everyday spelling mistakes handled by the offline Syntax Coach.
COMMON_TYPOS: dict[str, str] = {
    "alot": "a lot",
    "becuase": "because",
    "beacuse": "because",
    "recieve": "receive",
    "teh": "the",
    "freind": "friend",
    "tommorow": "tomorrow",
    "tomorow": "tomorrow",
    "definately": "definitely",
    "untill": "until",
    "wiht": "with",
    "dayl": "daily",
}

# Words starting with a vowel letter that have a consonant sound (take "a", not "an").
A_BEFORE_VOWEL_EXCEPTIONS = {
    "university",
    "user",
    "useful",
    "useless",
    "european",
    "one",
    "unique",
    "unit",
    "uniform",
    "union",
}

# Words starting with a silent consonant letter that have a vowel sound (take "an", not "a").
AN_BEFORE_CONSONANT_EXCEPTIONS = {
    "hour",
    "hours",
    "honest",
    "honor",
    "honour",
    "heir",
}

# Starter journaling vocabulary pool: tuples of (word, meaning, example_sentence).
JOURNAL_VOCAB_POOL: list[tuple[str, str, str]] = [
    (
        "productive",
        "getting a lot of useful work or tasks done",
        "I had a productive morning and finished my project early.",
    ),
    (
        "unwind",
        "to relax after a busy or stressful day",
        "In the evening, I listened to music to unwind.",
    ),
    (
        "highlight",
        "the best or most memorable part of a day or event",
        "Talking with my friend at lunch was the highlight of my day.",
    ),
    (
        "overwhelming",
        "feeling like there is too much to handle at once",
        "My schedule looked overwhelming at first, so I broke it into small steps.",
    ),
    (
        "grateful",
        "feeling thankful for something good in your life",
        "I feel grateful for the quiet walk I took before sunset.",
    ),
    (
        "accomplish",
        "to succeed in finishing something you planned to do",
        "Even on a tired day, it feels good to accomplish one small goal.",
    ),
]


class WritingAIServiceError(Exception):
    """Exception raised when an external AI provider fails to analyze a daily note.

    Attributes:
        message: Human-readable explanation safe to surface in API responses.
        status_code: Suggested HTTP status code (e.g. 429, 502, or 503).
    """

    def __init__(self, message: str, status_code: int = 502) -> None:
        """Initialize the service error with a message and HTTP status code.

        Args:
            message: User-friendly description of why the AI review failed.
            status_code: HTTP status code for FastAPI to return. Defaults to 502.
        """
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _clip_text(value: Any, max_len: int, fallback: str = "") -> str:
    """Safely convert a value to a trimmed string clipped to ``max_len`` characters.

    Args:
        value: Untrusted value from an LLM payload (may be ``None`` or non-string).
        max_len: Maximum allowed length, including the trailing ellipsis when clipped.
        fallback: Value returned if ``value`` is empty or whitespace-only.

    Returns:
        A stripped string guaranteed to be at most ``max_len`` characters long.
    """
    text = str(value or "").strip()
    if not text:
        return fallback
    if len(text) <= max_len:
        return text
    return text[: max_len - 1].rstrip() + "…"


def _resolve_provider(settings: Settings) -> tuple[str, str, str]:
    """Select the active AI provider, model identifier, and API key from settings.

    When ``settings.ai_provider`` is explicitly set to ``gemini``, ``groq``, or
    ``openrouter``, the matching API key must be present or a ``503`` error is raised.
    In ``auto`` mode, the first configured key is chosen in order
    (Gemini -> Groq -> OpenRouter), falling back to ``local_coach`` if none are set.

    Args:
        settings: Application configuration loaded from environment / ``backend/.env``.

    Returns:
        A 3-tuple of ``(provider_name, model_name, api_key)``.

    Raises:
        WritingAIServiceError: If an explicit external provider is selected without
            its corresponding API key configured.
    """
    provider = settings.ai_provider.strip().lower()

    if provider == "local":
        return "local_coach", "built-in-syntax-coach", ""

    if provider == "gemini":
        if not settings.gemini_api_key.strip():
            raise WritingAIServiceError(
                "AI_PROVIDER is set to 'gemini' but GEMINI_API_KEY is missing in backend/.env.",
                status_code=503,
            )
        return "gemini", settings.gemini_model, settings.gemini_api_key.strip()

    if provider == "groq":
        if not settings.groq_api_key.strip():
            raise WritingAIServiceError(
                "AI_PROVIDER is set to 'groq' but GROQ_API_KEY is missing in backend/.env.",
                status_code=503,
            )
        return "groq", settings.groq_model, settings.groq_api_key.strip()

    if provider == "openrouter":
        if not settings.openrouter_api_key.strip():
            raise WritingAIServiceError(
                "AI_PROVIDER is set to 'openrouter' but OPENROUTER_API_KEY is missing in backend/.env.",
                status_code=503,
            )
        return "openrouter", settings.openrouter_model, settings.openrouter_api_key.strip()

    # Auto mode: pick the first configured external AI key, otherwise use local coach.
    if settings.gemini_api_key.strip():
        return "gemini", settings.gemini_model, settings.gemini_api_key.strip()
    if settings.groq_api_key.strip():
        return "groq", settings.groq_model, settings.groq_api_key.strip()
    if settings.openrouter_api_key.strip():
        return "openrouter", settings.openrouter_model, settings.openrouter_api_key.strip()

    return "local_coach", "built-in-syntax-coach", ""


def _build_prompts(title: str, content: str, english_level: str) -> tuple[str, str]:
    """Construct the system and user prompts for structured JSON writing feedback.

    Args:
        title: Title of the learner's daily note.
        content: Raw paragraph written by the learner.
        english_level: Learner's CEFR level (e.g. ``A2``, ``B1``, ``B2``).

    Returns:
        A ``(system_prompt, user_prompt)`` tuple ready to send to an LLM.
    """
    system_prompt = (
        "You are a warm, practical English writing coach. "
        "Your job is to review a learner's short daily note and teach syntax & grammar "
        "in tiny, bite-sized steps so learning feels light and never boring.\n"
        "Rules:\n"
        "- Tailor explanations to the learner's CEFR English level.\n"
        "- Return ONLY valid JSON (no markdown fences, no extra prose).\n"
        "- Keep each lesson short (1-2 simple sentences for why_wrong, one clear syntax formula, one quick example).\n"
        "- Return at most 5 lessons focusing on the most helpful syntax/grammar fixes.\n"
        "- If the note has no mistakes, return an empty lessons list and praise what worked well.\n"
        "- Preserve the learner's original meaning and tone in corrected_text.\n"
        "Required JSON shape:\n"
        "{\n"
        '  "overall_encouragement": "One friendly sentence about the learner\'s note.",\n'
        '  "corrected_text": "The full note with grammar and syntax fixed.",\n'
        '  "natural_version": "A slightly smoother everyday English rewrite.",\n'
        '  "syntax_rules": [\n'
        '    {"name": "Rule Name", "pattern": "Short syntax pattern", "short_tip": "1-line practical tip"}\n'
        "  ],\n"
        '  "lessons": [\n'
        "    {\n"
        '      "category": "Verb Tense | Articles | Prepositions | Word Order | Subject-Verb | Spelling | Punctuation",\n'
        '      "rule_title": "Short memorable rule title",\n'
        '      "rule_formula": "Compact formula like Subject + past verb",\n'
        '      "original_snippet": "Exact phrase from the learner note",\n'
        '      "corrected_snippet": "Corrected version of that phrase",\n'
        '      "why_wrong": "1-2 simple sentences explaining WHY it was wrong.",\n'
        '      "quick_example": "One short everyday example sentence."\n'
        "    }\n"
        "  ],\n"
        '  "suggested_words": [\n'
        '    {"word": "useful word", "meaning": "short clear meaning", "example": "natural example sentence"}\n'
        "  ]\n"
        "}"
    )

    user_prompt = (
        f"Learner English Level: {english_level}\n"
        f"Note Title: {title}\n"
        f"Daily Note:\n{content}"
    )
    return system_prompt, user_prompt


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Extract and parse a JSON object from raw LLM text output.

    Handles both plain JSON responses and responses wrapped in optional markdown
    code fences (```` ```json ... ``` ````) or surrounded by stray prose.

    Args:
        raw_text: Raw string returned by an LLM completion endpoint.

    Returns:
        The parsed top-level JSON dictionary.

    Raises:
        WritingAIServiceError: With status ``502`` if no valid JSON object can be parsed.
    """
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned).strip()

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        try:
            parsed = json.loads(cleaned[start : end + 1])
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError as exc:
            raise WritingAIServiceError(
                "AI returned an invalid JSON response. Please try again.",
                status_code=502,
            ) from exc

    raise WritingAIServiceError(
        "AI returned an unreadable response format. Please try again.",
        status_code=502,
    )


def _normalize_feedback(
    raw_data: dict[str, Any],
    *,
    original_text: str,
    ai_source: str,
    ai_model: str,
) -> WritingFeedback:
    """Validate, sanitize, and cap untrusted AI JSON into a ``WritingFeedback`` model.

    Enforces schema string limits and list caps (``MAX_SYNTAX_RULES_PER_NOTE``,
    ``MAX_LESSONS_PER_NOTE``, ``MAX_SUGGESTED_WORDS_PER_NOTE``), dropping incomplete
    entries rather than failing the whole review.

    Args:
        raw_data: Unvalidated dictionary parsed from the LLM response.
        original_text: Learner's original paragraph used as fallback if ``corrected_text``
            is missing.
        ai_source: Provider identifier recorded in feedback metadata (e.g. ``"groq"``).
        ai_model: Model identifier recorded in feedback metadata.

    Returns:
        A fully validated ``WritingFeedback`` Pydantic instance.
    """
    corrected_text = _clip_text(raw_data.get("corrected_text"), 5000, fallback=original_text)
    natural_version = _clip_text(raw_data.get("natural_version"), 5000, fallback=corrected_text)
    encouragement = _clip_text(
        raw_data.get("overall_encouragement"),
        320,
        fallback="Great daily writing habit! Review one small lesson at a time below.",
    )

    rules: list[SyntaxRuleSummary] = []
    raw_rules = raw_data.get("syntax_rules")
    if isinstance(raw_rules, list):
        for item in raw_rules[:MAX_SYNTAX_RULES_PER_NOTE]:
            if not isinstance(item, dict):
                continue
            name = _clip_text(item.get("name"), 80)
            pattern = _clip_text(item.get("pattern"), 180)
            short_tip = _clip_text(item.get("short_tip"), 240)
            if name and pattern and short_tip:
                rules.append(
                    SyntaxRuleSummary(name=name, pattern=pattern, short_tip=short_tip)
                )

    lessons: list[WritingLesson] = []
    raw_lessons = raw_data.get("lessons")
    if isinstance(raw_lessons, list):
        for item in raw_lessons[:MAX_LESSONS_PER_NOTE]:
            if not isinstance(item, dict):
                continue
            original_snippet = _clip_text(item.get("original_snippet"), 300)
            corrected_snippet = _clip_text(item.get("corrected_snippet"), 300)
            why_wrong = _clip_text(item.get("why_wrong"), 360)
            if not (original_snippet and corrected_snippet and why_wrong):
                continue
            lessons.append(
                WritingLesson(
                    id=len(lessons) + 1,
                    category=_clip_text(item.get("category"), 60, fallback="Syntax"),
                    rule_title=_clip_text(item.get("rule_title"), 100, fallback="Sentence Syntax"),
                    rule_formula=_clip_text(
                        item.get("rule_formula"),
                        180,
                        fallback="Check verb form and word order",
                    ),
                    original_snippet=original_snippet,
                    corrected_snippet=corrected_snippet,
                    why_wrong=why_wrong,
                    quick_example=_clip_text(
                        item.get("quick_example"),
                        240,
                        fallback=corrected_snippet,
                    ),
                )
            )

    suggested_words: list[SuggestedWord] = []
    raw_words = raw_data.get("suggested_words")
    if isinstance(raw_words, list):
        for item in raw_words[:MAX_SUGGESTED_WORDS_PER_NOTE]:
            if not isinstance(item, dict):
                continue
            word = _clip_text(item.get("word"), 60)
            meaning = _clip_text(item.get("meaning"), 300)
            example = _clip_text(item.get("example"), 400)
            if len(word) >= 1 and len(meaning) >= 2 and len(example) >= 3:
                suggested_words.append(
                    SuggestedWord(word=word, meaning=meaning, example=example)
                )

    return WritingFeedback(
        ai_source=ai_source,
        ai_model=ai_model,
        overall_encouragement=encouragement,
        corrected_text=corrected_text,
        natural_version=natural_version,
        syntax_rules=rules,
        lessons=lessons,
        suggested_words=suggested_words,
    )


def _post_json(
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str],
    provider_label: str,
) -> dict[str, Any]:
    """Send an HTTP POST request with a JSON body and parse the JSON response.

    Uses Python's standard library ``urllib`` with a custom ``User-Agent`` header
    (required so proxies such as Cloudflare in front of Groq do not reject the
    default ``Python-urllib`` user agent) and a 25-second timeout.

    Args:
        url: Full destination endpoint URL.
        payload: JSON-serializable request body.
        headers: Additional HTTP headers (e.g. ``Authorization``).
        provider_label: Human-readable provider name used in error messages.

    Returns:
        Parsed JSON response body as a dictionary.

    Raises:
        WritingAIServiceError:
            - ``429`` if the provider rate-limits the request.
            - ``502`` on HTTP 4xx/5xx upstream errors or invalid JSON responses.
            - ``503`` on network connectivity errors or timeouts.
    """
    body = json.dumps(payload).encode("utf-8")
    request = Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "User-Agent": "PracticeWebApp/1.0",
            **headers,
        },
        method="POST",
    )

    try:
        with urlopen(request, timeout=25) as response:
            return json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        detail = ""
        try:
            err_body = exc.read().decode("utf-8", errors="replace").strip()
            err_json = json.loads(err_body)
            if isinstance(err_json, dict) and isinstance(err_json.get("error"), dict):
                detail = str(err_json["error"].get("message") or "").strip()
        except Exception:
            detail = ""

        if exc.code in (401, 403):
            msg = f"{provider_label} rejected the request (HTTP {exc.code})."
            if detail:
                msg = f"{msg} {detail}"
            else:
                msg = f"{msg} Check your API key in backend/.env."
            raise WritingAIServiceError(msg, status_code=502) from exc
        if exc.code == 429:
            raise WritingAIServiceError(
                f"{provider_label} rate limit reached. Wait a moment and try again.",
                status_code=429,
            ) from exc
        msg = f"{provider_label} returned HTTP {exc.code}."
        if detail:
            msg = f"{msg} {detail}"
        raise WritingAIServiceError(msg, status_code=502) from exc
    except (URLError, TimeoutError) as exc:
        raise WritingAIServiceError(
            f"Could not reach {provider_label}. Check your internet connection.",
            status_code=503,
        ) from exc
    except json.JSONDecodeError as exc:
        raise WritingAIServiceError(
            f"Received unreadable JSON from {provider_label}.",
            status_code=502,
        ) from exc


def _call_gemini(
    *,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
) -> dict[str, Any]:
    """Call Google's Gemini ``generateContent`` REST API in JSON response mode.

    Automatically selects the Vertex AI Express endpoint for ``AQ.`` keys and the
    Google AI Studio endpoint for standard ``AIza...`` keys.

    Args:
        api_key: Gemini or Vertex AI Express API key.
        model: Gemini model name (e.g. ``gemini-2.5-flash``).
        system_prompt: Coach instructions and target JSON schema.
        user_prompt: Learner level, title, and daily note content.

    Returns:
        Parsed JSON feedback dictionary returned by the model.

    Raises:
        WritingAIServiceError: If the HTTP request fails, returns no candidates/text,
            or contains invalid JSON.
    """
    base_url = (
        VERTEX_EXPRESS_GEMINI_API_BASE
        if api_key.startswith("AQ.")
        else GEMINI_API_BASE
    )
    url = f"{base_url}/{model}:generateContent?key={api_key}"
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }
    data = _post_json(url, payload, headers={}, provider_label="Gemini API")

    candidates = data.get("candidates") or []
    if not candidates:
        raise WritingAIServiceError("Gemini API returned no response candidates.", status_code=502)

    parts = candidates[0].get("content", {}).get("parts") or []
    text = "".join(str(part.get("text") or "") for part in parts if isinstance(part, dict))
    if not text.strip():
        raise WritingAIServiceError("Gemini API returned an empty response.", status_code=502)

    return _extract_json_object(text)


def _call_openai_compatible(
    *,
    url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    provider_label: str,
    extra_headers: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Call an OpenAI-compatible chat completions endpoint (Groq or OpenRouter).

    Enables ``response_format={"type": "json_object"}`` when calling Groq API.

    Args:
        url: Chat completions endpoint URL.
        api_key: Bearer API key for the provider.
        model: Model identifier supported by the provider.
        system_prompt: Coach instructions and target JSON schema.
        user_prompt: Learner level, title, and daily note content.
        provider_label: Provider display label (e.g. ``"Groq API"``).
        extra_headers: Optional provider-specific headers (e.g. ``X-Title``).

    Returns:
        Parsed JSON feedback dictionary extracted from the assistant message.

    Raises:
        WritingAIServiceError: If the request fails, returns no choices/content,
            or produces unreadable JSON.
    """
    headers = {"Authorization": f"Bearer {api_key}"}
    if extra_headers:
        headers.update(extra_headers)

    payload: dict[str, Any] = {
        "model": model,
        "temperature": 0.2,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    if provider_label == "Groq API":
        payload["response_format"] = {"type": "json_object"}

    data = _post_json(url, payload, headers=headers, provider_label=provider_label)
    choices = data.get("choices") or []
    if not choices:
        raise WritingAIServiceError(f"{provider_label} returned no completion choices.", status_code=502)

    content = str(choices[0].get("message", {}).get("content") or "")
    if not content.strip():
        raise WritingAIServiceError(f"{provider_label} returned an empty message.", status_code=502)

    return _extract_json_object(content)


def _preserve_case(original: str, replacement: str) -> str:
    """Adjust ``replacement`` to match the capitalization pattern of ``original``.

    Args:
        original: Matched word or phrase from the learner's text.
        replacement: Lowercase replacement word or phrase.

    Returns:
        ``replacement`` in uppercase, title-case (first letter), or as-is.
    """
    if original.isupper():
        return replacement.upper()
    if original[:1].isupper():
        return replacement[:1].upper() + replacement[1:]
    return replacement


def _analyze_with_local_coach(
    *,
    content: str,
    english_level: str,
) -> WritingFeedback:
    """Analyze a daily note offline using deterministic English syntax rules.

    Checks up to 13 common learner issues in order (capitalizing ``I``,
    ``didn't`` + past verb, past time markers, ``am`` + base verb, third-person
    singular agreement, plural ``was``, ``a``/``an`` articles, double comparatives,
    ``every days``, uncountable plurals, common typos, sentence capitalization,
    and missing end punctuation) and appends up to 3 starter vocabulary suggestions.

    Args:
        content: Learner's daily note paragraph.
        english_level: Learner's CEFR level shown in the encouragement message.

    Returns:
        A ``WritingFeedback`` instance tagged with ``ai_source="local_coach"``.
    """
    corrected = re.sub(r"[ \t]{2,}", " ", content)
    lessons: list[WritingLesson] = []
    rules: list[SyntaxRuleSummary] = []
    seen_rule_keys: set[str] = set()

    def add_lesson(
        rule_key: str,
        *,
        category: str,
        rule_title: str,
        rule_formula: str,
        original_snippet: str,
        corrected_snippet: str,
        why_wrong: str,
        quick_example: str,
        rule_tip: str,
    ) -> None:
        """Record one micro-lesson and its matching syntax rule if not yet added."""
        if rule_key in seen_rule_keys or len(lessons) >= MAX_LESSONS_PER_NOTE:
            return
        seen_rule_keys.add(rule_key)
        lessons.append(
            WritingLesson(
                id=len(lessons) + 1,
                category=category,
                rule_title=rule_title,
                rule_formula=rule_formula,
                original_snippet=original_snippet,
                corrected_snippet=corrected_snippet,
                why_wrong=why_wrong,
                quick_example=quick_example,
            )
        )
        if len(rules) < MAX_SYNTAX_RULES_PER_NOTE:
            rules.append(
                SyntaxRuleSummary(
                    name=rule_title,
                    pattern=rule_formula,
                    short_tip=rule_tip,
                )
            )

    # Rule 1: Lowercase pronoun "i" and contractions ("i'm", "i've", "i'll", "i'd").
    pronoun_match = re.search(r"\bi(?:'m|'ve|'ll|'d)?\b", corrected)
    if pronoun_match:
        bad = pronoun_match.group(0)
        fixed = "I" + bad[1:]
        corrected = re.sub(r"\bi('m|'ve|'ll|'d)?\b", lambda m: "I" + (m.group(1) or ""), corrected)
        add_lesson(
            "pronoun_i",
            category="Capitalization",
            rule_title="Always Capitalize 'I'",
            rule_formula="I / I'm / I've (always uppercase)",
            original_snippet=bad,
            corrected_snippet=fixed,
            why_wrong="In English, the pronoun 'I' is always capitalized, even in the middle of a sentence.",
            quick_example="After lunch, I took a short walk outside.",
            rule_tip="Always write the pronoun 'I' with a capital letter anywhere in a sentence.",
        )

    # Rule 2: "didn't + past verb" -> "didn't + base verb".
    didnt_pattern = re.compile(
        r"\b(didn['’]t|did not)\s+(" + "|".join(DIDNT_PAST_TO_BASE.keys()) + r")\b",
        flags=re.IGNORECASE,
    )
    didnt_match = didnt_pattern.search(corrected)
    if didnt_match:
        aux = didnt_match.group(1)
        past_verb = didnt_match.group(2)
        base_verb = DIDNT_PAST_TO_BASE[past_verb.lower()]
        fixed_phrase = f"{aux} {base_verb}"
        corrected = didnt_pattern.sub(
            lambda m: f"{m.group(1)} {DIDNT_PAST_TO_BASE[m.group(2).lower()]}",
            corrected,
        )
        add_lesson(
            "didnt_base_verb",
            category="Verb Tense",
            rule_title="Base Verb After 'didn't'",
            rule_formula="Subject + didn't + base verb",
            original_snippet=didnt_match.group(0),
            corrected_snippet=fixed_phrase,
            why_wrong="'Didn't' already carries the past tense, so the main verb returns to its base form.",
            quick_example="I didn't go to the gym because it rained.",
            rule_tip="Never use a second past-tense verb right after 'didn't' or 'did not'.",
        )

    # Rule 3: "Yesterday I go" -> "Yesterday I went".
    yesterday_go = re.search(r"\b(yesterday)\s+(I)\s+(go)\b", corrected, flags=re.IGNORECASE)
    if yesterday_go:
        fixed_phrase = f"{yesterday_go.group(1)} I went"
        corrected = re.sub(
            r"\b(yesterday)\s+I\s+go\b",
            lambda m: f"{m.group(1)} I went",
            corrected,
            flags=re.IGNORECASE,
        )
        add_lesson(
            "yesterday_past",
            category="Verb Tense",
            rule_title="Past Simple with Past Time Words",
            rule_formula="Yesterday + Subject + past verb",
            original_snippet=yesterday_go.group(0),
            corrected_snippet=fixed_phrase,
            why_wrong="'Yesterday' refers to a finished time in the past, so 'go' needs its past form 'went'.",
            quick_example="Yesterday I went to the library for two hours.",
            rule_tip="Match past time words like 'yesterday' or 'last night' with past-tense verbs.",
        )

    # Rule 4: "I am go / work / study / eat / like / want" -> remove extra "am".
    be_base_pattern = re.compile(
        r"\b(I)\s+am\s+(go|work|study|eat|play|like|want|have|think|feel)\b",
        flags=re.IGNORECASE,
    )
    be_base_match = be_base_pattern.search(corrected)
    if be_base_match:
        verb = be_base_match.group(2).lower()
        fixed_phrase = f"I {verb}"
        corrected = be_base_pattern.sub(lambda m: f"I {m.group(2).lower()}", corrected)
        add_lesson(
            "be_plus_base",
            category="Verb Syntax",
            rule_title="Don't Put 'am' Before a Base Action Verb",
            rule_formula="I + verb (habit) OR I am + verb-ing (now)",
            original_snippet=be_base_match.group(0),
            corrected_snippet=fixed_phrase,
            why_wrong="In English, 'am' cannot sit directly before a base verb. Use 'I + verb' for routines or 'I am + verb-ing' for actions happening right now.",
            quick_example="I study English every morning, and right now I am writing a note.",
            rule_tip="Use 'am/is/are' with '-ing' verbs or adjectives, not with plain base verbs.",
        )

    # Rule 5: Third-person singular subject-verb agreement ("he/she/it don't / have / go").
    third_person_pattern = re.compile(
        r"\b(he|she|it)\s+(don't|dont|have|go)\b",
        flags=re.IGNORECASE,
    )
    third_match = third_person_pattern.search(corrected)
    if third_match:
        subj = third_match.group(1)
        bad_verb = third_match.group(2).lower()
        replacement_map = {
            "don't": "doesn't",
            "dont": "doesn't",
            "have": "has",
            "go": "goes",
        }
        fixed_verb = replacement_map[bad_verb]
        corrected = third_person_pattern.sub(
            lambda m: f"{m.group(1)} {replacement_map[m.group(2).lower()]}",
            corrected,
        )
        add_lesson(
            "third_person_sva",
            category="Subject-Verb",
            rule_title="Third-Person Singular Verb Agreement",
            rule_formula="He / She / It + verb-s / has / doesn't",
            original_snippet=third_match.group(0),
            corrected_snippet=f"{subj} {fixed_verb}",
            why_wrong="With 'he', 'she', or 'it' in the present simple, English verbs take the singular form ('goes', 'has', 'doesn't').",
            quick_example="She has a meeting at 10, so she doesn't drink coffee late.",
            rule_tip="Check every 'he/she/it' subject in present simple for '-s', 'has', or 'doesn't'.",
        )

    # Rule 6: Plural subject with "was" ("they/we/you was" -> "were").
    plural_was_pattern = re.compile(r"\b(they|we|you)\s+was\b", flags=re.IGNORECASE)
    plural_was_match = plural_was_pattern.search(corrected)
    if plural_was_match:
        subj = plural_was_match.group(1)
        corrected = plural_was_pattern.sub(lambda m: f"{m.group(1)} were", corrected)
        add_lesson(
            "plural_were",
            category="Subject-Verb",
            rule_title="Use 'were' with We, You, and They",
            rule_formula="We / You / They + were",
            original_snippet=plural_was_match.group(0),
            corrected_snippet=f"{subj} were",
            why_wrong="'Was' is for singular subjects (I/he/she/it). Use 'were' with 'we', 'you', and 'they'.",
            quick_example="We were tired after class, so we went home early.",
            rule_tip="Pair 'we', 'you', and 'they' with 'were' in the past tense.",
        )

    # Rule 7: Article "a" before vowel sound ("a apple" -> "an apple").
    a_vowel_pattern = re.compile(r"\b(a)\s+([aeiou][a-z]+)\b", flags=re.IGNORECASE)
    for match in a_vowel_pattern.finditer(corrected):
        next_word = match.group(2)
        if next_word.lower() in A_BEFORE_VOWEL_EXCEPTIONS:
            continue
        fixed_article = _preserve_case(match.group(1), "an")
        bad_phrase = match.group(0)
        fixed_phrase = f"{fixed_article} {next_word}"
        corrected = corrected[: match.start()] + fixed_phrase + corrected[match.end() :]
        add_lesson(
            "article_an",
            category="Articles",
            rule_title="Use 'an' Before a Vowel Sound",
            rule_formula="an + vowel sound (a, e, i, o, u)",
            original_snippet=bad_phrase,
            corrected_snippet=fixed_phrase,
            why_wrong="Because the next word begins with a vowel sound, 'an' makes the phrase smooth and grammatically correct.",
            quick_example="I read an interesting article during breakfast.",
            rule_tip="Use 'an' before vowel sounds (an hour, an idea) and 'a' before consonant sounds.",
        )
        break

    # Rule 8: Article "an" before consonant sound ("an book" -> "a book").
    an_cons_pattern = re.compile(
        r"\b(an)\s+([bcdfghjklmnpqrstvwxyz][a-z]+)\b",
        flags=re.IGNORECASE,
    )
    for match in an_cons_pattern.finditer(corrected):
        next_word = match.group(2)
        if next_word.lower() in AN_BEFORE_CONSONANT_EXCEPTIONS:
            continue
        fixed_article = _preserve_case(match.group(1), "a")
        bad_phrase = match.group(0)
        fixed_phrase = f"{fixed_article} {next_word}"
        corrected = corrected[: match.start()] + fixed_phrase + corrected[match.end() :]
        add_lesson(
            "article_a",
            category="Articles",
            rule_title="Use 'a' Before a Consonant Sound",
            rule_formula="a + consonant sound",
            original_snippet=bad_phrase,
            corrected_snippet=fixed_phrase,
            why_wrong="Because the next word starts with a consonant sound, use 'a' instead of 'an'.",
            quick_example="I wrote a short summary of my day.",
            rule_tip="Listen to the starting sound of the next word to pick 'a' vs 'an'.",
        )
        break

    # Rule 9: Double comparative ("more better" -> "better").
    double_comp_pattern = re.compile(
        r"\bmore\s+(better|easier|faster|bigger|smaller|worse|happier)\b",
        flags=re.IGNORECASE,
    )
    double_comp_match = double_comp_pattern.search(corrected)
    if double_comp_match:
        adj = double_comp_match.group(1)
        corrected = double_comp_pattern.sub(lambda m: m.group(1), corrected)
        add_lesson(
            "double_comparative",
            category="Word Choice",
            rule_title="Avoid Double Comparatives",
            rule_formula="better / easier (not 'more better')",
            original_snippet=double_comp_match.group(0),
            corrected_snippet=adj,
            why_wrong=f"'{adj}' is already a comparative word, so adding 'more' in front of it repeats the comparison.",
            quick_example="My writing feels much better than last month.",
            rule_tip="Use 'much' (e.g., 'much better') instead of 'more' before '-er' or irregular comparatives.",
        )

    # Rule 10: Uncountable nouns & "every days".
    every_days_match = re.search(r"\bevery\s+days\b", corrected, flags=re.IGNORECASE)
    if every_days_match:
        fixed_phrase = _preserve_case(every_days_match.group(0), "every day")
        corrected = re.sub(r"\bevery\s+days\b", fixed_phrase, corrected, flags=re.IGNORECASE)
        add_lesson(
            "every_day",
            category="Nouns",
            rule_title="Singular Noun After 'every'",
            rule_formula="every + singular noun (every day, every morning)",
            original_snippet=every_days_match.group(0),
            corrected_snippet=fixed_phrase,
            why_wrong="'Every' is always followed by a singular countable noun, never a plural '-s' noun.",
            quick_example="I try to write a short note every day.",
            rule_tip="Always use a singular noun right after 'every' or 'each'.",
        )

    uncountable_pattern = re.compile(
        r"\b(" + "|".join(UNCOUNTABLE_FIXES.keys()) + r")\b",
        flags=re.IGNORECASE,
    )
    uncountable_match = uncountable_pattern.search(corrected)
    if uncountable_match:
        bad_word = uncountable_match.group(1)
        fixed_word = _preserve_case(bad_word, UNCOUNTABLE_FIXES[bad_word.lower()])
        corrected = uncountable_pattern.sub(
            lambda m: _preserve_case(m.group(1), UNCOUNTABLE_FIXES[m.group(1).lower()]),
            corrected,
        )
        add_lesson(
            "uncountable_nouns",
            category="Nouns",
            rule_title="Uncountable & Irregular Plurals",
            rule_formula="information / advice / homework / people (no '-s')",
            original_snippet=bad_word,
            corrected_snippet=fixed_word,
            why_wrong=f"'{fixed_word}' does not take a plural '-s' in standard English.",
            quick_example="I found helpful information and shared it with people in my class.",
            rule_tip="Keep uncountable nouns like 'information', 'advice', and 'homework' singular.",
        )

    # Rule 11: Common spelling typos.
    typo_pattern = re.compile(
        r"\b(" + "|".join(COMMON_TYPOS.keys()) + r")\b",
        flags=re.IGNORECASE,
    )
    typo_match = typo_pattern.search(corrected)
    if typo_match:
        bad_word = typo_match.group(1)
        fixed_word = _preserve_case(bad_word, COMMON_TYPOS[bad_word.lower()])
        corrected = typo_pattern.sub(
            lambda m: _preserve_case(m.group(1), COMMON_TYPOS[m.group(1).lower()]),
            corrected,
        )
        add_lesson(
            "common_spelling",
            category="Spelling",
            rule_title="Clean Up Common Spelling Slip",
            rule_formula=f"'{bad_word}' -> '{fixed_word}'",
            original_snippet=bad_word,
            corrected_snippet=fixed_word,
            why_wrong=f"'{bad_word}' is a very common typo; the standard English spelling is '{fixed_word}'.",
            quick_example=f"I noticed '{fixed_word}' looks much cleaner in my daily note.",
            rule_tip="Do a quick 10-second scan for frequent typos like 'a lot', 'because', and 'daily'.",
        )

    # Rule 12: Capitalize first letter of sentences.
    first_char_match = re.match(r"^(\s*)([a-z])", corrected)
    if first_char_match:
        bad_start = corrected[: min(24, len(corrected))].strip()
        corrected = re.sub(
            r"(^|[.!?]\s+|\n+)([a-z])",
            lambda m: m.group(1) + m.group(2).upper(),
            corrected,
        )
        fixed_start = corrected[: min(24, len(corrected))].strip()
        add_lesson(
            "sentence_cap",
            category="Punctuation",
            rule_title="Start Every Sentence with a Capital Letter",
            rule_formula="Capital letter at start of each sentence",
            original_snippet=bad_start,
            corrected_snippet=fixed_start,
            why_wrong="Starting each sentence with a capital letter makes your paragraph immediately clear to read.",
            quick_example="Today was busy. In the evening, I finally got some rest.",
            rule_tip="Capitalize the first word of every new sentence and paragraph.",
        )

    # Rule 13: Add missing end punctuation on the paragraph.
    if corrected and corrected[-1] not in ".!?":
        tail_before = corrected[-min(28, len(corrected)) :].strip()
        corrected = corrected + "."
        tail_after = corrected[-min(29, len(corrected)) :].strip()
        add_lesson(
            "end_punctuation",
            category="Punctuation",
            rule_title="Close Your Sentence with End Punctuation",
            rule_formula="Sentence + . / ! / ?",
            original_snippet=tail_before,
            corrected_snippet=tail_after,
            why_wrong="Ending your thought with a period (or '?' / '!') clearly signals where the sentence finishes.",
            quick_example="I cooked pasta for dinner and watched a short movie.",
            rule_tip="Finish every sentence with a period, question mark, or exclamation mark.",
        )

    if not rules:
        rules.append(
            SyntaxRuleSummary(
                name="Clean Basic Syntax",
                pattern="Subject + Verb + Object + Clear Punctuation",
                short_tip="Your sentences already follow clean capitalization, verb forms, and punctuation.",
            )
        )

    if lessons:
        encouragement = (
            f"Nice daily note ({english_level} practice)! We spotted {len(lessons)} quick "
            f"{'fix' if len(lessons) == 1 else 'fixes'} — take them one step at a time below."
        )
    else:
        encouragement = (
            f"Great job ({english_level} practice)! Your note has clean basic syntax — "
            "add a Gemini or Groq key in backend/.env anytime for deeper AI nuance and rewrites."
        )

    # Pick 3 helpful journaling words that are not already in the user's note.
    lower_content = content.lower()
    suggested_words: list[SuggestedWord] = []
    for word, meaning, example in JOURNAL_VOCAB_POOL:
        if word not in lower_content:
            suggested_words.append(SuggestedWord(word=word, meaning=meaning, example=example))
        if len(suggested_words) >= 3:
            break

    return WritingFeedback(
        ai_source="local_coach",
        ai_model="built-in-syntax-coach",
        overall_encouragement=encouragement,
        corrected_text=corrected,
        natural_version=corrected,
        syntax_rules=rules,
        lessons=lessons,
        suggested_words=suggested_words,
    )


def analyze_daily_note(
    *,
    title: str,
    content: str,
    english_level: str,
    settings: Settings,
) -> WritingFeedback:
    """Analyze a learner's daily note and return structured syntax feedback.

    Public entry point called by the Writing Practice API routes. Dispatches to
    Gemini, Groq, OpenRouter, or the built-in offline Syntax Coach according to
    ``settings``.

    Args:
        title: Title of the daily note card.
        content: Learner's written paragraph to review.
        english_level: Learner's CEFR level (e.g. ``"B1"``) used to tailor tone
            and explanations.
        settings: Application settings containing provider selection and API keys.

    Returns:
        A validated ``WritingFeedback`` object containing encouragement,
        ``corrected_text``, ``natural_version``, ``syntax_rules``, step-by-step
        ``lessons``, and ``suggested_words``.

    Raises:
        WritingAIServiceError: If an external AI provider is misconfigured,
            unreachable, rate-limited, or returns an invalid response.
    """
    provider, model, api_key = _resolve_provider(settings)

    if provider == "local_coach":
        return _analyze_with_local_coach(content=content, english_level=english_level)

    system_prompt, user_prompt = _build_prompts(title, content, english_level)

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

    return _normalize_feedback(
        raw_data,
        original_text=content,
        ai_source=provider,
        ai_model=model,
    )
