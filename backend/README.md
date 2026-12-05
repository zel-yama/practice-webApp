# Backend Guide — FastAPI, Architecture & Execution Diagnosis

## 1. Introduction to FastAPI

**FastAPI** is a modern, high-performance Python web framework for building HTTP APIs. It is built on two core libraries:

- **Starlette** — handles ASGI (Asynchronous Server Gateway Interface) routing, middleware (such as CORS), requests, and responses.
- **Pydantic** — uses standard Python type hints to validate incoming request data, serialize outgoing responses, and parse environment configuration.

### Key Concepts Used in This Backend

| Concept | How It Works | Where It's Used |
| --- | --- | --- |
| **ASGI Server (Uvicorn)** | Runs the FastAPI app (`app.main:app`), listens on HTTP port `8000`, and hot-reloads on code changes (`--reload`). | `uvicorn app.main:app --reload` |
| **Routers (`APIRouter`)** | Modularizes endpoints by feature and mounts them under shared prefixes (e.g., `/api`, `/api/items`). | `app/api/routes/` |
| **Pydantic Schemas** | Automatically validates request JSON and serializes ORM objects to JSON responses. Invalid input returns HTTP `422` automatically. | `app/schemas/item.py` |
| **Dependency Injection (`Depends`)** | Injects shared resources (like a database session) into route handlers and guarantees cleanup after the request finishes. | `Depends(get_db)` in `health.py`, `items.py` |
| **SQLAlchemy 2.0 ORM** | Maps Python classes (`Item`) to PostgreSQL tables (`items`) using typed `Mapped` columns. | `app/db/`, `app/models/item.py` |
| **Alembic Migrations** | Tracks database schema changes as versioned Python scripts instead of creating tables manually. | `alembic/`, `alembic.ini` |
| **Auto-Generated Docs** | Generates OpenAPI interactive documentation automatically at `/docs` (Swagger UI) and `/redoc`. | Built into FastAPI |

---

## 2. Project Structure & How Every File Works

```text
backend/
├── .env                     # Local environment variables (gitignored)
├── .env.example             # Template for environment variables
├── requirements.txt         # Python dependencies
├── alembic.ini              # Alembic configuration
├── alembic/
│   ├── env.py               # Connects Alembic to SQLAlchemy Base.metadata & DATABASE_URL
│   └── versions/            # Migration scripts (currently empty except .gitkeep)
└── app/
    ├── main.py              # FastAPI app entrypoint, CORS middleware, router registration
    ├── core/
    │   └── config.py        # Pydantic Settings loading .env values
    ├── db/
    │   ├── base.py          # SQLAlchemy DeclarativeBase
    │   └── session.py       # DB engine, SessionLocal factory, get_db() dependency
    ├── models/
    │   └── item.py          # SQLAlchemy ORM model for the `items` table
    ├── schemas/
    │   └── item.py          # Pydantic request/response schemas (ItemCreate, ItemRead)
    └── api/routes/
        ├── __init__.py      # Aggregates health & items routers into `api_router`
        ├── health.py        # GET /api/health
        └── items.py         # GET /api/items/ and POST /api/items/
```

### File-by-File Walkthrough

1. **Configuration (`app/core/config.py`)**
   - `Settings` inherits from `pydantic_settings.BaseSettings` and reads `.env` (`APP_NAME`, `DEBUG`, `DATABASE_URL`, `CORS_ORIGINS`).
   - `get_settings()` uses `@lru_cache` so `.env` is parsed once and reused across the app.

2. **Application Entrypoint (`app/main.py`)**
   - Creates `app = FastAPI(title=settings.app_name, debug=settings.debug)`.
   - Registers `CORSMiddleware` so the Next.js frontend (`http://localhost:3000`) is allowed to call the API from the browser.
   - Mounts `api_router` at prefix `/api` and exposes `GET /` returning a welcome JSON message.

3. **Database Layer (`app/db/base.py`, `app/db/session.py`, `app/models/item.py`)**
   - `engine = create_engine(settings.database_url, pool_pre_ping=True)` creates the PostgreSQL connection pool using the `psycopg` v3 driver (`postgresql+psycopg://...`).
   - `SessionLocal` creates per-request database sessions (`autocommit=False`, `autoflush=False`).
   - `get_db()` yields a session inside a `try ... finally: db.close()` block so connections are never leaked.
   - `Item` defines the `items` table with columns `id`, `title`, `description`, and `created_at`.

4. **Schemas & Routes (`app/schemas/item.py`, `app/api/routes/`)**
   - `ItemCreate` validates incoming `POST` bodies (`title: str`, optional `description: str | None`).
   - `ItemRead` formats outgoing responses (`id`, `title`, `description`, `created_at`) using `ConfigDict(from_attributes=True)` so it can read attributes directly from SQLAlchemy `Item` objects.
   - **Available Endpoints:**
     - `GET /` — API welcome message
     - `GET /api/health` — executes `SELECT 1` to report `{"status": "ok", "database": "connected" | "disconnected"}`
     - `GET /api/items/` — returns all items ordered by `id` descending
     - `POST /api/items/` — creates a new item and returns HTTP `201 Created`
     - `GET /docs` — interactive Swagger UI

---

## 3. Request Lifecycle (How FastAPI Processes a Request)

Example: `POST http://localhost:8000/api/items/` with `{"title": "Learn FastAPI"}`

```text
Client (Next.js / curl)
  │
  ▼
Uvicorn (ASGI Server on port 8000)
  │
  ▼
CORSMiddleware (checks Origin header against CORS_ORIGINS)
  │
  ▼
FastAPI Router (matches prefix "/api" + "/items" + POST "/")
  │
  ├─► Pydantic validates JSON body against `ItemCreate`
  │     (returns HTTP 422 automatically if invalid)
  │
  ├─► Dependency Injection runs `get_db()` → opens SQLAlchemy Session
  │
  ▼
Route Handler `create_item(payload, db)`
  │  - Creates `Item(...)` ORM object
  │  - `db.add(item)` → `db.commit()` → `db.refresh(item)`
  │  - Returns `Item` instance
  │
  ├─► FastAPI serializes `Item` using `response_model=ItemRead` → JSON
  │
  ├─► `get_db()` cleanup runs `finally: db.close()`
  │
  ▼
HTTP 201 Response sent back to Client
```

---

## 4. Why the Backend Currently Can't Execute

Inspection of the workspace revealed **three specific issues** blocking backend execution:

### 1. Broken / Incomplete Virtual Environment (`backend/.venv`) — Primary Blocker
- The directory `backend/.venv/` exists, **but it was created incompletely** (likely interrupted before `ensurepip` finished setting it up).
- Inside `backend/.venv/bin/`, only the bare Python symlinks exist (`python`, `python3`, `python3.13`):
  - **Missing:** `pip`, `activate`, `uvicorn`, and `alembic`.
  - **Empty:** `backend/.venv/lib/python3.13/site-packages/` has zero installed packages.
- Because of this:
  - Running `.venv/bin/uvicorn` or `source .venv/bin/activate` fails with `No such file or directory`.
  - Running `.venv/bin/python -c "import app.main"` fails with:
    ```text
    ModuleNotFoundError: No module named 'fastapi'
    ```

### 2. `Makefile` Checks Only If the `.venv` Directory Exists
- In the root `Makefile`, the `install-backend` target currently checks:
  ```makefile
  @if [ ! -d "$(BACKEND_DIR)/.venv" ]; then $(PYTHON) -m venv "$(BACKEND_DIR)/.venv"; fi
  "$(BACKEND_DIR)/.venv/bin/pip" install -r "$(BACKEND_DIR)/requirements.txt"
  ```
- Because the broken `backend/.venv` folder already exists on disk, `[ ! -d "backend/.venv" ]` evaluates to **false**.
- Make skips recreating the virtual environment and immediately tries to execute `backend/.venv/bin/pip`, which does not exist — causing `make` / `make backend` to fail every time.
- **Fix for `Makefile`:** Check for the `pip` executable (`[ ! -x "$(BACKEND_DIR)/.venv/bin/pip" ]`) and recreate the venv cleanly (`rm -rf "$(BACKEND_DIR)/.venv" && $(PYTHON) -m venv "$(BACKEND_DIR)/.venv"`) if `pip` is missing.

### 3. Database & Initial Migration Not Created Yet (Runtime Blocker for `/api/items/`)
- Once the virtual environment is repaired and Uvicorn starts, `GET /` and `GET /api/health` will respond, **but `GET/POST /api/items/` requires:**
  1. PostgreSQL running (`docker compose up -d` / `make db-up`).
  2. An initial Alembic migration generated and applied — currently `backend/alembic/versions/` is empty (only `.gitkeep`), so the `items` table does not exist in PostgreSQL yet.

---

## 5. How to Fix and Run the Backend

1. **Remove the broken virtual environment and recreate it properly:**
   ```bash
   rm -rf backend/.venv
   python3 -m venv backend/.venv
   backend/.venv/bin/pip install -r backend/requirements.txt
   ```

2. **Start PostgreSQL (required for database endpoints):**
   ```bash
   make db-up
   ```

3. **Create and apply the initial database migration (one-time setup):**
   ```bash
   cd backend
   .venv/bin/alembic revision --autogenerate -m "create items table"
   .venv/bin/alembic upgrade head
   cd ..
   ```

4. **Start the backend (or backend + frontend together):**
   ```bash
   make backend   # Backend only -> http://localhost:8000 (docs: http://localhost:8000/docs)
   # or
   make dev       # Backend + Frontend together
   ```
