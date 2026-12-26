# Two-minute local demo

The earlier recording is a local artifact. [Open the current screenshot walkthrough](../README.md#walkthrough) · [Inspect 21 recorded events](trace.html) · [Read the sanitized JSON](demo-trace.json)

The silent 2m 11s video captures Electron interacting with the local PostgreSQL and Celery stack using HackFusion synthetic data. Captions are added by scripts/demo.mjs. The Marathi example is typed. Use only invented examples.

| Approximate time | Demonstration |
|---|---|
| 00:00 | Sign in as citizen and request a routing correction |
| 00:22 | Inspect the graph, acknowledgement, separate mock routing entry and verified receipt |
| 00:36 | Dispute the result and observe REOPENED with the same reference |
| 00:44 | Enter a harassment concern with a synthetic email, check masking and human review |
| 00:57 | Disconnect the renderer and type a Marathi water complaint |
| 01:07 | Inspect the local UUID, reconnect and observe the server reference |
| 01:25 | Sign in as water to inspect and approve a possible incident match |
| 01:42 | Sign in as safety and inspect the restricted queue |

## Reproduce

Run make pack, then npm run desktop. The shared development password is stored in .env. For a scripted recording, run node scripts/demo.mjs after preparing one Nanded water complaint with the Marathi text in the README. The script writes under .cache/video. Choose an unused sample taluka for DEMO_ZONE if a duplicate routing request is still active. Repeated identical reports may go to human review by design.

For the routine flow use **Complaint routed to wrong department**, set an area, normal urgency and one affected person. The C028 demonstration creates a local D020 routing entry. A separate task reads it back and checks the work-order ID, case reference, trace, target, version and eligibility. This only demonstrates a digital routing correction within the mock system. It does not fix another portal or certify a physical repair. A user may accept or dispute the outcome.

For the private flow use a synthetic C017 report in Nanded. The safety queue displays its redacted description. For the duplicate flow use two matching water complaints for Nanded. The incident is linked only on staff approval. Each reference has its own deadlines and events.

## Observability

The trace page works offline. It contains timestamps, a random correlation ID, node names, statuses, decision and receipt types from the recorded routing case. User text, contact details and secrets are excluded. Generate it from reviewed JSON with python3 scripts/trace.py.

For optional local metrics use the same Compose files and MODEL_VERSION as make pack with --profile monitoring. Grafana listens on loopback 3080 with the generated GRAFANA_PASSWORD. Prometheus listens on 9098. The API exposes /metrics with status counts, latency and outbox depth. Monitoring containers were configured and remain untested.

The worker can export sanitized branch timings to an explicitly configured LANGFUSE_HOST using LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY. It does not export conversations. No host, keys, authorization for publication or public link were supplied. Before judging, an authorized operator must inspect the emitted synthetic trace, enable approved public sharing and verify the link in a signed-out browser. The local file alone does not satisfy that requirement.
