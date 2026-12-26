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
pack:
	python3 scripts/configure.py
	OPENBLAS_NUM_THREADS=1 uv run python -m ml.pipeline train --folder Datasets >.training.log
	MODEL_VERSION=$$(cat artifacts/char.sha256) docker compose -f compose.yaml -f compose.pack.yaml up --build -d --wait
