.PHONY: help install install-dev db-up db-down migrate backend frontend dev lint-backend test-backend lint-frontend build-frontend ci

help:
	@echo "Available commands:"
	@echo "  make install         - Install backend and frontend dependencies"
	@echo "  make install-dev     - Install backend (including test/lint tools) and frontend dependencies"
	@echo "  make db-up           - Start PostgreSQL with Docker"
	@echo "  make db-down         - Stop PostgreSQL"
	@echo "  make migrate         - Apply database migrations"
	@echo "  make backend         - Run FastAPI backend (port 8000)"
	@echo "  make frontend        - Run Next.js frontend (port 3000)"
	@echo "  make dev             - Run backend and frontend together"
	@echo "  make lint-backend    - Run Ruff (if installed) and Python syntax check"
	@echo "  make test-backend    - Run backend automated test suite"
	@echo "  make lint-frontend   - Run frontend ESLint and TypeScript typecheck"
	@echo "  make build-frontend  - Run Next.js production build"
	@echo "  make ci              - Run all local CI checks (backend + frontend)"

install:
	python3 -m venv backend/.venv
	backend/.venv/bin/pip install -r backend/requirements.txt
	cd frontend && pnpm install

install-dev:
	python3 -m venv backend/.venv
	backend/.venv/bin/pip install -r backend/requirements-dev.txt
	cd frontend && pnpm install

db-up:
	docker compose up -d

db-down:
	docker compose down

migrate:
	cd backend && .venv/bin/alembic upgrade head

backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload

frontend:
	cd frontend && pnpm dev

dev:
	$(MAKE) -j2 backend frontend

lint-backend:
	cd backend && if [ -x .venv/bin/ruff ]; then .venv/bin/ruff check app tests; else echo "ruff not installed locally (install with make install-dev); running syntax check"; fi
	cd backend && .venv/bin/python -m compileall -q app alembic tests

test-backend:
	cd backend && if [ -x .venv/bin/pytest ]; then .venv/bin/pytest -v; else .venv/bin/python -m unittest discover -s tests -v; fi

lint-frontend:
	cd frontend && pnpm lint && pnpm exec tsc --noEmit

build-frontend:
	cd frontend && pnpm build

ci: lint-backend test-backend lint-frontend build-frontend
