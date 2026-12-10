# Backend Concepts & Python Syntax Guide

A beginner-friendly study guide explaining **every backend concept** and **every Python syntax feature** used in this project's `backend/` folder, using real examples from your own code.

---

## Part 1 — Backend Concepts Used in This Project

### 1. Project Folder Architecture (Separation of Concerns)

Instead of putting all code into one giant file, the backend is split into layers where each folder has one clear job:

```text
Browser (Next.js on :3000)
   │  HTTP Request (JSON + optional Authorization: Bearer <token>)
   ▼
app/main.py          → Starts FastAPI, enables CORS, mounts all routes under /api
   ▼
app/api/routes/      → Receives HTTP requests, calls dependencies/services, returns responses
   ├── app/schemas/  → Validates incoming JSON & controls what fields are sent back (Pydantic)
   ├── app/core/     → App settings (.env) + password hashing & JWT security
   ├── app/services/ → External integrations & business logic (The Guardian News API + cache)
   └── app/db/ + app/models/ → Connects to PostgreSQL and maps Python classes to SQL tables
```

---

### 2. REST API, HTTP Methods & Status Codes

A **REST API** communicates over HTTP using URLs (endpoints), methods, and status codes:

| Method | Meaning | Example in This App |
|---|---|---|
| `GET` | Read data (never changes DB) | `GET /api/auth/me`, `GET /api/news`, `GET /api/health` |
| `POST` | Create data or perform an action | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh` |

**Where request data lives:**
- **Request Body (JSON):** Sent with `POST` (e.g., email & password on `/api/auth/login`).
- **Query Parameters:** After `?` in the URL (e.g., `/api/news?topic=technology&limit=12`).
- **HTTP Headers:** Metadata about the request (e.g., `Authorization: Bearer <access_token>`).

**Common HTTP status codes we return:**
- `200 OK` — Request succeeded (`login`, `me`, `news`, `refresh`).
- `201 Created` — New database row was created (`register`, `create_item`).
- `400 Bad Request` — Invalid input (e.g., unsupported news topic).
- `401 Unauthorized` — Wrong password, missing token, or expired/invalid JWT.
- `409 Conflict` — Duplicate resource (e.g., email already registered).
- `429 Too Many Requests` — External API rate limit hit.
- `502 Bad Gateway` / `503 Service Unavailable` — External service (The Guardian API) failed or is unreachable.

---

### 3. CORS (`CORSMiddleware`)

In `backend/app/main.py`:
- Frontend runs at `http://localhost:3000` and backend runs at `http://localhost:8000`.
- Browsers treat different ports as different **origins** and block JavaScript `fetch()` calls by default for security.
- `CORSMiddleware` tells the browser: *"Requests from `http://localhost:3000` are allowed."*

---

### 4. Models (`models/`) vs Schemas (`schemas/`)

Beginners often wonder why we have **both** `app/models/user.py` and `app/schemas/user.py`:

| File | Library | Purpose |
|---|---|---|
| `app/models/user.py` | **SQLAlchemy (ORM)** | Defines the real PostgreSQL `users` table (including sensitive columns like `password_hash`). |
| `app/schemas/user.py` | **Pydantic** | Validates incoming JSON from the user (`UserRegister`, `UserLogin`) and filters outgoing JSON (`UserRead` intentionally leaves out `password_hash`!). |

Setting `model_config = ConfigDict(from_attributes=True)` on `UserRead` tells Pydantic it can read attributes directly from a SQLAlchemy `User` object (like `user.email`).

---

### 5. FastAPI Dependency Injection (`Depends`)

Instead of repeating database-opening or token-checking code inside every route, FastAPI lets you plug reusable helper functions into route parameters with `Depends(...)`:

```python
@router.get("/me", response_model=UserRead)
def read_current_user(current_user: User = Depends(get_current_user)) -> User:
    return current_user
```

Before `read_current_user` even runs, FastAPI automatically:
1. Calls `get_db()` to open a PostgreSQL session.
2. Passes that session into `get_current_user(...)` to verify the JWT and load the `User`.
3. If the token is invalid, stops immediately and returns `401 Unauthorized`.
4. After the route finishes, runs the `finally:` block in `get_db()` to close the database session safely.

---

### 6. Password Hashing vs JWT Authentication

- **Password Hashing (`scrypt` + random salt):** One-way transformation stored in PostgreSQL as `salt$hash`. Even if someone reads the database, they cannot reverse it to get the user's password. On login, we re-hash the entered password with the saved salt and compare using `hmac.compare_digest` (constant-time comparison prevents timing attacks).
- **JWT Access & Refresh Tokens (`HS256`):**
  - A JWT is `header.payload.signature` (Base64URL-encoded JSON + HMAC-SHA256 signature).
  - Anyone can decode the payload, **nobody can tamper with it** without `JWT_SECRET_KEY`.
  - **Access token (`type: "access"`):** Short-lived (60 min), sent on protected endpoints.
  - **Refresh token (`type: "refresh"`):** Longer-lived (7 days), used only at `POST /api/auth/refresh` so the frontend timer can silently keep the user logged in.

---

### 7. Configuration & Caching (`config.py` & `services/news.py`)

- **Environment Config (`BaseSettings`):** Reads secrets (`DATABASE_URL`, `JWT_SECRET_KEY`, `GUARDIAN_API_KEY`) from `.env` instead of hardcoding secrets in Git, automatically converting strings into `int`, `bool`, or `list[str]`.
- **Backend API Proxy + TTL Cache:** Calling The Guardian API from FastAPI hides `GUARDIAN_API_KEY` from the browser. Caching responses in memory for 15 minutes (`_NEWS_CACHE`) avoids hitting free-tier daily limits when users switch pages.

---

### 8. Database Migrations (`alembic/`)

When you add a table or column (like `interests` on `users`), **Alembic** tracks those schema changes in versioned files (`backend/alembic/versions/`) so every developer and server can upgrade PostgreSQL safely with `make migrate`.

---

## Part 2 — Python Syntax Explained (With Examples From Your Code)

### 1. Type Hints (`:` and `->`)

Python is dynamically typed, but FastAPI and Pydantic rely heavily on **type hints** to validate data, generate Swagger docs (`/docs`), and catch bugs early:

```python
def create_access_token(
    *,
    user_id: int,           # parameter `user_id` must be an int
    email: str,             # parameter `email` must be a str
    secret_key: str,
    expires_minutes: int = 60,  # default value is 60 if caller omits it
) -> str:                   # return type is a str
```

Common type hints you will see across `backend/`:
- `str`, `int`, `float`, `bool` — basic types.
- `list[str]` — a list of strings (e.g., `["technology", "sports"]`).
- `dict[str, Any]` — a dictionary with string keys and any value type.
- `str | None = None` — either a `str` or `None` (optional field).
- `Literal["A1", "A2", "B1", "B2", "C1", "C2"]` — only these exact string values are allowed.
- `tuple[list[NewsArticle], bool]` — a function returning two values packed together (articles list + cached flag).

---

### 2. Decorators (`@something`)

A **decorator** sits right above a function or class and wraps/registers it with extra behavior:

```python
@router.post("/login", response_model=TokenResponse)
def login_user(payload: UserLogin, db: Session = Depends(get_db)) -> TokenResponse:
    ...
```

Decorators used in this project:
- `@app.get("/")`, `@router.get(...)`, `@router.post(...)` — registers a Python function as an HTTP endpoint.
- `@lru_cache` (`config.py`) — caches the function's return value so `Settings()` is only built once.
- `@classmethod` (`schemas/user.py`) — method belongs to the class (`cls`) rather than one instance (`self`).
- `@field_validator("email")` — tells Pydantic to run this function automatically to validate/clean a single field.
- `@model_validator(mode="after")` — runs after all fields are parsed (used to check `self.password == self.confirm_password`).

---

### 3. Keyword-Only Arguments (`*`)

In `security.py` and `services/news.py`, you see a bare `*` in function parameters:

```python
def create_access_token(*, user_id: int, email: str, secret_key: str) -> str:
```

Everything **after `*`** must be passed by name:
- Valid: `create_access_token(user_id=1, email="a@b.com", secret_key="...")`
- Invalid: `create_access_token(1, "a@b.com", "...")`

**Why?** Prevents accidentally swapping two `str` arguments like `email` and `secret_key`!

---

### 4. Leading Underscore Convention (`_helper_name`)

Functions starting with `_` (like `_create_token`, `_clean_text`, `_build_token_response`) are a Python convention meaning **"internal helper — only meant to be used inside this file"**. Python doesn't strictly block importing them, but it signals to other developers what the public API of the file is.

---

### 5. Generators (`yield`) & `try / finally`

In `backend/app/db/session.py`:

```python
def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

- `yield db` pauses the function and hands `db` to the route handler.
- Once the route finishes (even if an error happens!), Python resumes right after `yield` and **always** executes `finally: db.close()` so database connections never leak.

---

### 6. Context Managers (`with ... as ...`)

In `backend/app/services/news.py`:

```python
with urlopen(request, timeout=12) as response:
    payload = json.loads(response.read().decode("utf-8"))
```

The `with` statement automatically opens and closes the network connection as soon as the indented block finishes (even if an exception occurs).

---

### 7. Exception Handling (`try / except / raise ... from exc`)

In `backend/app/services/news.py` and `routes/news.py`:

```python
try:
    with urlopen(request, timeout=12) as response:
        ...
except HTTPError as exc:
    raise NewsServiceError("Invalid Guardian API key.", status_code=502) from exc
```

- `try` runs code that might fail (like a network call or JWT decoding).
- `except HTTPError as exc` catches that specific error and binds it to `exc`.
- `raise ... from exc` raises our own clean error while preserving the original traceback for debugging.
- `HTTPException(status_code=401, detail="...")` is FastAPI's special exception that turns directly into a JSON HTTP error response.

---

### 8. Classes, Inheritance & `super()`

```python
class NewsServiceError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
```

- `class Child(Parent):` means `Child` inherits all behavior from `Parent` (`User(Base)`, `UserRegister(BaseModel)`, `Settings(BaseSettings)`, `NewsServiceError(Exception)`).
- `__init__` is the constructor that runs when you create a new object.
- `self` refers to the current object instance.
- `super().__init__(message)` calls the parent class's constructor first.

---

### 9. Dictionary Comprehension & Deduplication

- **Dictionary comprehension** (`services/news.py`):
  ```python
  GUARDIAN_SECTION_TO_INTEREST = {
      section: interest for interest, section in INTEREST_TO_GUARDIAN_SECTION.items()
  }
  ```
  Swaps every `key: value` pair into `value: key` in one readable line.

- **Order-preserving deduplication** (`schemas/user.py`):
  ```python
  unique_interests = list(dict.fromkeys(value))
  ```
  Python dictionaries keep insertion order and cannot have duplicate keys, so `dict.fromkeys(...)` removes duplicates without shuffling the user's list!

---

### 10. Everyday Python Idioms You'll Spot Everywhere

- **f-strings:** `f"Bearer {token}"` embeds variables directly inside strings.
- **Identity check for `None`:** Always write `if user is None:` (not `== None`).
- **Short-circuit `or` fallback:** `fields.get("headline") or item.get("webTitle") or ""` picks the first non-empty truthy value.
- **Unpacking multiple return values:** `articles, cached = fetch_guardian_news(...)` unpacks a 2-item tuple directly into two variables.
- **Safe dictionary lookup:** `item.get("fields")` returns `None` instead of crashing with `KeyError` if `"fields"` is missing.

---

### 11. Python Standard Library Modules Used (Zero Extra Installs!)

| Module | Where Used | What It Does |
|---|---|---|
| `hashlib`, `hmac`, `secrets` | `core/security.py` | Password hashing (`scrypt`), JWT signing (`SHA-256`), random salts, constant-time compare |
| `base64`, `json` | `core/security.py`, `services/news.py` | Base64URL encoding/decoding and JSON parsing |
| `datetime`, `timedelta`, `timezone` | `core/security.py`, `models/` | UTC timestamps and token expiration math |
| `functools.lru_cache` | `core/config.py` | Caches `get_settings()` in memory |
| `re`, `html` | `schemas/user.py`, `services/news.py` | Email regex check, stripping HTML tags, decoding HTML entities |
| `urllib.request`, `urllib.parse`, `urllib.error` | `services/news.py` | Calling The Guardian HTTP API using built-in Python |
| `time`, `math` | `services/news.py` | Cache expiration timestamps and reading-time rounding (`math.ceil`) |
