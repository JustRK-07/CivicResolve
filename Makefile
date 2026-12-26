setup:
	python3 scripts/configure.py
	uv sync --frozen
	npm ci
local:
	uv run alembic upgrade head
	uv run python -m services.api.app.importer data/fixtures --seed
	uv run uvicorn services.api.app.main:app --port 8741 --no-access-log
up:
	python3 scripts/configure.py
	docker compose up --build -d --wait
