# Verification report · 26 December 2026

## Results observed

| Check | Observed result |
|---|---|
| npm test | 29 Python tests passed with Datasets present. Both TypeScript workspaces passed strict typechecking. The pack-specific test skips without the private input. |
| npm run lint and npm ci --dry-run | Ruff, Prettier and lockfile resolution passed. |
| Alembic | SQLite upgrade and schema check passed. A new Compose PostgreSQL volume also migrated successfully. |
| make pack | 800 history rows, 30 categories, 20 departments, 16 talukas. Repeated activation retained 800 rows. API, DB, Redis and worker healthy, scheduler processing. |
| Worker integration | Real Redis/Celery execution. Initial PostgreSQL concurrency failure fixed and retested. See [measurements](performance.md). |
| Graph | Tested branch overlap, timeout degradation, restricted skip and persisted result replay. No E5 or hosted trace test. |
| Electron | Sandboxed launch, renderer without require, Marathi draft, confirmation, activity, offline reconnect, duplicate handling, dispute and role change. Verified 510 px emulated width after fixing overlapping drawers. |
| Packaging | Both unsigned x64 Linux files built. Tested extracted AppImage executable through sign-in with a byte-identical system sandbox helper. Debian archive inspected only. See [checksums](checksums.sha256). |
| Mobile | Metro export produced 4.1 MB Android and 4 MB iOS Hermes bundles. Android prebuild completed with SQLCipher and camera permission. No installed APK, device, emulator or iOS build. |
| Demo | A captioned 130.88 second Electron recording and an offline trace of the mock routing case. |

Test coverage includes multilingual follow-ups, masked provider input and officer output, expired tokens, CORS, rate limiting, prompt injection hints, private vault access, stale and incomplete drafts, cross-account denial, restricted review, proof versus acknowledgement, repeat delivery, deadline and breach separation, disputes, incident linking, correction export, sync replay, outdated policy and partial or malformed evidence uploads. The suite uses isolated SQLite databases. The separate PostgreSQL exercise is essential for locking behavior.

## Model evidence

The supplied pack is synthetic. The category run excluded sensitive, hidden and risk-flagged rows, held out later template groups and trained on 282 rows. On 80 test rows macro-F1 was 0.4762. Coverage at 0.90 was zero, so high-confidence precision is undefined. The classifier is advisory only. Deterministic category suggestions remain available. A displayed rule match of 1 means an explicit pattern matched. It is not a statistical probability.

The completed-only SLA experiment used 435 eligible dated records before splitting. Average precision was 0.7710 and Brier score 0.2096. This biased diagnostic does not support live probabilities. The worker uses a four-hour warning and separate overdue check. There are no adjudicated duplicate pairs, independent NER labels, or relevance judgments. No duplicate precision, NER accuracy or recall@k is claimed. See [model limitations](models.md).

## Remaining risks

npm audit reported 18 findings initially. Updating tar and semver reduced that to 14 dependency findings, 6 high and 8 moderate. The remaining direct advisory sources are decode-uri-component, glob, minimatch and zod, with affected parent packages in Expo and build tooling. Broad breaking upgrades were not applied. pip-audit of the locked base runtime reported Pillow 13.0.0 CVE-2026-137940 without a listed fixed version. The application limits image decoding to JPEG and PNG and does not call ImageMath. Reassess and rescan before distribution.

No production security certification, private on-device storage test, public trace link, signing, hosted deployment or official score. The Electron test used the memory fallback. Speech weights, multilingual E5, pretrained NER, optional local LLM and Langfuse credentials were unavailable. Audio transcription and category calls use bounded request handling in the API. Dedicated audio and prediction pools, automatic background mobile sync, offline photo queuing, full notification services, and cloud observability validation remain incomplete. The clients use polling with event replay. The backend exposes SSE, without token-level LLM streaming or generation cancellation. Some staff and diagnostic labels remain English.

## Judging evidence against the supplied weights

| Criterion | Weight | Evidence and remaining work |
|---|---:|---|
| Understanding | 20% | Multilingual clarification, editable preview, explicit confirmation |
| Technical | 20% | Scoped retrieval, LangGraph, transactional outbox, replay and concurrency retest |
| Innovation | 15% | Pending offline intents, activity panel, incident review and correction feedback |
| Feasibility | 15% | Compose and Linux builds. Mobile native validation outstanding |
| Safety | 10% | Policy gate, restricted scope, private vault, evidence validation. Audit findings remain |
| Inclusion | 10% | Three languages, keyboard, reduced motion. Speech and assistive-device testing outstanding |
| Observability | 10% | Local trace, metrics and exporter. Public signed-out trace still required |

The six workflow areas demonstrated are intake, historical retrieval, duplicate review, routing and work orders, deadline monitoring and escalation, and auditable resolution with dispute. These are mapped from the participant guide. No separate official scoring sheet was supplied.
