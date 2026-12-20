.PHONY: help install db-up db-down migrate seed-user seed-listening backend frontend dev

help:
	@echo "Available commands:"
	@echo "  make install         - Install backend and frontend dependencies"
	@echo "  make db-up           - Start PostgreSQL with Docker"
	@echo "  make db-down         - Stop PostgreSQL"
	@echo "  make migrate         - Apply database migrations"
	@echo "  make seed-user       - Seed default user from backend/.env"
	@echo "  make seed-listening  - Index starter YouTube transcripts for Listening"
	@echo "  make backend         - Run FastAPI backend (port 8000)"
	@echo "  make frontend        - Run Next.js frontend (port 3000)"
	@echo "  make dev             - Run backend and frontend together"

install:
	python3 -m venv backend/.venv
	backend/.venv/bin/pip install -r backend/requirements.txt
	cd frontend && pnpm install

db-up:
	docker compose up -d

db-down:
	docker compose down

migrate:
	cd backend && .venv/bin/alembic upgrade head

seed-user:
	cd backend && .venv/bin/python scripts/seed_user.py

seed-listening:
	cd backend && .venv/bin/python scripts/seed_listening.py

backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload

frontend:
	cd frontend && pnpm dev

dev:
	$(MAKE) -j2 backend frontend
