# Project Documentation Guide (`docs/`)

This file is the **index and guide to all documentation** in the `docs/` folder. It explains what each document covers, how the docs map to the codebase, and the rules for writing deep, useful documentation for every future task (as defined in `.Context.md`).

---

## 1. Documentation Map (Recommended Reading Order)

If you are revisiting this project or preparing to explain it in an interview, read the docs in this order:

| # | Document | Topic | Main Code Covered |
|---|---|---|---|
| 1 | [`python-nestjs-guide.md`](./python-nestjs-guide.md) | **Python & FastAPI Syntax Guide** (compared side-by-side with NestJS / TypeScript) | `backend/app/main.py`, `core/`, `db/`, `models/`, `schemas/`, `routes/` |
| 2 | [`login-jwt.md`](./login-jwt.md) | **Authentication & JWT Flow** (register, login, access/refresh tokens, protected routes) | `backend/app/api/routes/auth.py`, `core/security.py`, `frontend/src/app/login/` |
| 3 | [`reading-news-api.md`](./reading-news-api.md) | **Reading Practice & The Guardian API** (interest mapping, 15-min cache, in-app reader) | `backend/app/services/news.py`, `routes/news.py`, `frontend/src/app/(practice)/reading/` |
| 4 | [`word-buffer.md`](./word-buffer.md) | **Word Buffer & Categories** (fixed/custom categories, 100-word limit, drill-down UI) | `0003_create_word_buffer_tables.py`, `routes/words.py`, `frontend/src/app/(practice)/words/` |
| 5 | [`listening.md`](./listening.md) | **Listening Practice Deep Dive** (`dictionaryapi.dev`, `transcript_segments` GIN FTS, `LAG`/`LEAD` window functions, seeding, bug fixes) | `0004_create_listening_tables.py`, `services/listening.py`, `scripts/seed_listening.py`, `ListeningClipPlayer.tsx` |
| 6 | [`writing-daily-notes.md`](./writing-daily-notes.md) | **Writing Practice — Daily Notes & AI Micro-Lessons** (1 card per day, Gemini/Groq/OpenRouter + local coach fallback, step-by-step micro-teaching UI) | `0005_create_daily_notes_table.py`, `services/writing_ai.py`, `routes/writing.py`, `DailyNoteCard.tsx`, `WritingGuide.tsx` |
| 7 | [`profile-settings.md`](./profile-settings.md) | **Profile & Account Settings** (updating profile info, English level, news interests, password change) | `routes/auth.py`, `schemas/user.py`, `frontend/src/app/(practice)/profile/` |
| 8 | [`dark-mode.md`](./dark-mode.md) | **Dark Mode & Global CSS Variables** (semantic theme tokens, no-flash script, multi-tab sync) | `frontend/src/app/globals.css`, `layout.tsx`, `lib/theme.ts`, `ThemeToggle.tsx` |
| 9 | [`word-games-ideas.md`](./word-games-ideas.md) | **Upcoming Word Games Brainstorming** (Mini Crossword / Words of Wonders unlocked at 50 saved words) | Planning doc (not yet implemented) |

---

## 2. How Docs Map to Database Migrations

Every major backend feature has an Alembic migration in `backend/alembic/versions/` paired with a doc in `docs/`:

| Migration | Tables / Indexes Created | Documented In |
|---|---|---|
| `0001_create_users_table` | `users` | [`login-jwt.md`](./login-jwt.md) |
| `0002_add_user_profile_fields` | Profile fields (`english_level`, `interests`, etc.) | [`profile-settings.md`](./profile-settings.md), [`reading-news-api.md`](./reading-news-api.md) |
| `0003_create_word_buffer_tables` | `word_categories`, `saved_words` | [`word-buffer.md`](./word-buffer.md) |
| `0004_create_listening_tables` | `listening_videos`, `transcript_segments`, `ix_transcript_segments_text_fts` (GIN) | [`listening.md`](./listening.md) |
| `0005_create_daily_notes_table` | `daily_notes`, `uq_daily_notes_user_date` (`user_id`, `note_date`) | [`writing-daily-notes.md`](./writing-daily-notes.md) |

---

## 3. Documentation Standards (From `.Context.md`)

This project is built for **deep learning and resume readiness** (see `.Context.md` Rules #4, #6, #7, #8). Every new doc in `docs/` must follow these standards:

1. **No superficial summaries:** Do not just list filenames and say "this file handles X." Explain **why** a design choice was made, **what breaks** if done naively, and the **critical code paths**.
2. **Real evidence over guesses:** When documenting database queries, indexes, or bug fixes, include concrete proof (such as PostgreSQL `EXPLAIN ANALYZE` plans, query counts before/after, or real external API response quirks).
3. **Beginner-friendly Python & SQL syntax explanations:** Because Python is new in this project, include a short syntax section explaining non-obvious Python/SQLAlchemy idioms used in the feature (comparing to TypeScript/NestJS when helpful).
4. **End-to-end flow diagram:** Show how a single request travels from Next.js -> FastAPI route -> service/external API -> PostgreSQL -> response.
5. **Exact run & test instructions:** Include the exact `make` / CLI commands and URLs needed to verify the feature locally.
6. **Keep docs in sync with code:** Whenever a bug is fixed or behavior changes (like fixing `dictionaryapi.dev` caching or `transcript_segments` FTS queries), update the matching doc in `docs/` in the same task.

---

## 4. Template for Future Feature Docs

When adding a new feature (such as **Speaking Practice**, **Writing Practice**, or **Word Games**), create `docs/<feature-name>.md` using this structure and add it to the table in Section 1 above:

```markdown
# <Feature Name> — Deep Technical Guide

## 1. Architecture & Request Flow
(ASCII diagram from Frontend -> FastAPI -> Service/AI/External API -> PostgreSQL)

## 2. Database Schema & Query Design
(Tables, relationships, indexes, and why queries are written this way)

## 3. Key Engineering Decisions & Edge Cases / Bugs Fixed
(Real gotchas, error handling, caching, security, performance)

## 4. Python & SQL Syntax Reference
(Explain every non-obvious syntax pattern used in the new backend files)

## 5. API Contract & Frontend Integration
(Endpoints, request/response shapes, key React components/hooks)

## 6. How to Run, Seed & Verify
(Exact commands and verification checklist)
```
