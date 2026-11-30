.PHONY: help dev up down check check-backend check-frontend lint typecheck typecheck-backend typecheck-frontend test test-e2e complexity build

RUFF := $(shell command -v ruff 2>/dev/null || echo "uvx ruff")
TY := $(shell command -v ty 2>/dev/null || echo "uvx ty")
RADON := $(shell command -v radon 2>/dev/null || echo "uvx radon")

help: ## Show available targets
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

dev: ## Start both FastAPI backend (8000) and Next.js frontend (3000)
	@./scripts/dev.sh

up: ## Build and start the local Docker Compose stack (api:8000, web:3000)
	docker compose up --build

down: ## Stop and remove the local Docker Compose stack
	docker compose down

check: check-backend check-frontend ## Run all backend and frontend checks

check-backend: lint typecheck-backend test complexity ## Run Ruff, ty, pytest, and Radon checks

check-frontend: typecheck-frontend build ## Run TypeScript check and Next.js build

lint: ## Lint backend Python code with Ruff
	$(RUFF) check backend

typecheck: typecheck-backend typecheck-frontend ## Run Python (ty) and TypeScript type checks

typecheck-backend: ## Type-check backend with ty
	$(TY) check

typecheck-frontend: ## Type-check frontend with TypeScript
	cd frontend && bunx tsc --noEmit

test: ## Run backend pytest suite
	cd backend && uv run pytest tests/ -v

test-e2e: ## Run full-stack Playwright E2E suite (FastAPI + Next.js + Chromium)
	cd frontend && bun run test:e2e

complexity: ## Verify cyclomatic complexity (fail on C+) and show maintainability index
	@output=$$($(RADON) cc backend/app -s -n C); \
	if [ -n "$$output" ]; then \
		echo "Complexity threshold exceeded (grade C or worse):"; \
		echo "$$output"; \
		exit 1; \
	fi
	@$(RADON) cc backend/app -s -a
	@$(RADON) mi backend/app -s

build: ## Verify Next.js production build
	cd frontend && bun run build

