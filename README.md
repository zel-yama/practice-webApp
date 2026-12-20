# Practice WebApp

A language practice web application designed to help learners **practice** a new language comfortably every day — without the boring drills, repetitive flashcards, or rigid lesson trees of traditional learning apps.

---

## The Project Idea

Most language apps focus on teaching rules and memorizing isolated flashcards. **Practice WebApp** takes a different approach: it focuses **100% on active, real-world practice** across all four core skills — **Reading, Writing, Speaking, and Listening** — in a relaxed and enjoyable way.

At the heart of the platform is the **Word Buffer** (your personal saved words). Instead of treating each skill as a separate silo, every module connects to your Word Buffer so the words you discover while reading or writing are naturally reinforced when you speak, listen, and play:

```text
Reading (Personalized News) ──▶ tap hard word ──▶ WORD BUFFER ──▶ Word Game
                                                   (Saved Words)
Speaking (AI Partner) ◀── reuses saved words ─────────┼───────▶ Writing (Daily Notes + AI)
Listening (YouGlish)  ◀── hear real pronunciation ────┘
```

---

## Core Modules & Features

### 1. Reading — Personalized News
- Choose topics you genuinely care about (technology, sports, health, etc.) during signup or in your profile.
- Read real news articles matched to your interests instead of textbook paragraphs.
- Tap any unfamiliar word to see its definition, pronunciation, and example usage, then save it to your **Word Buffer** with one click.

### 2. Word Buffer — Saved Words Hub
- Stores every word you save from articles or AI feedback along with its meaning, translation, example sentence, and mastery progress.
- Feeds directly into your speaking conversations, listening lookups, and word games so new vocabulary actually sticks.

### 3. Writing — Daily Notes with AI Micro-Lessons
- Includes a built-in collapsible **Quick Guide** and starter prompts to help build a daily writing habit.
- Create one structured **Day Card** for any calendar date with a custom title and daily note paragraph.
- Under your paragraph, AI provides progressive **step-by-step micro-lessons** (one small lesson at a time so learning never feels boring):
  - Syntax rule formula, before/after comparison, and a short explanation of *why* it was wrong
  - Corrected text and a smoother, more natural phrasing
  - Useful new words/phrases you can save straight to your **Word Buffer** in one click
- Works out of the box with a built-in local Syntax Coach and upgrades seamlessly when you add a free **Gemini**, **Groq**, or **OpenRouter** API key to `backend/.env`.

### 4. Speaking — Talk with an AI Partner
- Practice speaking freely in a calm, judgment-free space whenever you have a few minutes.
- Uses browser speech recognition and speech synthesis (or free-tier AI speech APIs) so you speak out loud and hear the AI reply.
- The AI keeps conversations short and natural, gently corrects mistakes, and weaves your saved words into the dialogue.

### 5. Listening — Real-World Pronunciation
- Pick any word from your Word Buffer and hear how real speakers pronounce it in real-world video clips using the **YouGlish** widget (with accent options like US, UK, and AU).

### 6. Word Game — Saved-Words Puzzle
- A relaxing letter-wheel / crossword-style word game built directly from your own **Word Buffer**.
- Helps reinforce spelling and recall through play, streaks, and mastery milestones.

---

## Tech Stack

- **Frontend:** Next.js (App Router, TypeScript, Tailwind CSS) managed with **pnpm**
- **Backend:** FastAPI (Python), **SQLAlchemy 2.0** ORM, **Alembic** migrations, JWT authentication
- **Database:** PostgreSQL 16 (via Docker Compose)
- **Planned Integrations (Free Tiers):**
  - **AI:** Google Gemini API / Groq / OpenRouter (conversation & writing feedback)
  - **Speech:** Browser Web Speech API (`SpeechRecognition` & `SpeechSynthesis`)
  - **Pronunciation:** YouGlish JavaScript widget
  - **News & Dictionary:** GNews / The Guardian Open Platform, Free Dictionary API, Datamuse

---

## Roadmap & Current Status

- [x] Full-stack setup (Next.js + FastAPI + PostgreSQL + Docker Compose)
- [x] Landing page explaining the practice-first concept
- [x] User registration (with personal interests) & JWT login
- [x] Practice workspace shell with dedicated skill tabs (Reading, Writing, Speaking, Listening)
- [x] Reading module (interest-based news) & Word Buffer (categories + saved words)
- [x] Writing module (daily note cards by date, user guide, step-by-step AI micro-lessons & Word Buffer save)
- [ ] Speaking module (AI conversation partner with voice)
- [x] Listening module (dictionary pronunciation, local transcript clips & YouGlish fallback)
- [ ] Saved-words puzzle game & progress/streak dashboard

For the full architectural plan and free API options, see [`plan.md`](plan.md).

---

## Project Structure

```text
.
├── docker-compose.yml            # PostgreSQL 16 service
├── Makefile                      # Shortcuts for install, db, migrations, and dev servers
├── plan.md                       # Detailed platform plan, APIs, and roadmap
├── docs/                         # Task notes and architecture documentation
├── frontend/                     # Next.js frontend (pnpm)
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── app/
│       │   ├── page.tsx          # Landing page
│       │   ├── register/         # Registration page
│       │   ├── login/            # Login page
│       │   └── (practice)/       # Practice shell & skill tabs (welcome, reading, writing, speaking, listening)
│       ├── components/           # Shared UI components
│       └── lib/                  # API & auth helpers
└── backend/                      # FastAPI + SQLAlchemy + Alembic backend
    ├── .env.example
    ├── requirements.txt
    ├── alembic.ini
    ├── alembic/                  # Database migrations
    └── app/
        ├── main.py               # FastAPI entrypoint & CORS
        ├── core/                 # Config & JWT/password security
        ├── db/                   # SQLAlchemy Base & session management
        ├── models/               # ORM models (User, Item, ...)
        ├── schemas/              # Pydantic request/response schemas
        └── api/routes/           # API endpoints (/api/health, /api/auth, /api/items)
```

---

## Quick Start

### Using `Makefile` (Recommended)

```bash
# 1. Copy environment templates
cp -n .env.example .env
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env.local

# 2. Install backend & frontend dependencies
make install

# 3. Start PostgreSQL and run database migrations
make db-up
make migrate

# 4. Run backend and frontend together
make dev
```

### Manual Setup

1. **Start PostgreSQL**
   ```bash
   docker compose up -d
   ```

2. **Run the FastAPI Backend**
   ```bash
   cd backend
   source .venv/bin/activate
   cp -n .env.example .env
   alembic upgrade head
   uvicorn app.main:app --reload
   ```
   API runs at [http://localhost:8000](http://localhost:8000) (interactive docs at [http://localhost:8000/docs](http://localhost:8000/docs)).

3. **Run the Next.js Frontend**
   ```bash
   cd frontend
   cp -n .env.example .env.local
   pnpm install
   pnpm dev
   ```
   App runs at [http://localhost:3000](http://localhost:3000).

---

## Useful Commands

| Task | Makefile | Direct Command |
| --- | --- | --- |
| Install dependencies | `make install` | Create `backend/.venv`, install `requirements.txt` & `pnpm install` |
| Start database | `make db-up` | `docker compose up -d` |
| Stop database | `make db-down` | `docker compose down` |
| Apply DB migrations | `make migrate` | `cd backend && .venv/bin/alembic upgrade head` |
| Generate DB migration | — | `cd backend && .venv/bin/alembic revision --autogenerate -m "message"` |
| Run backend dev server | `make backend` | `cd backend && .venv/bin/uvicorn app.main:app --reload` |
| Run frontend dev server | `make frontend` | `cd frontend && pnpm dev` |
| Run both dev servers | `make dev` | Runs backend and frontend in parallel |
| Build frontend | — | `cd frontend && pnpm build` |

---

## Documentation

- [`docs/README.md`](docs/README.md) — Documentation index & reading order
- [`plan.md`](plan.md) — Full feature plan, AI prompt ideas, database design, and free API options
- [`docs/python-nestjs-guide.md`](docs/python-nestjs-guide.md) — Python & FastAPI syntax reference
- [`docs/login-jwt.md`](docs/login-jwt.md) — JWT authentication setup
- [`docs/reading-news-api.md`](docs/reading-news-api.md) — Reading module & The Guardian API
- [`docs/word-buffer.md`](docs/word-buffer.md) — Word Buffer & categories
- [`docs/listening.md`](docs/listening.md) — Listening pronunciation & transcript search
- [`docs/writing-daily-notes.md`](docs/writing-daily-notes.md) — Writing daily note cards & AI micro-lessons
- [`docs/profile-settings.md`](docs/profile-settings.md) — Profile & account settings
- [`docs/dark-mode.md`](docs/dark-mode.md) — Dark mode & semantic CSS variables
