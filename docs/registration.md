# User Registration — Task Guide & Tech Explanation

This document explains everything built for the **User Registration** task (frontend + backend), why each piece exists, and how the technologies work together.

---

## 1. What Was Built

A complete registration flow using a clean **black-and-white (monochrome)** design:

- **Fields collected:**
  - First Name
  - Last Name
  - English Level (`A1` to `C2`)
  - Interests (at least 1 topic from `technology`, `business`, `science`, `sports`, `health`, `entertainment`, `world`, `travel` — used later to personalize the News tab)
  - Email
  - Password (minimum 8 characters)
  - Confirm Password (must match Password)
- **Backend endpoint:** `POST /api/auth/register`
- **Frontend page:** `http://localhost:3000/register` (linked from the home page `/`)

### How Data Flows End-to-End

```text
Browser (/register form)
   │  1. User fills form & clicks "Create Account"
   │  2. Frontend checks password length & match
   ▼
frontend/src/lib/api.ts  ──POST /api/auth/register (JSON)──▶  FastAPI (backend)
                                                                 │
                                           3. Pydantic validates all fields (UserRegister)
                                           4. Route checks if email already exists (409 if duplicate)
                                           5. Password is salted & hashed with scrypt
                                           6. SQLAlchemy inserts a new row into PostgreSQL `users` table
                                           7. FastAPI returns safe user data (UserRead, no password)
   ◀─────────────────────── 201 Created (JSON) ──────────────────┘
   │
   ▼
Frontend shows confirmation message with user's name, email, and level
```

---

## 2. Backend Explained (Python + FastAPI + SQLAlchemy + Alembic)

### A. Database Model — `backend/app/models/user.py`
**Tech: SQLAlchemy 2.0 ORM (Object-Relational Mapping)**

An ORM lets you define a PostgreSQL table as a normal Python class (`User`) instead of writing raw SQL queries by hand.

- `__tablename__ = "users"` sets the table name in PostgreSQL.
- `interests: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)` stores the user's selected news topics directly as a JSON list (for example `["technology", "science"]`), keeping the schema simple without needing a separate join table.
- `email` has `unique=True` and `index=True` so PostgreSQL guarantees no two accounts share the same email and lookups stay fast.
- We store `password_hash` (never the raw password).
- `User` is imported in `backend/app/models/__init__.py` so Alembic automatically knows about the table.

### B. Password Hashing — `backend/app/core/security.py`
**Tech: Python Standard Library (`hashlib.scrypt`, `secrets`, `hmac`)**

Never store plain-text passwords in a database — if the database is leaked, attackers would immediately know every user's password.

- **Hashing (`hashlib.scrypt`)**: Converts a password into an irreversible fixed-length string. `scrypt` is deliberately memory-intensive so brute-force attacks are slow.
- **Salting (`secrets.token_hex(16)`)**: Adds a unique random string ("salt") before hashing. Even if two users pick the exact same password, their stored hashes look completely different (`salt$hash`).
- **Verification (`hmac.compare_digest`)**: Compares hashes in constant time to prevent timing attacks (used later when you build the Login page).
- **Why standard library?** Zero extra dependencies to install, fewer version conflicts, and easy to read and learn from.

### C. Request & Response Validation — `backend/app/schemas/user.py`
**Tech: Pydantic v2**

Pydantic checks incoming JSON before your route function even runs, and shapes outgoing JSON safely.

- **`EnglishLevel = Literal["A1", "A2", "B1", "B2", "C1", "C2"]`**: Only allows standard CEFR English levels. Any other value is rejected automatically with `422 Unprocessable Entity`.
- **`InterestTopic = Literal[...]`**: Restricts interests to clean news categories (`technology`, `business`, `science`, `sports`, `health`, `entertainment`, `world`, `travel`) so they can be passed directly to a News API later.
- **`UserRegister` (input schema)**:
  - Trims whitespace from `first_name` and `last_name` (`@field_validator`).
  - Requires at least 1 interest (`min_length=1`) and removes duplicates while keeping order (`@field_validator`).
  - Normalizes `email` to lowercase and checks its format (`@field_validator`).
  - Checks that `password == confirm_password` (`@model_validator(mode="after")`).
- **`UserRead` (output schema)**:
  - Defines exactly which fields FastAPI sends back. Because `password_hash` is not listed here, it can never accidentally leak in API responses.
  - `ConfigDict(from_attributes=True)` lets Pydantic read directly from a SQLAlchemy `User` object.

### D. API Endpoint — `backend/app/api/routes/auth.py`
**Tech: FastAPI Router & Dependency Injection**

- Registered under `/api/auth` in `backend/app/api/routes/__init__.py`, making the full path `POST /api/auth/register`.
- `db: Session = Depends(get_db)` uses FastAPI **Dependency Injection**: FastAPI opens a database session for the request and automatically closes it afterward.
- **HTTP Status Codes used:**
  - `201 Created`: Account created successfully.
  - `409 Conflict`: Email is already registered.
  - `422 Unprocessable Entity`: Invalid input (e.g., short password, invalid email, passwords don't match).

### E. Database Migrations — `backend/alembic/versions/`
**Tech: Alembic**

Defining a Python model in SQLAlchemy does not automatically create or update tables in PostgreSQL. **Alembic** tracks schema changes as versioned Python files ("migrations"):

- `0001_create_items_and_users_tables.py`: `upgrade()` creates the `items` and `users` tables; `downgrade()` drops them.
- `0002_add_user_interests.py`: `upgrade()` adds the `interests` JSON column to `users` (with default `'[]'` so any existing accounts migrate safely); `downgrade()` drops the column.

---

## 3. Frontend Explained (Next.js + React + TypeScript + Tailwind CSS)

### A. Registration Page — `frontend/src/app/register/page.tsx`
**Tech: Next.js App Router + React Client Component**

- **File-based routing**: Placing `page.tsx` inside `src/app/register/` automatically creates the `/register` URL.
- **`"use client"`**: In Next.js App Router, components run on the server by default. Because our form uses interactive React state (`useState`) and browser events (`onChange`, `onSubmit`), we mark the file `"use client"`.
- **Simple state design**: Instead of writing separate `useState` hooks for every field, all inputs (including `interests: string[]`) live in one `form` state object updated by `handleChange` and a small `toggleInterest` helper for the multi-select topic chips. This keeps the code short and avoids duplication.
- **Black-and-white palette**: Styled strictly with Tailwind CSS neutral/monochrome classes (`bg-neutral-100`, `bg-white`, `border-neutral-300`, `text-black`, `bg-black`, `text-white`).

### B. Home Page & Layout — `frontend/src/app/page.tsx`, `frontend/src/app/layout.tsx`, `frontend/src/app/globals.css`
- `page.tsx` provides a clean monochrome welcome screen with a Next.js `<Link href="/register">` button.
- `layout.tsx` sets page metadata, monochrome defaults, and `suppressHydrationWarning` to avoid browser-extension hydration warnings.
- `globals.css` uses clean system fonts so the app stays lightweight and builds even without internet access.

### C. API Helper — `frontend/src/lib/api.ts`
**Tech: Fetch API + TypeScript Generics**

- `apiFetch<T>(path, init)` wraps `fetch()` with the base URL (`NEXT_PUBLIC_API_URL`, defaulting to `http://localhost:8000`) and JSON headers.
- When FastAPI returns an error (`409` or `422`), `getErrorMessage()` reads FastAPI's `detail` field so the user sees a clear message like `"An account with this email already exists."` instead of a generic status code.

---

## 4. Docker Port Fix (`docker-compose.yml`)

In `docker-compose.yml`, port mappings follow the format `HOST_PORT:CONTAINER_PORT`:

```yaml
ports:
  - "${POSTGRES_PORT:-5555}:5432"
```

- PostgreSQL inside the container **always** listens on port `5432` by default.
- Your `.env` sets `POSTGRES_PORT=5555` so your laptop exposes it on `localhost:5555` (avoiding conflict with port `5432`).
- Previously it was `5555:5555`, which forwarded traffic to container port `5555` where Postgres wasn't listening. Changing the right side back to `:5432` fixes the connection.

---

## 5. How to Run & Test Locally

1. **Start PostgreSQL:**
   ```bash
   make db-up
   ```
2. **Apply database migrations (creates `items` and `users` tables):**
   ```bash
   make migrate
   ```
3. **Start both backend and frontend:**
   ```bash
   make dev
   ```
4. **Try it in your browser:**
   - Open [http://localhost:3000/register](http://localhost:3000/register) and register an account.
   - Open [http://localhost:8000/docs](http://localhost:8000/docs) to inspect and test `POST /api/auth/register` directly in FastAPI's interactive Swagger UI.
5. **Or test the API with `curl`:**
   ```bash
   curl -X POST http://localhost:8000/api/auth/register \
     -H "Content-Type: application/json" \
     -d '{
       "first_name": "Alex",
       "last_name": "Martin",
       "english_level": "B1",
       "interests": ["technology", "science"],
       "email": "alex@example.com",
       "password": "password123",
       "confirm_password": "password123"
     }'
   ```
