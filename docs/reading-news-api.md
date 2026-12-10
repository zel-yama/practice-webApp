# Reading Page & Free News API (The Guardian) — Task Guide & Tech Explanation

This document explains how the **Reading Practice** page fetches real English news articles matched to the interests a user chooses during registration, using **The Guardian Open Platform** free API.

---

## 1. End-to-End Flow

```text
1. User registers on /register (picks interests like technology, sports, travel)
   │  POST /api/auth/register → saves user & interests in PostgreSQL
   │  POST /api/auth/login    → receives access_token + refresh_token
   ▼
2. Browser navigates straight to /reading
   │  GET /api/news?topic=all&limit=12
   │  Header: Authorization: Bearer <access_token>
   ▼
3. FastAPI (backend/app/api/routes/news.py)
   │  - get_current_user verifies JWT & loads current_user.interests from DB
   │  - Maps interests to Guardian sections (e.g. "technology|sport|travel")
   │  - Checks in-memory 15-minute cache first to save API quota
   │  - On cache miss, calls https://content.guardianapis.com/search
   │    with GUARDIAN_API_KEY from backend/.env
   ◀── 200 OK { topic, interests, english_level, articles, cached } ──┘
   ▼
4. Reading Page displays personalized article cards + full-text in-app reader
```

> **Why call The Guardian from FastAPI instead of Next.js?**
> Calling external APIs from the backend keeps `GUARDIAN_API_KEY` secret in `backend/.env`, prevents browser CORS issues, and lets us cache responses so we do not exhaust the daily free-tier quota.

---

## 2. Interest-to-Guardian Section Mapping

Each user interest chosen on `/register` maps to a Guardian section in `backend/app/services/news.py`:

| App Interest | Guardian Section |
|---|---|
| `technology` | `technology` |
| `business` | `business` |
| `science` | `science` |
| `sports` | `sport` |
| `health` | `lifeandstyle` |
| `entertainment` | `culture` |
| `world` | `world` |
| `travel` | `travel` |

When the user selects **All My Topics**, FastAPI joins all of their sections with `|` (for example, `section=science|sport|technology`) so it fetches a personalized mix in **one single Guardian API call**.

---

## 3. Files Added & Updated

### Backend
- **`backend/app/core/config.py`** & **`backend/.env.example`**:
  - Added `guardian_api_key` (`GUARDIAN_API_KEY`) and `news_cache_ttl_seconds` (`NEWS_CACHE_TTL_SECONDS`, default `900` seconds = 15 minutes).
- **`backend/app/schemas/news.py`**:
  - `NewsArticle`: normalized article fields (`id`, `title`, `summary`, `content`, `topic`, `source`, `url`, `image_url`, `published_at`, `reading_time_minutes`).
  - `NewsFeedResponse`: wrapper returned by `GET /api/news`.
- **`backend/app/services/news.py`**:
  - Uses Python's standard library (`urllib.request`, `urllib.parse`, `json`, `html`, `re`) — zero extra pip packages required.
  - Fetches `type=article` and `show-fields=headline,trailText,bodyText,thumbnail,byline` so we receive full readable English text.
  - Cleans HTML tags/entities from summaries, estimates reading time (~200 words/minute), and caches results in memory for 15 minutes.
- **`backend/app/api/routes/news.py`** & **`backend/app/api/routes/__init__.py`**:
  - Protected `GET /api/news?topic=all&limit=12&refresh=false` endpoint registered under `/api/news`.

### Frontend
- **`frontend/src/app/register/page.tsx`**:
  - After registration succeeds, automatically logs the user in and redirects to `/reading` so they immediately see news matched to the interests they just picked.
- **`frontend/src/app/(practice)/reading/page.tsx`**:
  - Calls `GET /api/news` with the user's JWT token.
  - Lets users switch between **All My Topics** and any individual interest, or click **Refresh** to bypass the cache.
  - Includes loading skeletons, friendly error messages with retry, article cards, and a clean full-text **in-app article reader** (ready for the next step: clicking words to define and save them to the Word Buffer).

---

## 4. How to Test

1. Make sure `GUARDIAN_API_KEY` is set in `backend/.env`.
2. Start the database and servers:
   ```bash
   make db-up
   make dev
   ```
3. Open `http://localhost:3000/register`, pick interests (e.g., **Technology** and **Sports**), and create an account.
4. You will automatically land on `http://localhost:3000/reading` and see live Guardian articles for your selected interests.
5. Click any topic pill to filter, click **Read Article** to read the full English text inside the app, or click **Refresh** to fetch fresh articles.
6. You can also test `GET /api/news` directly in FastAPI Swagger UI at `http://localhost:8000/docs` after authorizing with your JWT.
