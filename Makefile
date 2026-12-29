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
	@if [ -d models/multilingual-e5-base ] && [ -f models/multilingual-e5-base.sha256 ]; then \
		E5_PATH=models/multilingual-e5-base E5_VERSION=$$(cat models/multilingual-e5-base.sha256) OPENBLAS_NUM_THREADS=1 uv run python -m ml.pipeline train --folder Datasets --e5 --label-weight 0.60 >>.training.log; \
		E5_VERSION=$$(cat models/multilingual-e5-base.sha256) MODEL_VERSION=$$(cat artifacts/E5.sha256) docker compose -f compose.yaml -f compose.pack.yaml up --build -d --wait; \
		docker compose -f compose.yaml -f compose.pack.yaml exec -T api python -m services.api.app.retrieval; \
	else \
		MODEL_VERSION=$$(cat artifacts/char.sha256) docker compose -f compose.yaml -f compose.pack.yaml up --build -d --wait; \
	fi

demo:
	python3 scripts/configure.py
	docker compose -f compose.yaml -f compose.demo.yaml up --build -d --wait

telegram:
	python3 scripts/configure.py
	docker compose -f compose.yaml -f compose.demo.yaml -f compose.telegram.yaml up --build -d --wait
