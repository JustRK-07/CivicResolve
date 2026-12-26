# CivicResolve · Nanded

A multilingual grievance chatbot for a local HackFusion 4.0 demonstration. Type a complaint in Marathi, Hindi, English or mixed language, check an editable masked draft, then confirm. The API commits a reference, runs scoped checks and reports actual action receipts in the conversation. Staff use the same backend. All departments, history, deadlines and operations are synthetic.

[Recorded walkthrough](artifacts/CivicResolve-demo.webm) · [Offline trace](docs/trace.html) · [Test results](docs/test-results.md) · [Implementation log](docs/implementation-progress.md)

## Run on this workstation

The configured API listens on loopback port 8741. From the Nanded folder run `npm run desktop`. Sign in as **citizen** with the generated **DEMO_PASSWORD** in the ignored local `.env`. All development accounts share this password. Never use a real password or real complaint. Check [API readiness](http://127.0.0.1:8741/health/ready) and [API docs](http://127.0.0.1:8741/docs).

For a new environment install Node 24, npm, Python 3.12, uv, Make and Docker with Compose. Keep the three participant CSVs in Datasets/. Use these commands from the repository root.

```sh
make setup
make pack
npm run desktop
```

Without the participant files use `make up` in place of `make pack`. This activates the smaller starter policy. Switching policies intentionally blocks stale confirmations. Run `docker compose stop` to stop the local services while preserving data. The demo video, installers, datasets, .env and trained models stay local and are excluded from Git.

## Try it

1. Send **आमच्या भागात पाणी येत नाही**. Select Nanded, normal urgency and the affected population. Save changes, then confirm.
2. Copy the resulting CR reference. Open Activity for actual checks. The issued mock work order is visible on the timeline. Physical repairs require human verification outside this demo.
3. A matching second report gets its own reference. Sign in as **water** to inspect the Nanded water queue and confirm a proposed incident link. **lead** sees scoped deadline alerts. **safety** reviews Nanded harassment cases. **routing** handles Nanded routing complaints. **second** is a separate citizen for ownership testing.
4. Use [the demo guide](docs/demo.md) for mock completion, disputes, restricted cases and offline delivery.

## Architecture

```mermaid
flowchart LR
  Desktop[Electron and React] --> API
  Mobile[Expo Router] --> API
  API[FastAPI and scoped JWT] --> Guard[Local privacy and draft]
  Guard --> Consent{Exact confirmation}
  Consent -->|Yes| DB[(PostgreSQL and outbox)]
  Consent -->|Edit| Guard
  DB --> Beat[Celery and Redis]
  Beat --> Scope[Policy precheck]
  Scope -->|Permitted| Graph[LangGraph concurrent read checks]
  Scope -->|Restricted| Staff[Human review]
  Graph --> Gate[Fresh policy and case version]
  Gate --> Staff
  Gate --> Mock[Mock order and independent verification]
  Mock --> DB
  Staff --> DB
  DB --> Events[Scoped replay via polling or SSE]
  Events --> Desktop
  Events --> Mobile
```

The API uses async SQLAlchemy and Alembic. Each case owns a timeline and each user owns a replay cursor. The worker reads redacted precedents, duplicate candidates, jurisdiction, impact and preliminary deadline state. It commits one joined analysis before mutating a case. The server checks the active policy again at every dispatch step. Five read branches use at most three concurrent tasks. A new episode after dispute retains the old deadline.

## Project map

| Location | Purpose |
|---|---|
| apps/desktop | Hardened Electron, React, Vite, Tailwind and Motion |
| apps/mobile | Expo Router, recording, evidence, location and SQLCipher configuration |
| packages | Shared client state, sync, locale labels and types |
| services/api | Authentication, privacy, policy, graph, commands and events |
| services/worker | Celery delivery and periodic scanners |
| ml | Training, evaluation and safe artifact loading |
| data/fixtures | Starter synthetic test cases |
| infra | Optional Prometheus and Grafana configuration |
| tests and scripts | API regression, graph benchmark, load and Electron demo drivers |

See [OpenAPI](docs/openapi.json), [import decisions](docs/decisions.md), [model card](docs/models.md), [security](docs/security.md), [offline behavior](docs/offline.md), [packaging](docs/packaging.md) and [measurements](docs/performance.md). The complete master prompt is preserved under docs.
