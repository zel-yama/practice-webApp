SHELL := /usr/bin/env bash
.DEFAULT_GOAL := dev

BACKEND_DIR := backend
FRONTEND_DIR := frontend
BACKEND_HOST ?= 0.0.0.0
BACKEND_PORT ?= 8000
FRONTEND_PORT ?= 3000
PYTHON ?= python3

.PHONY: dev up backend frontend env install install-backend install-frontend db-up db-down migrate help

## Run backend and frontend together (default)
dev: env
	@if [ ! -x "$(BACKEND_DIR)/.venv/bin/uvicorn" ]; then $(MAKE) install-backend; fi
	@if [ ! -d "$(FRONTEND_DIR)/node_modules" ]; then $(MAKE) install-frontend; fi
	@echo "Starting backend (http://localhost:$(BACKEND_PORT)) and frontend (http://localhost:$(FRONTEND_PORT))..."
	@set -e; \
	BACKEND_PID=""; \
	FRONTEND_PID=""; \
	cleanup() { \
		trap - INT TERM EXIT; \
		[ -n "$$BACKEND_PID" ] && kill "$$BACKEND_PID" 2>/dev/null || true; \
		[ -n "$$FRONTEND_PID" ] && kill "$$FRONTEND_PID" 2>/dev/null || true; \
		wait 2>/dev/null || true; \
	}; \
	trap cleanup INT TERM EXIT; \
	(cd "$(BACKEND_DIR)" && exec .venv/bin/uvicorn app.main:app --reload --host "$(BACKEND_HOST)" --port "$(BACKEND_PORT)") & \
	BACKEND_PID=$$!; \
	(cd "$(FRONTEND_DIR)" && exec pnpm dev --port "$(FRONTEND_PORT)") & \
	FRONTEND_PID=$$!; \
	wait -n "$$BACKEND_PID" "$$FRONTEND_PID"

## Start PostgreSQL, then run backend and frontend together
up: db-up dev

## Run only the FastAPI backend
backend: env
	@if [ ! -x "$(BACKEND_DIR)/.venv/bin/uvicorn" ]; then $(MAKE) install-backend; fi
	cd "$(BACKEND_DIR)" && .venv/bin/uvicorn app.main:app --reload --host "$(BACKEND_HOST)" --port "$(BACKEND_PORT)"

## Run only the Next.js frontend
frontend: env
	@if [ ! -d "$(FRONTEND_DIR)/node_modules" ]; then $(MAKE) install-frontend; fi
	cd "$(FRONTEND_DIR)" && pnpm dev --port "$(FRONTEND_PORT)"

## Generate .env files from .env.example templates (without overwriting existing files)
env:
	@test -f .env || (cp .env.example .env && echo "Created .env")
	@test -f "$(BACKEND_DIR)/.env" || (cp "$(BACKEND_DIR)/.env.example" "$(BACKEND_DIR)/.env" && echo "Created $(BACKEND_DIR)/.env")
	@test -f "$(FRONTEND_DIR)/.env.local" || (cp "$(FRONTEND_DIR)/.env.example" "$(FRONTEND_DIR)/.env.local" && echo "Created $(FRONTEND_DIR)/.env.local")

## Install backend and frontend dependencies
install: install-backend install-frontend

## Create backend virtualenv and install Python dependencies
install-backend:
	@if [ ! -d "$(BACKEND_DIR)/.venv" ]; then $(PYTHON) -m venv "$(BACKEND_DIR)/.venv"; fi
	"$(BACKEND_DIR)/.venv/bin/pip" install -r "$(BACKEND_DIR)/requirements.txt"

## Install frontend dependencies with pnpm
install-frontend:
	cd "$(FRONTEND_DIR)" && pnpm install

## Start PostgreSQL container
db-up: env
	docker compose up -d

## Stop PostgreSQL container
db-down:
	docker compose down

## Apply Alembic database migrations
migrate: env
	@if [ ! -x "$(BACKEND_DIR)/.venv/bin/alembic" ]; then $(MAKE) install-backend; fi
	cd "$(BACKEND_DIR)" && .venv/bin/alembic upgrade head

## Show available make targets
help:
	@grep -E '^(## |[a-zA-Z0-9_-]+:)' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":"} /^## / {desc = substr($$0, 4); next} /^[a-zA-Z0-9_-]+:/ {if (desc != "") printf "  \033[36m%-18s\033[0m %s\n", $$1, desc; desc = ""}'
