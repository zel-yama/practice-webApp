# Listening Practice — Deep Technical Guide (`dictionaryapi.dev`, `transcript_segments` & YouTube Clips)

This document is a **deep technical reference** for the **Listening Practice** feature across PostgreSQL, FastAPI (Python), and Next.js (React/TypeScript). Instead of a surface-level overview, it explains the **critical engineering decisions, real bugs found and fixed, SQL query plans, and Python syntax patterns** used in the codebase.

---

## 1. Hybrid Architecture & Request Lifecycle

When a user searches a word on `/listening` (or taps a saved word from their **Word Buffer**), the app combines **3 layers** at **$0 cost and 0 AI tokens**:

```text
Browser (/listening)
   │  GET /api/listening/search?word=comfortable&accent=uk&limit=10
   │  Header: Authorization: Bearer <JWT>
   ▼
FastAPI Route: backend/app/api/routes/listening.py
   │  1. Validates query params (word: 1..60 chars, accent: all|us|uk|au, limit: 1..25)
   │  2. Verifies JWT via Depends(get_current_user)
   │  3. Normalizes whitespace & curly apostrophes (normalize_search_query)
   │
   ├──▶ Layer 1: fetch_pronunciation(word, preferred_accent=accent)
   │      └─ Calls https://api.dictionaryapi.dev/api/v2/entries/en/<word>
   │      └─ Bounded in-memory cache (max 500 entries, 1h TTL for hits, 10m for 404, 0s for 5xx/network errors)
   │      └─ Picks audio_url dynamically to match requested accent (us / uk / au)
   │
   ├──▶ Layer 2: search_listening_clips(db, query, accent, limit)
   │      └─ Queries PostgreSQL table `transcript_segments` + `listening_videos`
   │      └─ Stage 1 (multi-word): GIN-indexed phraseto_tsquery('english', query)
   │      └─ Stage 2 (single-word or no phrase match): GIN-indexed plainto_tsquery('english', query)
   │      └─ Stage 3 (stop words / symbols only): whole-word regex (~*) or escaped ILIKE
   │      └─ Loads previous/next caption context for ALL clips in ONE SQL query using LAG()/LEAD()
   │      └─ Subtracts 1.5s lead-in so YouTube starts slightly before the spoken word
   │
   └──▶ Layer 3 (Frontend fallback): YouGlishWidget
          └─ Only loaded on demand when local clips == 0 OR user clicks "More Clips on YouGlish"
```

---

## 2. Deep Dive: `dictionaryapi.dev` Integration & Bugs Fixed

File: `backend/app/services/listening.py`

### How `dictionaryapi.dev` Responds
`GET https://api.dictionaryapi.dev/api/v2/entries/en/<word>` returns a JSON **array** of dictionary entries scraped from Wiktionary. Each entry can contain:
- `phonetic` (top-level string, sometimes missing or malformed)
- `phonetics[]` (list of `{ "text": "...", "audio": "https://...mp3" }`)
- `meanings[]` (list of `{ "partOfSpeech": "...", "definitions": [{ "definition": "..." }] }`)

### Real Errors Found & Fixed in `dictionaryapi.dev` Handling

| # | Bug Found in Real Testing | Root Cause | Fix Implemented |
|---|---|---|---|
| **1** | Searching `"environment"` displayed broken IPA **`/-mɪnt/`** | Wiktionary sometimes exposes only a suffix rhyme fragment in `phonetic` / `phonetics[].text` | Added `_is_valid_phonetic()` to reject fragment strings starting with `/-` or `[-` (or ending with `-/` or `-]`) |
| **2** | Selecting **UK** or **AU** accent still played **US** audio on "Listen (1.0x)" | `routes/listening.py` did not pass `accent` to `fetch_pronunciation()`, and `_parse_dictionary_payload()` hardcoded `accent == "us"` | Added `preferred_accent` parameter and `_select_preferred_audio()`. The cache stays **word-keyed** (1 API call per word), and `cached_info.model_copy(update={"audio_url": ...})` swaps the audio URL per accent with zero extra HTTP calls |
| **3** | Audio URLs like `word-us-1.mp3` or `word-uk-2.mp3` were labeled `"other"` | `_detect_audio_accent()` only checked `"-us."`, `"_us."`, `"/us/"` | Replaced with compiled regex `r"[-_/](us|uk|au)(?:[-_.]|$)"` |
| **4** | A single timeout or `5xx` outage broke that word for **1 full hour** | `except (HTTPError, URLError, TimeoutError, ...)` fell through and cached the `"fallback"` result for `3600s` | Split `except HTTPError` from `except (URLError, TimeoutError, ...)`: genuine **`404`** responses cache for `600s` (10 min), while **`5xx` / `429` / network timeouts** are **never cached** so the next request recovers immediately |
| **5** | Copying words with curly apostrophes (`don’t`) or punctuation (`comfortable,`) returned `404` | YouTube captions and news articles use Unicode `’` (`\u2019`) and punctuation | `normalize_search_query()` converts curly quotes to straight `'`, and `_clean_dictionary_lookup_word()` strips outer punctuation (`.,!?;:"'()[]{}`) |
| **6** | `_PRONUNCIATION_CACHE` could grow forever in long-running servers | No max size limit on the global dictionary | Added `_store_cached_pronunciation()` with `MAX_PRONUNCIATION_CACHE_SIZE = 500`, pruning expired entries first and then the oldest entry (FIFO via Python's insertion-ordered `dict`) |

> **Known upstream quirk of `dictionaryapi.dev`:** Because it mirrors Wiktionary entry order, some words list a less common meaning first (e.g., `"comfortable"` lists the archaic noun *"bed coverlet"* before the adjective). The UI also allows browser `speechSynthesis` fallback whenever `dictionaryapi.dev` has no MP3 audio (for example, `"procrastinator"` or `"incredible"`).

---

## 3. Deep Dive: `transcript_segments` & PostgreSQL Full-Text Search

Files:
- Schema & migration: `backend/app/models/listening.py`, `backend/alembic/versions/0004_create_listening_tables.py`
- Search engine: `backend/app/services/listening.py`

### Table Structure & Relationships

```text
listening_videos (1) ────────< (N) transcript_segments
  id (PK, index)                    id (PK, index)
  youtube_id (unique, index)        video_id (FK -> listening_videos.id, ON DELETE CASCADE, index)
  title (VARCHAR 200)               start_seconds (FLOAT)
  channel_name (VARCHAR 100)        duration_seconds (FLOAT)
  accent (VARCHAR 10, index)        text (TEXT) + GIN FTS index
  created_at (TIMESTAMPTZ)
```

### The GIN Full-Text Search Index
Created in `backend/alembic/versions/0004_create_listening_tables.py`:

```sql
CREATE INDEX ix_transcript_segments_text_fts
ON transcript_segments
USING gin (to_tsvector('english', text));
```

How PostgreSQL FTS works under the hood:
1. **`to_tsvector('english', text)`** tokenizes a sentence, strips common English stop words (`the`, `is`, `and`), and reduces words to normalized roots (**lexemes**) — so `"comfortable"` becomes `'comfort'`, and `"speaking"` / `"speaks"` / `"speak"` all map to `'speak'`.
2. **`GIN` (Generalized Inverted Index)** stores a reverse map from each lexeme to the exact table rows containing it (just like the index at the back of a textbook).
3. **`@@`** checks whether a `tsvector` matches a `tsquery`.
4. **Critical rule:** PostgreSQL can ONLY use an expression index like `ix_transcript_segments_text_fts` if the `WHERE` clause uses the **exact same expression** (`to_tsvector('english', text)`) without an un-indexable `OR` branch!

### Real Bugs Found & Fixed in `transcript_segments` Queries

#### Bug 1: `OR text ILIKE '%...%'` Completely Bypassed the GIN Index (26x–400x Slower!)
Previously, `search_listening_clips()` ran:
```sql
WHERE to_tsvector('english', text) @@ plainto_tsquery('english', 'comfortable')
   OR text ILIKE '%comfortable%'
```
Because PostgreSQL cannot use the GIN FTS index to evaluate `ILIKE '%comfortable%'`, combining them with `OR` forced PostgreSQL to abandon the index and do a **full table scan (`Seq Scan`)** over all 6,000+ rows!

**Real `EXPLAIN ANALYZE` benchmark on this database:**

```text
BEFORE (FTS OR ILIKE):
  Seq Scan on transcript_segments ts  (actual time=3.262..35.436 rows=11)
    Rows Removed by Filter: 6312
  Execution Time: 35.527 ms

AFTER (GIN-indexed FTS first):
  Bitmap Heap Scan on transcript_segments ts  (actual time=0.018..0.021 rows=9)
    -> Bitmap Index Scan on ix_transcript_segments_text_fts (actual time=0.016..0.016 rows=9)
  Execution Time: 0.088 ms
```

And `ILIKE '%art%'` caused massive **false positives**: searching `"art"` returned **215 clips** because it matched `"start"`, `"part"`, `"heart"`, `"smart"`, and `"partner"`. After the fix, `"art"` returns **7 real clips** containing the actual word `"art"`.

#### Bug 2: Unescaped `LIKE` Wildcards (`%` and `_`)
Previously, `like_pattern = f"%{cleaned}%"` passed user input straight into `ILIKE`. Searching `"%"` matched **every row in the database**, and `"100%"` treated `%` as a wildcard.
- **Fix:** `_escape_like_pattern()` escapes `\`, `%`, and `_`, and passes `escape="\\"` to SQLAlchemy's `.ilike(...)`.
- For pure stop words (like `"the"`, where `plainto_tsquery` returns empty because PostgreSQL strips stop words), `_query_segments_fallback()` uses PostgreSQL's word-boundary regex `\m...\M` (`~*`) so it still only matches whole words.

#### Bug 3: Multi-Word Phrase Search Order
Previously, searching `"talk to"` used `plainto_tsquery`, which matches `"talk"` and `"to"` anywhere in the line in any order.
- **Fix:** `search_listening_clips()` now runs a **3-stage pipeline**:
  1. **Stage 1 (Multi-word only):** `phraseto_tsquery('english', cleaned)` — matches adjacent words in order (`talk <-> to`), using the GIN index.
  2. **Stage 2 (Standard FTS):** `plainto_tsquery('english', cleaned)` — matches word stems using the GIN index.
  3. **Stage 3 (Fallback, only if 0 FTS hits):** whole-word regex (`\m...\M`) for stop words or escaped `ILIKE` for symbols.

#### Bug 4: `ts_rank` Relevance Score Was Thrown Away in Python
Previously, SQL ordered rows by `ts_rank(ts_vector, ts_query).desc()`, and then Python immediately re-sorted by `(is_exact_match, row.id)`, destroying the `ts_rank` order.
- **Fix:** Sorting `enumerate(candidate_rows)` by `(0 if exact else 1, original_index)` promotes exact whole-word matches above stemmed matches **while preserving PostgreSQL's `ts_rank` order** within each group.

#### Bug 5: N+1 Query Problem in Neighbor Context (50 Queries -> 1 Query!)
To show the caption line right before and right after each clip, the old `_get_neighbor_context()` ran **2 separate `SELECT` queries inside a `for` loop** for every returned clip:
- 10 clips = **20 extra SQL queries**
- 25 clips = **50 extra SQL queries**

**Fix (`_get_neighbor_contexts_batch`):** One single SQL query using PostgreSQL **Window Functions** (`LAG` and `LEAD`):

```sql
SELECT sub.id, sub.context_before, sub.context_after
FROM (
    SELECT
        id,
        LAG(text)  OVER (PARTITION BY video_id ORDER BY start_seconds ASC, id ASC) AS context_before,
        LEAD(text) OVER (PARTITION BY video_id ORDER BY start_seconds ASC, id ASC) AS context_after
    FROM transcript_segments
    WHERE video_id IN (:video_ids)
) AS sub
WHERE sub.id IN (:segment_ids);
```

Why this works so well:
- `PARTITION BY video_id` keeps each video's captions separate (so the last line of Video A never leaks into the first line of Video B).
- `ORDER BY start_seconds ASC, id ASC` guarantees a deterministic order even if two captions share the exact same timestamp.
- `WHERE video_id IN (...)` restricts the window to only the videos present in the current search result.
- Total SQL queries per search dropped from **~23–54 queries** down to **5 queries total** regardless of `limit`.

---

## 4. Deep Dive: Seeding Pipeline (`backend/scripts/seed_listening.py`)

### Why `make seed-listening` Failed Initially & What Was Fixed
1. **Missing dependency & silent exit `0`:** `youtube-transcript-api` was listed in `backend/requirements.txt` but not yet installed in `backend/.venv`. Previously, the script caught `ImportError` inside the per-video `for` loop, printed 20 `[WARN]` lines, and exited with status `0`.
   - **Fix:** `_load_transcript_api_class()` now checks the import **once at startup** and exits with `sys.exit(1)` and a clear `[ERROR]` message if missing.
2. **Stage-direction noise in `transcript_segments`:** YouTube TED transcripts include standalone non-speech lines like `(Laughter)`, `(Applause)`, and `[Music]` (260 rows across the 19 starter videos). These polluted `context_before`/`context_after` captions.
   - **Fix:** `_clean_caption_text()` now runs `html.unescape()` (decoding `&amp;`, `&#39;`, etc.), strips non-breaking spaces (`\xa0`), and skips pure stage-direction lines matching `^\s*(?:\([^)]+\)|\[[^\]]+\])\s*$`.
3. **Dead YouTube video ID:** `W8B0KWCA4y4` (*"Why you should talk to strangers"*) became unavailable on YouTube and caused a warning on every seed run. Removed from `CURATED_VIDEOS` (leaving **19 verified talks / 6,063 clean caption segments**).
4. **Concurrent seed safety:** Wrapped `db.add(video)` / `db.commit()` in `except IntegrityError` so running two seed processes simultaneously safely rolls back and skips already-inserted videos instead of printing SQL tracebacks.

### Transaction Atomicity (`db.flush()` vs `db.commit()`)
```python
db.add(video)
db.flush()       # Sends INSERT to PostgreSQL inside the open transaction -> generates video.id
# ... build TranscriptSegment(video_id=video.id, ...) list ...
db.add_all(segments)
db.commit()      # Saves video + all 300+ segments atomically (all-or-nothing)
```
If caption processing fails or yields 0 segments, `db.rollback()` undoes the `ListeningVideo` insert too, so the database never ends up with an empty video that has 0 captions.

---

## 5. Deep Dive: Frontend Architecture & Bug Fixed

Files:
- `frontend/src/app/(practice)/listening/page.tsx` — Main page, Word Buffer chips, dictionary audio player, accent filter
- `frontend/src/components/ListeningClipPlayer.tsx` — YouTube IFrame Player wrapper
- `frontend/src/components/YouGlishWidget.tsx` — On-demand YouGlish fallback
- `frontend/src/lib/listening.ts` — TypeScript types and timestamp/accent formatters

### React `useEffect` Bug Fixed in `ListeningClipPlayer.tsx`
Previously, switching playback speed from `1.0x` to `0.75x (Slow)` reloaded the entire YouTube clip from `start_seconds`!
- **Why:** `playbackRate` was included in the dependency array of the clip-loading effect:
  ```ts
  useEffect(() => {
    playerRef.current.loadVideoById({ videoId: activeClip.youtube_id, startSeconds: activeClip.start_seconds });
    playerRef.current.setPlaybackRate(playbackRate);
  }, [activeClip, playbackRate]); // <-- toggling speed re-ran loadVideoById!
  ```
- **Fix:** Store `playbackRate` in `playbackRateRef`, keep `handleToggleSpeed()` calling `setPlaybackRate(nextRate)` directly on the live player, and depend only on `[activeClip]` for `loadVideoById`. Now toggling `0.75x` slows down the current sentence smoothly without restarting it.

---

## 6. Python & SQLAlchemy Syntax Reference (Critical Patterns in This Code)

Following the project's learning rules (`.Context.md`), here are the key Python and SQLAlchemy patterns used in the Listening backend:

1. **`Literal["all", "us", "uk", "au"]`** (`schemas/listening.py`):
   - Like a TypeScript union type (`"all" | "us" | "uk" | "au"`). FastAPI automatically rejects invalid values (like `?accent=fr`) with HTTP `422`.
2. **`cached_info.model_copy(update={"audio_url": ...})`** (`services/listening.py`):
   - Pydantic v2 method that returns a shallow copy of an object with specific fields replaced — similar to `{ ...cachedInfo, audio_url: nextUrl }` in TypeScript. This avoids mutating the shared object inside `_PRONUNCIATION_CACHE`.
3. **Generator expression inside `next(..., None)`** (`services/listening.py`):
   ```python
   accent_match = next((a.audio_url for a in audios if a.accent == preferred_accent), None)
   ```
   - Like `audios.find(a => a.accent === preferredAccent)?.audio_url ?? null` in TypeScript. Stops at the very first match without building an intermediate list.
4. **Compiled regex (`re.compile`) & raw f-strings (`rf"\b{re.escape(query)}\b"`)**:
   - `r"..."` tells Python not to interpret `\b` as a backspace character.
   - `re.escape(query)` escapes special regex characters (like `.`, `+`, `?`, `(`) if the user types them.
5. **`enumerate()` + tuple sort key** (`services/listening.py`):
   ```python
   sorted(enumerate(candidate_rows), key=lambda pair: (0 if exact else 1, pair[0]))
   ```
   - Python compares tuples left-to-right: first `0` vs `1` (exact match wins), then `pair[0]` (original index from PostgreSQL's `ts_rank` breaks ties).
6. **SQLAlchemy `selectinload(TranscriptSegment.video)`**:
   - Loads the parent `ListeningVideo` rows in one `WHERE id IN (...)` query instead of running a separate `SELECT` for `row.video` on every segment.
7. **SQLAlchemy Window Functions + `.subquery()`**:
   ```python
   func.lag(TranscriptSegment.text).over(
       partition_by=TranscriptSegment.video_id,
       order_by=(TranscriptSegment.start_seconds.asc(), TranscriptSegment.id.asc()),
   ).label("context_before")
   ```
   - `.subquery()` wraps the `SELECT` in parentheses so an outer `SELECT` can filter on `ordered_window.c.id` (SQL does not allow filtering directly on window function results in the same `WHERE` clause).

---

## 7. API Contract & Setup Commands

### `GET /api/listening/search`
Requires `Authorization: Bearer <access_token>`.

| Param | Type | Default | Notes |
|---|---|---|---|
| `word` | `string` (1–60 chars) | required | Word or short phrase (curly quotes & outer punctuation normalized) |
| `accent` | `all \| us \| uk \| au` | `all` | Filters video clips AND selects matching dictionary audio accent |
| `limit` | `int` (1–25) | `10` | Max video clips returned (prefers max 2 clips per speaker first) |

### Setup & Seeding
```bash
# 1. Install backend dependencies (including youtube-transcript-api)
make install

# 2. Ensure PostgreSQL is running and migration 0004 is applied
make db-up
make migrate

# 3. Seed the 19 curated English TED talks into PostgreSQL
make seed-listening
```

### Indexing Any Extra YouTube Video
```bash
cd backend
.venv/bin/python scripts/seed_listening.py \
  --video <YOUTUBE_ID> \
  --title "Video Title" \
  --channel "Speaker Name" \
  --accent uk
```
