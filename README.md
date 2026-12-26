# CivicResolve · Nanded

A multilingual civic grievance chatbot for HackFusion 4.0. Citizens report issues in **Marathi, Hindi, English, or code-mixed text/voice**, inspect an editable masked draft, and explicitly confirm. FastAPI commits a canonical `CR-*` reference via transactional outbox, Celery/LangGraph runs five scoped checks concurrently with contextual `pgvector` E5 retrieval and optional redacted LLM triage synthesis, and staff act inside the same role-scoped backend. All departments, history, SLAs, and operations are synthetic.

[Architecture & System Design](docs/architecture.md) · [Benchmarks](docs/benchmarks.md) · [Model Card](docs/models.md) · [Verification Report](docs/test-results.md) · [Security](docs/security.md) · [OpenAPI](docs/openapi.json) · [Demo Guide](docs/demo.md)

## Key Verified Benchmarks

| Metric | Baseline | Upgraded (Measured) |
|---|---:|---:|
| Category macro-F1 (exact 80-row holdout) | `0.4762` (`cov@0.90=0.0`) | **`0.8217`** local `E5-base` (`100%` prec @ `42.5%` cov) · `0.8750` Sarvam · **`1.0000`** `deepseek-v4-flash` |
| Category macro-F1 (LOTO-51 templates) | `0.235` (`Top-3: 0.353`) | **`0.8453`** (`Top-3: 0.9608`) local `E5-base` |
| Multilingual 66 queries (MR/HI/mix/EN) | `0.183` | **`0.874`** v1 / **`0.9166`** v2 (in-repo) local `E5-base` · `0.9687` Sarvam · **`1.0000`** `deepseek-v4-flash` |
| Contextual RAG (`pgvector`, 673 rows) | `R@1 0.157 / R@3 0.333` | **LOTO-EN `R@1 0.706 / R@3 0.922`** · **Multi-66 `R@1 0.894 / R@3 0.985`** |
| Voice STT (MR / HI / EN WebM & M4A) | Unavailable | **Sarvam `saaras:v4` (`409–565 ms`, exact)** + local **`faster-whisper-small` (`int8` CPU)** fallback |
| Observability | Local events only | **Live Langfuse v2 (`:3090`, 6 spans)** + Prometheus (`:9098`) / Grafana (`:3080`) |
| Android APK | Prebuild only | **`app-release.apk` (`74 MB`, v2 signed, SQLCipher + Hermes `arm64-v8a`/`x86_64`)** |
| Dependency Security (`npm audit`) | `14` (`6` high, `8` moderate) | **`0 vulnerabilities`** (`pip-audit`: 1 unpatched upstream Pillow CVE mitigated + TIFF test) |

See [docs/benchmarks.md](docs/benchmarks.md) for full methodology, split hygiene, SLA diagnostics, and concurrency numbers.

## System Architecture

```mermaid
flowchart LR
  Clients["Electron Desktop & Expo SQLCipher Mobile"] --> API["FastAPI + Scoped JWT + Argon2"]
  API --> Guard["Local PII Masking + Risk Gate"]
  Guard --> Intake["Lexicon -> Local E5-base -> Optional Masked LLM"]
  Guard --> Voice["Consent STT: Sarvam saaras:v4 -> faster-whisper-small"]
  Intake --> Consent{"Exact Confirmation"}
  Consent -->|Yes| DB[("PostgreSQL 17 + pgvector + Outbox")]
  Consent -->|Edit| Intake
  DB --> Beat["Celery Beat + Redis"]
  Beat --> Graph["LangGraph (5 Parallel Checks, max_concurrency=3)"]
  Graph --> Synth["Optional Redacted Synthesis (Non-Restricted Only)"]
  Graph --> LF["Langfuse v2 (:3090)"]
  Graph --> Gate{"Fresh Policy & Version"}
  Gate -->|Restricted / Manual| Staff["Human Reviewer Queue"]
  Gate -->|Permitted| Mock["Mock Work Order + Independent Verifier"]
  Mock --> DB
  Staff --> DB
  DB -->|Scoped Replay / SSE| Clients
```

Deep dives on privacy boundaries, state transitions, database schema, offline sync, and security controls live in [docs/architecture.md](docs/architecture.md).

## Quick Start

Requirements: Node 24, npm, Python 3.12, `uv`, Make, and Docker with Compose. Keep the three HackFusion CSVs in `Datasets/`.

```sh
# 1. Generate local .env secrets and install dependencies
make setup

# 2. (Optional) Start local Langfuse v2 observability on 127.0.0.1:3090
docker compose --profile langfuse up -d --wait langfuse-db langfuse

# 3. Train models, build full ML stack (torch+cpu, E5, Whisper), and reindex pgvector
make pack

# 4. (Optional, development only) Seed synthetic officer-verified regional advisories for the Area Map
docker compose -f compose.yaml -f compose.pack.yaml exec -T api python -m services.api.app.advisories --seed-demo

# 5. Launch hardened Electron desktop client
npm run desktop
```

For lightweight starter fixtures without `Datasets/`, run `make up` instead of `make pack`. All development accounts share the generated `DEMO_PASSWORD` in your ignored `.env` (`citizen`, `second`, `water`, `lead`, `safety`, `routing`, plus the regional-demo supervisors `roads`, `lights`, `sanitation`, `transport`). Never use real citizen data or real passwords.

Every case card also includes a collapsible **Case thread** (masked two-way citizen↔staff messages with audit references and simulated `mock_notify` records) and, for non-protected cases, an optional citizen-consented callback request/share/revoke flow whose contact is stored only as 7-day AES-GCM ciphertext and each officer access is audit-logged. Protected cases allow only the anonymous masked thread with the scoped reviewer (all callback endpoints return `403`). DB-enforced citizen flood controls apply per case/account (30s cooldown, 5/hour, 3 consecutive unanswered, 20/episode, 15/day across cases, callback request/consent caps) with `429`/`Retry-After` + live `quota` in the thread UI; `callback-revoke` and staff responses are never rate-limited. Open cases that are overdue or silent for 24h can use the gated **Escalate to department head** action (capped 1/case/48h and 2/account/7d; restricted cases route only to the scoped reviewer).

The desktop **Area Map** tab (also `Ctrl+M`) shows the 16-taluka schematic Nanded map with officer-verified regional advisories, ETA states (`On track` / `Delayed` / `Verified Done`), k-anonymized active-problem counts (`>= 3` only), feedback buttons, and chat integration ("What is going on in Bhokar?" returns a grounded status card with **Open on map**). All advisory content is synthetic and verified only by signed-in human staff.

Optional providers (configured only by pasting real keys into the ignored `.env`; `make setup` leaves them blank):
- `SARVAM_API_KEY` + `VOICE_PROVIDER=auto`: enables `saaras:v4` STT (with offline `faster-whisper-small` fallback) and `sarvam-105b-conversations` masked fallback classifier.
- `CMD_API_KEY` + `ORCH_LLM_URL` + `ORCH_LLM_MODEL=deepseek/deepseek-v4-flash`: enables optional redacted LangGraph officer triage synthesis (strictly skipped on restricted cases) and fallback classification.
- `OCR_SPACE_KEY`: enables consent-gated evidence photo OCR via the OCR.space free API (Latin-script text only per provider docs; 1 MB free-tier limit handled by in-process downscaling; masked output stored encrypted and shown in officer evidence view).
- Local model weights (`models/multilingual-e5-base`, `models/faster-whisper-small`), trained artifacts (`artifacts/`), `Datasets/`, `.env`, installers, and APKs are excluded from Git.

## Repository Map

| Path | Responsibility |
|---|---|
| `apps/desktop` | Hardened Electron, React, Vite, Tailwind, Motion, `safeStorage` SQLite cache |
| `apps/mobile` | Expo SDK 55 Router, recording, photo evidence, location, SQLCipher, Hermes `query-string` shim |
| `packages` | Shared `@civic/contracts` sync/state client, `@civic/design` MR/HI/EN locale tokens and the bundled schematic `nandedMap.ts` taluka geometry (offline, no tiles/SDK) |
| `services/api/app` | Auth, PII privacy guard, policy gates, multilingual intake, hybrid STT, contextual `pgvector` RAG, LangGraph orchestrator, outbox commands, replay/SSE, regional advisories feed (`regions.py`, `advisories.py`) |
| `services/worker` | Celery outbox pump, dispatch, SLA/vault scanner, pgvector indexing |
| `ml` | Reproducible SHA-256 JSON classifier (`char` & `E5-base exemplar-max`) and leak-free SLA diagnostic |
| `infra` | Prometheus and Grafana provisioning |
| `tests` / `scripts` | 68 regression tests, graph benchmark, load driver, Electron demo + Area Map (`map-e2e.mjs`) and case-thread/callback/quota/escalation (`thread-e2e.mjs`) click-through automation |

## Remaining External Items

- **Physical Android device & signing**: APK compiles and verifies locally (`apksigner` v2 preview keystore); physical device testing, production signing, and iOS Xcode builds require target hardware/credentials.
- **Public Langfuse URL**: Local Langfuse v2 is verified on `127.0.0.1:3090`; an internet-accessible trace link requires external hosting or Langfuse Cloud credentials.
- **Pillow `CVE-2026-137940`**: No patched release exists above `13.0.0` on PyPI yet; mitigated by strict `formats=["JPEG", "PNG"]` without `ImageMath` (covered by HTTP `422` TIFF test).
