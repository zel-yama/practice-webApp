# practice-webApp

Full-stack web application initialized with:

- **Frontend:** Next.js (App Router, TypeScript, Tailwind CSS) managed with **pnpm**
- **Backend:** FastAPI (Python) with **SQLAlchemy 2.0** ORM and **Alembic** migrations
- **Database:** PostgreSQL 16 (via Docker Compose)

## Project Structure

```text
.
├── docker-compose.yml       # PostgreSQL 16 service
├── .env.example             # Root Postgres environment variables
├── frontend/                # Next.js frontend (pnpm)
│   ├── .env.example
│   ├── package.json
│   └── src/
└── backend/                 # FastAPI + SQLAlchemy + Alembic backend
    ├── .env.example
    ├── requirements.txt
    ├── alembic.ini
    ├── alembic/             # Database migrations
    └── app/
        ├── main.py          # FastAPI entrypoint & CORS
        ├── core/config.py   # Environment settings
        ├── db/              # SQLAlchemy Base & session management
        ├── models/          # SQLAlchemy ORM models
        ├── schemas/         # Pydantic request/response schemas
        └── api/routes/      # API endpoints (/api/health, /api/items)
```

## Quick Start

### 1. Start PostgreSQL

```bash
docker compose up -d
```

### 2. Run the FastAPI Backend

```bash
cd backend
source .venv/bin/activate
cp -n .env.example .env

# Create & apply initial migration once Postgres is running
alembic revision --autogenerate -m "create items table"
alembic upgrade head

# Start API server (http://localhost:8000, docs at http://localhost:8000/docs)
uvicorn app.main:app --reload
```

### 3. Run the Next.js Frontend

```bash
cd frontend
cp -n .env.example .env.local
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Useful Commands

| Task | Command |
| --- | --- |
| Start database | `docker compose up -d` |
| Stop database | `docker compose down` |
| Run backend dev server | `cd backend && .venv/bin/uvicorn app.main:app --reload` |
| Generate DB migration | `cd backend && .venv/bin/alembic revision --autogenerate -m "message"` |
| Apply DB migrations | `cd backend && .venv/bin/alembic upgrade head` |
| Run frontend dev server | `cd frontend && pnpm dev` |
| Build frontend | `cd frontend && pnpm build` |
