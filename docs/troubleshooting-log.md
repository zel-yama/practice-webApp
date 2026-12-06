# Project Troubleshooting Log — Why `practice-webApp` Is Not Working

**Date:** 2026-12-06  
**Scope:** Full-stack health check (`Docker/PostgreSQL`, `FastAPI backend`, `Next.js frontend`, `Makefile`)

---

## Executive Summary

Both the **FastAPI backend** (`uvicorn`) and the **Next.js frontend** (`next dev`) can start cleanly now, **but the project does not work end-to-end** because of **3 blocking issues** (plus 2 minor issues):

1. **Port `5432` conflict with another Docker container (`ft_transcendence_postgres`)** — this project's PostgreSQL container isn't running, and the backend is accidentally connecting to the wrong database server and failing authentication.
2. **No database migrations exist yet** — `backend/alembic/versions/` is empty, so the `items` table does not exist.
3. **Frontend is not connected to the backend** — `frontend/src/app/page.tsx` is still the default Next.js starter page and never calls `frontend/src/lib/api.ts`.

---

## What Currently Works

| Component | Status | Verified Result |
| --- | --- | --- |
| Backend Python `.venv` | Working | Python `3.10.12` with `fastapi`, `uvicorn`, `sqlalchemy`, `alembic`, `psycopg`, `pydantic-settings` installed |
| FastAPI startup | Working | `uvicorn app.main:app --reload` starts on `http://0.0.0.0:8000` with no import errors |
| Next.js dev server | Working | `pnpm dev --port 3000` starts on `http://localhost:3000` (`GET / 200`), ESLint and TypeScript (`tsc --noEmit`) pass |
| Docker daemon | Working | Rootless Docker is running (`Docker 27.3.1`) |

> **Note:** Section 4 of `backend/README.md` is now outdated — it describes an older broken Python 3.13 `.venv`, which has already been fixed on this machine.

---

## Why the Project Is Not Working (Detailed Findings)

### 1. Critical Blocker — Port `5432` Conflict & Database Auth Failure

**What was observed:**
- Checking running containers (`docker ps -a`) shows:
  - `practice-webapp-db` (from `docker-compose.yml`) **does not exist**.
  - Another project's container is already running on host port `5432`:
    ```text
    CONTAINER ID   NAMES                       IMAGE                STATUS                  PORTS
    b19190b47823   ft_transcendence_postgres   postgres:17-alpine   Up (healthy)            127.0.0.1:5432->5432/tcp
    ```
- Testing SQLAlchemy's connection from `backend/`:
  ```text
  psycopg.OperationalError: connection failed: connection to server at "127.0.0.1", port 5432 failed:
  FATAL: password authentication failed for user "postgres"
  ```

**Why this breaks the project:**
- Running `make db-up` or `make up` (`docker compose up -d`) cannot bind port `5432` because `ft_transcendence_postgres` already owns it (`docker-compose.yml:11`).
- Meanwhile, `backend/.env` (`DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/practice_webapp`) sends connections to `localhost:5432`, hitting `ft_transcendence_postgres` instead of `practice-webapp-db`.
- Because credentials don't match:
  - `GET /api/health` returns `{"status": "ok", "database": "disconnected"}` — and `backend/app/api/routes/health.py:15` catches `except Exception:` silently without logging the real error.
  - `GET /api/items/` and `POST /api/items/` crash with HTTP `500`.
  - `make migrate` fails to connect.

**How to fix (choose one):**
- **Option A (Recommended — run both projects side-by-side):** Change this project's Postgres port to `5433`:
  1. Create/update root `.env` with `POSTGRES_PORT=5433`.
  2. Update `backend/.env` to `DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5433/practice_webapp`.
  3. Run `make db-up`.
- **Option B:** Stop the other container (`docker stop ft_transcendence_postgres`) before running `make db-up` on port `5432`.

---

### 2. Blocker — Missing Initial Alembic Migration (`items` Table Does Not Exist)

**What was observed:**
- `backend/alembic/versions/` contains only `.gitkeep`.
- Running `backend/.venv/bin/alembic heads` returns empty output.

**Why this breaks the project:**
- SQLAlchemy models (`backend/app/models/item.py`) do **not** automatically create tables in PostgreSQL; Alembic migrations are required.
- Even after PostgreSQL is running, `make migrate` (`alembic upgrade head`) will apply **zero** migrations until a revision file is generated.
- Any request to `GET /api/items/` or `POST /api/items/` will fail because the `items` table doesn't exist yet.

**How to fix (after PostgreSQL is up):**
```bash
cd backend
.venv/bin/alembic revision --autogenerate -m "create items table"
.venv/bin/alembic upgrade head
```

---

### 3. Functional Gap — Frontend Never Calls the Backend

**What was observed:**
- `frontend/src/app/page.tsx` is still the unmodified `create-next-app` starter template.
- `frontend/src/lib/api.ts` defines `API_URL` and `apiFetch()`, but zero files in `frontend/src/` import or call them.
- Root `.env` also does not exist until `make env` / `make dev` is run.

**Why it looks "broken":**
- Even when both servers are running (`make dev`), opening `http://localhost:3000` only shows the Next.js welcome template and does not display any data from FastAPI (`http://localhost:8000`).

---

### 4. Minor Issues Found

1. **Silent error swallowing in health check (`backend/app/api/routes/health.py:15`):**
   - `except Exception:` hides the actual database error (such as wrong port/password), making debugging harder. Logging the exception (e.g., via Python's `logging` module) will surface DB errors immediately in the Uvicorn terminal.
2. **React hydration warning in browser (`frontend/src/app/layout.tsx:22-26`):**
   - Browser extensions (Night Eye / Grammarly) inject attributes (`nighteye="disabled"`, `data-gr-ext-installed`, etc.) onto `<html>` and `<body>`, triggering a React hydration mismatch overlay in dev mode. Adding `suppressHydrationWarning` to `<html>` and `<body>` prevents this noise.
3. **`Makefile` gaps (`Makefile:35`, `Makefile:58`):**
   - `make up` starts Postgres and dev servers (`db-up dev`) but does not wait for DB readiness or run `migrate`.
   - `install-backend` checks `[ ! -d "backend/.venv" ]` instead of checking `[ ! -x "backend/.venv/bin/pip" ]`, so a half-created `.venv` wouldn't auto-heal.
4. **Services are not currently running:**
   - Ports `3000` (frontend) and `8000` (backend) are not listening until you run `make dev` (or `make up` once the port `5432` conflict is resolved).
