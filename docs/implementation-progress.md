# Implementation log

## 01 · Foundation

Created the monorepo and synthetic contract. Ran uv sync, npm install, alembic upgrade head, two seed imports (same hash, 8 mappings), npm run lint and desktop Vite build. One test passed and both clients typechecked. Redis and Postgres started. Image download and native app runtime checks remain pending. Next add authentication, policy and the external import privacy guard.

Checks included npm test and git diff --cached --check. Changed files including this log

- .dockerignore
- .env.example
- .github/workflows/check.yml
- .gitignore
- Dockerfile
- Makefile
- alembic.ini
- apps/desktop/index.html
- apps/desktop/main.cjs
- apps/desktop/package.json
- apps/desktop/preload.cjs
- apps/desktop/src/main.tsx
- apps/desktop/tsconfig.json
- apps/mobile/app.json
- apps/mobile/app/index.tsx
- apps/mobile/package.json
- apps/mobile/tsconfig.json
- compose.yaml
- data/fixtures/department_directory.csv
- data/fixtures/grievance_category_master.csv
- data/fixtures/mock_grievance_history.csv
- docs/CivicResolve_Chatbot_Master_Prompts.md
- docs/decisions.md
- docs/implementation-progress.md
- ml/__init__.py
- package-lock.json
- package.json
- packages/contracts/index.ts
- packages/contracts/package.json
- packages/design/index.ts
- packages/design/package.json
- pyproject.toml
- scripts/configure.py
- scripts/phase.sh
- services/api/alembic/env.py
- services/api/alembic/script.py.mako
- services/api/alembic/versions/0025bafc0120_foundation.py
- services/api/app/db.py
- services/api/app/importer.py
- services/api/app/main.py
- services/worker/tasks.py
- tests/test_import.py
- uv.lock

## 02 · Access and privacy

Added JWT and Argon2 login, scoped APIs, exact confirmation, append-only events, AES-GCM vault and restrictive decisions. bash scripts/check.sh passed 9 tests plus both typechecks. Rules can miss unintroduced names and over-mask Indic phrases. NER is an interface only. Do not use real data. Next train fixture models.

Checks included npm test and git diff --cached --check. Changed files including this log

- pyproject.toml
- scripts/check.sh
- services/api/app/api.py
- services/api/app/domain.py
- services/api/app/main.py
- services/api/app/privacy.py
- tests/conftest.py
- tests/test_api.py

## 03 · Training

Ran uv run python -m ml.pipeline with train, evaluate and pii plus scripts/check.sh. Eleven tests passed. DEMO_ONLY char classifier loaded with hash validation, no held-out metrics. Missing E5 weights, official history and valid pair or SLA labels. Next connect intake.

Checks included npm test and git diff --cached --check. Changed files including this log

- docs/models.md
- ml/pipeline.py
- tests/test_ml.py

## 04 · Conversation

scripts/check.sh passed 15 tests including four follow-up flows and replay. Added local rule intake, optional loopback structured LLM and Whisper adapters, SSE, polling and shared initial chat UI. No speech model or device verified. Full edit cards, permissions and polish follow in 08 and 09. Next graph orchestration.

Checks included npm test and git diff --cached --check. Changed files including this log

- apps/desktop/src/main.tsx
- apps/mobile/app/index.tsx
- apps/mobile/package.json
- package-lock.json
- packages/contracts/index.ts
- packages/design/index.ts
- services/api/app/chat.py
- services/api/app/main.py
- tests/test_api.py

## Dataset update · HackFusion

Read the guide and all headers. Imported twice with unchanged digest, 800 histories and 30 categories across 16 talukas. Ran ml.pipeline train --folder Datasets (282 train, 80 held out, macro F1 0.476, zero coverage at 0.90), ml.sla and scripts/check.sh (16 tests passed). No trained duplicate or calibrated SLA service. Next wire scoped retrieval.

Checks included npm test and git diff --cached --check. Changed files including this log

- .gitignore
- Makefile
- compose.pack.yaml
- docs/models.md
- ml/pipeline.py
- ml/sla.py
- services/api/alembic/versions/4b69a84ce0cb_hackfusion.py
- services/api/app/api.py
- services/api/app/chat.py
- services/api/app/db.py
- services/api/app/domain.py
- services/api/app/hackfusion.py
- services/api/app/importer.py
- services/api/app/lexicon.py
- tests/test_pack.py

## 05 · Decision graph

scripts/check.sh passed 17 tests, then pytest tests/benchmark.py passed. See performance.md. In-process node checkpoints and durable final analysis support retry. A crash before join reruns reads. E5 indexing and Langfuse ingestion require weights and credentials. Local lexical retrieval active. Next durable actions.

Checks included npm test and git diff --cached --check. Changed files including this log

- docs/performance.md
- services/api/app/graph.py
- services/api/app/retrieval.py
- tests/benchmark.py
- tests/test_api.py

## 06 · Actions and escalation

scripts/check.sh passed 20 tests including acknowledgment versus proof, repeat dispatch, duplicate confirmation, SLA and reopening. Outbox routes serialized mutations, Celery schedules dispatch and SLA. Audio and prediction still run in API, indexing is manual. Restricted physical cases need staff. Next encrypted sync.

Checks included npm test and git diff --cached --check. Changed files including this log

- compose.yaml
- services/api/app/actions.py
- services/api/app/api.py
- services/api/app/main.py
- services/api/app/tools.py
- services/worker/tasks.py
- tests/test_api.py

## 07 · Offline intent

scripts/check.sh passed 22 tests and npm run typecheck passed after desktop binding. Added encrypted client adapters, retry and conflict state, scoped sync and resumable photos. No device airplane-mode or keychain validation yet. Initial login requires connectivity. Next finish desktop and package it.

Checks included npm test and git diff --cached --check. Changed files including this log

- apps/desktop/main.cjs
- apps/desktop/preload.cjs
- apps/desktop/src/main.tsx
- apps/desktop/vault.cjs
- apps/mobile/app-storage.ts
- apps/mobile/app.json
- apps/mobile/app/index.tsx
- docs/offline.md
- packages/contracts/index.ts
- services/api/app/actions.py
- services/api/app/domain.py
- services/api/app/main.py
- services/api/app/sync.py
- tests/test_api.py

## 08 · Linux desktop

npm test passed 22 tests. npm run package -w desktop -- --linux produced AppImage. node scripts/desktop.mjs launched sandboxed Electron using a local byte-identical preinstalled root-owned helper symlink, signed in, submitted a Marathi draft and displayed ASSIGNED. Memory-only storage under automation. Window manager maximized during resize, narrow verification outstanding. Windows and signing untested. Next native mobile UI.

Checks included npm test and git diff --cached --check. Changed files including this log

- .github/workflows/package.yml
- apps/desktop/main.cjs
- apps/desktop/package.json
- apps/desktop/src/main.tsx
- apps/desktop/src/style.css
- apps/desktop/vite.config.mts
- package-lock.json
- package.json
- scripts/desktop.mjs
- scripts/live.py

## 09 · Native app

scripts/check.sh passed 22 tests and strict typechecks. Fixed hoisted Babel resolution. CI=1 npx expo export --platform android --platform ios --max-workers 2 exported Hermes bundles (4.1 MB Android, 4 MB iOS). Native development build required. No Android SDK, emulator, signed iOS build or device available. Desktop rebuild disables publish metadata. Next integration and demo.

Checks included npm test and git diff --cached --check. Changed files including this log

- .github/workflows/package.yml
- apps/desktop/package.json
- apps/mobile/app-storage.ts
- apps/mobile/app/_layout.tsx
- apps/mobile/app/index.tsx
- apps/mobile/babel.config.cjs
- scripts/live.py

## 10 · Integration and handoff

Final checks included scripts/check.sh (29 Python tests and both typechecks), npm run lint, alembic check, make pack, scripts/load.py on a second fresh Compose project, node scripts/desktop.mjs, node scripts/demo.mjs, npm run package -w desktop -- --linux, Expo export for both platforms, Android prebuild, npm audit, pip-audit, OpenAPI equality and SHA-256 verification. Fixed an account and event lock deadlock. Twelve concurrent cases had one acknowledgement apiece under doubled confirmations. Verified a 510 px renderer and the extracted Linux package sign-in with a local sandbox helper. The 130.88 second demo and Linux builds are local. See test-results.md for exact limitations, remaining advisories and external requirements. Next obtain model weights, native device validation, dependency remediation and authorization for any public trace.

Checks included npm test and git diff --cached --check. Changed files including this log

- .env.example
- .github/workflows/package.yml
- README.md
- apps/desktop/main.cjs
- apps/desktop/package.json
- apps/desktop/preload.cjs
- apps/desktop/src/main.tsx
- apps/desktop/vault.cjs
- apps/mobile/app.json
- apps/mobile/app/index.tsx
- compose.yaml
- docs/checksums.sha256
- docs/decisions.md
- docs/demo-trace.json
- docs/demo.md
- docs/openapi.json
- docs/packaging.md
- docs/performance.md
- docs/security.md
- docs/test-results.md
- docs/trace.html
- infra/datasource.yml
- infra/prometheus.yml
- package-lock.json
- package.json
- packages/contracts/index.ts
- packages/design/index.ts
- scripts/demo.mjs
- scripts/desktop.mjs
- scripts/load.py
- scripts/trace.py
- services/api/app/api.py
- services/api/app/chat.py
- services/api/app/domain.py
- services/api/app/graph.py
- services/api/app/main.py
- services/api/app/metrics.py
- services/api/app/sync.py
- services/api/app/tools.py
- tests/test_api.py

## 11 · ML, voice, semantic RAG, Langfuse, Android APK & security

Fixed PII over-masking (`Household` → `[ADDRESS_1].`) and single-taluka retrieval scoping; added SHA-256 JSON `multilingual-e5-base` (`exemplar-max`, `0.8217` Holdout-80 / `0.8453` LOTO-51 / `0.874` Multi-66) and contextual `pgvector` indexing (`673` rows, LOTO `R@3=0.922`, Multi `R@3=0.985`); fixed `faster-whisper==1.2.1` + `av==19.1.0` single-decode PyAV resampling; added optional consent-gated Sarvam `saaras:v4` STT, `sarvam-105b-conversations` masked fallback, and CommandCode `deepseek/deepseek-v4-flash` redacted LangGraph synthesis; verified live 6-span Langfuse v2 trace ingestion (`127.0.0.1:3090`); switched `torch` to CPU-only; eliminated all 14 `npm audit` findings (`0 vulnerabilities`) via overrides + Hermes-safe `query-string` shim; compiled and verified `app-release.apk` (`74 MB`, v2 preview signature); added `docs/architecture.md`, `docs/benchmarks.md`, and updated `README.md`. Physical device tests, public hosted Langfuse URL, production keystore signing, and upstream Pillow `CVE-2026-137940` remain external items.
