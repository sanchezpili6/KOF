.PHONY: dev down build logs frontend backend prod prod-down prod-pull prod-logs

# ── Local development ──────────────────────────────────────────────────────────
dev:
	docker compose up

down:
	docker compose down

build:
	docker compose build

logs:
	docker compose logs -f

frontend:
	docker compose up frontend

backend:
	docker compose up backend

# ── Production ─────────────────────────────────────────────────────────────────
prod:
	docker compose -f docker-compose.prod.yml up -d

prod-down:
	docker compose -f docker-compose.prod.yml down

prod-pull:
	docker compose -f docker-compose.prod.yml pull

prod-logs:
	docker compose -f docker-compose.prod.yml logs -f
