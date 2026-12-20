# Writing Practice (Daily Notes + AI Micro-Lessons) — Deep Technical Guide

This document is a **deep technical reference** for the **Writing Practice** feature across PostgreSQL, FastAPI (Python), our multi-provider AI service (`Gemini`, `Groq`, `OpenRouter`, plus a built-in offline **Syntax Coach** fallback), and Next.js (React/TypeScript).

---

## 1. Architecture & Request Flow

When a user writes a daily note card on `/writing` and clicks **Save & Check with AI**, the request flows through 4 layers:

```text
Browser (/writing)
   │  POST /api/writing/notes
   │  Header: Authorization: Bearer <JWT>
   │  Body: { note_date, title, content, run_ai_review: true }
   ▼
FastAPI Route: backend/app/api/routes/writing.py
   │  1. Verifies JWT via Depends(get_current_user)
   │  2. Validates note_date, title, and content via DailyNoteCreate (Pydantic)
   │  3. Checks (user_id, note_date) uniqueness -> 409 Conflict if that day already has a card
   │
   ├──▶ Service: backend/app/services/writing_ai.py -> analyze_daily_note()
   │      ├─ _resolve_provider(settings):
   │      │    • GEMINI_API_KEY set     -> Google Gemini REST API (JSON mode)
   │      │    • GROQ_API_KEY set       -> Groq OpenAI-compatible API (json_object)
   │      │    • OPENROUTER_API_KEY set -> OpenRouter chat completions API
   │      │    • No AI key set yet      -> Built-in local Syntax Coach (offline, $0)
   │      ├─ _extract_json_object(): strips optional ```json fences safely
   │      └─ _normalize_feedback(): clips/validates untrusted JSON into strict WritingFeedback
   │
   ├──▶ PostgreSQL Table: daily_notes (SQLAlchemy 2.0)
   │      └─ Saves original paragraph + corrected_text + structured feedback_json
   │         protected by UniqueConstraint("user_id", "note_date")
   ▼
Response: DailyNoteRead (HTTP 201)
   │
   ▼
Frontend: DailyNoteCard.tsx (Progressive Micro-Teaching UI)
   ├─ Displays Calendar Tile + Title + Your Original Paragraph
   └─ Right beneath your paragraph (NEVER dumps everything at once):
        • Tab 1 (Default): Step-by-Step Micro-Lessons — ONE lesson at a time (1 of N)
          with Syntax Rule Formula, Before -> After, Why it's wrong, Quick Example,
          and "Got it & Next ->" progress tracking
        • Tab 2: Corrected Version, More Natural Rewrite, and Applied Syntax Rules
        • Tab 3: Useful Words with 1-click "+ Save to Buffer" (POST /api/words)
```

---

## 2. Database Schema & Query Design

Files:
- ORM model: `backend/app/models/writing.py`
- Migration: `backend/alembic/versions/0005_create_daily_notes_table.py`

### Table Structure (`daily_notes`)

```text
users (1) ────────< (N) daily_notes
                          id              INTEGER PRIMARY KEY (indexed)
                          user_id         INTEGER NOT NULL FK -> users.id (ON DELETE CASCADE, indexed)
                          note_date       DATE NOT NULL (indexed)
                          title           VARCHAR(120) NOT NULL
                          content         TEXT NOT NULL
                          corrected_text  TEXT NULL
                          feedback_json   JSON NULL
                          created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
                          updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
                          UNIQUE (user_id, note_date) -- uq_daily_notes_user_date
```

### Critical Schema Choices (and Why)

1. **`DATE` instead of `TIMESTAMP` for `note_date`**:
   - A daily card belongs to a calendar day (`2026-12-16`), not a specific UTC second. Storing `DATE` avoids timezone bugs where writing at 11:30 PM local time accidentally lands on tomorrow in UTC.
   - `UniqueConstraint("user_id", "note_date")` enforces **"1 structured card per day per user"** directly at the database layer — even if two requests arrive at the same millisecond.
2. **Storing AI feedback in a `JSON` column (`feedback_json`) + `corrected_text`**:
   - Each card's micro-lessons, syntax rules, and suggested vocabulary are always read and replaced together as one snapshot for that note.
   - Putting them in `feedback_json` avoids 3 extra join tables (`note_lessons`, `note_rules`, `note_words`) while still keeping strict schema safety via Pydantic (`WritingFeedback.model_validate(note.feedback_json)`).
   - Keeping `corrected_text` as its own column makes it easy to inspect or search corrected paragraphs later.
3. **Stale feedback invalidation on `PATCH`**:
   - If a user edits their paragraph (`content` changes) and clicks **Save Draft** (`run_ai_review=False`), `update_daily_note()` explicitly clears `corrected_text = None` and `feedback_json = None`.
   - **Why this matters:** Otherwise the UI would show old syntax lessons pointing to phrases that no longer exist in the edited paragraph.

---

## 3. Key Engineering Decisions & Edge Cases

### Decision 1: Progressive Micro-Teaching Instead of a Wall of Text
Traditional grammar tools dump every error, rule, and explanation into one long scrollable block — which feels like a textbook and quickly gets boring.
- **Backend guardrails:** The AI system prompt explicitly asks for **at most 5 bite-sized lessons**, each with a short `rule_formula`, `original_snippet -> corrected_snippet`, 1–2 sentences for `why_wrong`, and 1 `quick_example`. `_normalize_feedback()` caps `lessons` to `MAX_LESSONS_PER_NOTE = 6` even if an LLM returns more.
- **Frontend stepper (`DailyNoteCard.tsx`):** Under the user's paragraph, the default tab displays **only Lesson 1 of N** with a progress track, clickable step pills, and a **`Got it & Next →`** button. The full corrected text and suggested words live in sibling tabs so the learner stays focused on one tiny concept at a time.

### Decision 2: Zero Extra Dependencies + Honest Local Fallback
- Following the same pattern as `backend/app/services/news.py`, all external LLM calls (`Gemini`, `Groq`, `OpenRouter`) use Python's built-in `urllib.request` + `json` — keeping `requirements.txt` lean and easy to understand.
- **Why include a local Syntax Coach fallback?** A student cloning or running the project locally should be able to test `/writing` immediately without being blocked by API signups. When no AI key is configured in `backend/.env`, `_resolve_provider()` falls back to `local_coach` (which catches common English errors like lowercase `i`, `didn't went`, `Yesterday I go`, `I am go`, `he don't/have/go`, `they was`, `a/an`, double comparatives, `every days`, uncountable plurals, capitalization, and end punctuation) and clearly labels the card with `ai_source: "local_coach"`.
- **Fail loudly when a key IS configured:** If a user sets `GEMINI_API_KEY` or `GROQ_API_KEY` and that call fails (`401`, `429`, timeout), the backend raises a clear `WritingAIServiceError` HTTP error instead of silently falling back — so invalid keys or rate limits are never hidden.

### Decision 3: Treating LLM Output as Untrusted Input
LLMs occasionally wrap JSON in ` ```json ... ``` ` markdown fences, omit optional fields, or exceed string lengths.
- `_extract_json_object()` strips markdown fences and safely locates the `{ ... }` JSON payload.
- `_normalize_feedback()` clips every string (`_clip_text`) and builds validated Pydantic models (`SyntaxRuleSummary`, `WritingLesson`, `SuggestedWord`, `WritingFeedback`) so malformed AI output can never crash the database write or frontend rendering.

### Decision 4: Preventing Race Conditions & LIKE Injection
- **Duplicate date race condition:** `create_daily_note()` checks for an existing `(user_id, note_date)` before calling the AI (saving API quota!) **and** wraps `db.commit()` in `try ... except IntegrityError` to return `409 Conflict` cleanly if two tabs submit simultaneously.
- **Escaping `ILIKE` search wildcards:** `_escape_like()` escapes `%`, `_`, and `\` before building `f"%{_escape_like(search)}%"` with `escape="\\"` so searching `"100%"` matches the literal percent sign instead of acting as a SQL wildcard.

### Decision 5: Security (Keys Stay Backend-Only)
All AI API keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`) live strictly in `backend/.env` and are read only by `backend/app/core/config.py`. The Next.js frontend only talks to `/api/writing/*` using the user's JWT.

### Real Bug Caught During Testing: SQLAlchemy `JSON` Stores `None` as JSON `'null'`
- **Symptom:** Creating a draft note (`feedback_json=None`) still counted as reviewed in `WHERE feedback_json IS NOT NULL`.
- **Root Cause:** By default in SQLAlchemy, `JSON()` serializes Python `None` as the JSON literal `'null'` instead of a SQL `NULL`, so `IS NOT NULL` evaluates to `True`!
- **Fix:** Configured `JSON(none_as_null=True)` on `DailyNote.feedback_json` in `backend/app/models/writing.py` and checked both `corrected_text.is_not(None)` and `feedback_json.is_not(None)` in `list_daily_notes()`.

---

## 4. Python & SQL Syntax Reference (Beginner Guide)

| Pattern Used in Code | File | What It Does (and TypeScript/NestJS Equivalent) |
|---|---|---|
| `date` vs `datetime` | `models/writing.py`, `schemas/writing.py` | `date` stores only `YYYY-MM-DD` (no time or timezone); `datetime` stores a full timestamp. Pydantic automatically parses `"2026-12-16"` JSON strings into Python `date` objects. |
| `UniqueConstraint("user_id", "note_date", name=...)` | `models/writing.py` | Composite unique index across two columns so different users can both have a note for `2026-12-16`, while one user cannot create two cards for the same date. |
| `def analyze_daily_note(*, title: str, ...)` | `services/writing_ai.py` | The bare `*` forces **keyword-only arguments**. Callers must write `analyze_daily_note(title=..., content=...)` instead of positional args, preventing bugs where `title` and `content` get swapped. |
| `WritingFeedback.model_validate(dict_data)` | `routes/writing.py` | Converts a plain Python `dict` loaded from PostgreSQL's `JSON` column back into a typed Pydantic object (similar to `plainToInstance` + `validate` in NestJS `class-validator`). |
| `feedback.model_dump()` | `routes/writing.py` | Serializes a Pydantic model into a plain JSON-safe Python `dict` so SQLAlchemy can store it in the `feedback_json` column. |
| `try ... except IntegrityError as exc: db.rollback()` | `routes/writing.py` | Whenever a SQLAlchemy commit fails (like a duplicate key), you **must** call `db.rollback()` to clean the session before returning an HTTP error. `raise ... from exc` preserves the original traceback for debugging. |
| `set(dates)` + `timedelta(days=1)` | `routes/writing.py` | Converting `dates` to a `set` makes `cursor in unique_dates` an `O(1)` lookup while stepping backwards 1 day at a time (`cursor -= timedelta(days=1)`) to compute `streak_days`. |

---

## 5. API Contract & Frontend Integration

All endpoints require `Authorization: Bearer <access_token>`.

| Method & Path | Purpose | Status Codes |
|---|---|---|
| `GET /api/writing/notes?search=...` | List current user's day cards (newest date first) + `total`, `streak_days`, `reviewed_count` | `200`, `401` |
| `POST /api/writing/notes` | Create a card for `note_date` + `title` + `content` (optional `run_ai_review: true`) | `201`, `409` (duplicate date), `422`, `502`/`503` |
| `GET /api/writing/notes/{note_id}` | Fetch one owned day card | `200`, `404` |
| `PATCH /api/writing/notes/{note_id}` | Update date, title, or paragraph (optionally re-run AI review) | `200`, `404`, `409`, `422` |
| `POST /api/writing/notes/{note_id}/analyze` | Run or refresh AI syntax feedback on an existing card | `200`, `404`, `502`/`503` |
| `DELETE /api/writing/notes/{note_id}` | Delete an owned day card | `200`, `404` |

### Frontend Files
- `frontend/src/lib/writing.ts` — TypeScript types, local-safe ISO date parsing (`parseIsoDateLocal` avoids the JS `new Date("YYYY-MM-DD")` UTC off-by-one trap!), client validation, and daily starter prompts.
- `frontend/src/components/WritingGuide.tsx` — Collapsible 3-step guide + clickable starter prompts.
- `frontend/src/components/DailyNoteCard.tsx` — Structured Day Card with calendar tile, inline edit mode, 1-by-1 micro-lesson stepper, Corrected Version & Syntax Rules tab, and 1-click **Save to Word Buffer** tab.
- `frontend/src/app/(practice)/writing/page.tsx` — Main Writing workspace: stats header, guide toggle, New Day Card composer with duplicate-date guard, search bar, Day Card selector grid, and active `DailyNoteCard`.

---

## 6. How to Run, Configure AI & Verify

### 1. Apply the Database Migration
```bash
make db-up
make migrate
```

### 2. Optional: Enable a Real Free-Tier AI Provider
The page works out of the box using the built-in **Syntax Coach**. To upgrade to full LLM feedback, add **one** of these to `backend/.env` and restart the backend:

```env
# Option A: Google Gemini (free key from https://aistudio.google.com)
GEMINI_API_KEY=your-gemini-key
GEMINI_MODEL=gemini-2.5-flash

# Option B: Groq (free key from https://console.groq.com)
GROQ_API_KEY=your-groq-key
GROQ_MODEL=llama-3.3-70b-versatile

# Option C: OpenRouter (free key from https://openrouter.ai)
OPENROUTER_API_KEY=your-openrouter-key
OPENROUTER_MODEL=meta-llama/llama-3.3-70b-instruct:free

# Optional override: auto | gemini | groq | openrouter | local
AI_PROVIDER=auto
```

### 3. Run & Test End-to-End
```bash
make dev
```
1. Open [http://localhost:3000/writing](http://localhost:3000/writing) while logged in.
2. Read or collapse the **Quick Guide**, or click a starter prompt chip.
3. Pick any date, enter a title, and write a sample paragraph with a few mistakes, e.g.:
   > `Yesterday i go to the park with my freind and we was talking alot about a interesting book`
4. Click **Save & Check with AI**.
5. Verify the structured Day Card appears with your paragraph on top and **Lesson 1 of N** underneath. Click **Got it & Next →** to step through each micro-lesson one by one.
6. Switch to **Corrected Version & Rules** to copy the clean paragraph, and **Useful Words** to save a suggested word straight to your **Word Buffer**.
7. Try picking the same date again in **+ New Day Card** to confirm the duplicate-date guard directs you to the existing card.
