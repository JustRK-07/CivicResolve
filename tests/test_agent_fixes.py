import hashlib
import hmac
import json

from sqlalchemy import select
from test_api import client as client
from test_api import create, drain

from services.api.app.actions import _post  # noqa: F401  (patch target contract)
from services.api.app.db import Action, Case, sessions
from services.api.app.graph import run_graph
from services.api.app.retrieval import history_stats, retrieve, retrieve_detailed


async def test_precedent_evidence_shape(client):
    a = await create(client, "water", "Central", "Water supply interruption")
    async with sessions() as db:
        c = await db.get(Case, a["ref"])
        ids = await retrieve(db, c)
        rows = await retrieve_detailed(db, c)
        stats = await history_stats(db, c)
    assert ids and isinstance(ids[0], str)
    assert rows and isinstance(rows[0], dict)
    assert {"id", "text", "status", "resolved", "score"} <= set(rows[0])
    assert rows[0]["score"] >= 0.32
    # Sparse fixture pack: diagnostic context exists but reports zero sample.
    assert stats["sample"] == 0 and stats["usage"] == "DIAGNOSTIC_ONLY"


async def test_sla_node_reports_diagnostic_history(client):
    a = await create(client)
    r = await run_graph(a["ref"], 1)
    h = r["sla"]["value"]["historical"]
    assert h["sample"] == 0 and h["breach_rate"] is None


async def test_signed_webhook_dispatch(client, monkeypatch):
    import services.api.app.actions as actions

    sent = []

    async def fake_post(url, headers, body, timeout):
        sent.append((url, headers, body))

        class R:
            status_code = 200

        return R()

    monkeypatch.setenv("DEPT_WEBHOOK_URL", "http://hooks.invalid/n8n")
    monkeypatch.setenv("WEBHOOK_SECRET", "hook-secret")
    monkeypatch.setattr(actions, "_post", fake_post)
    a = await create(client, "receipt", "Central", "digital receipt")
    await drain(2)
    assert sent and sent[0][0] == "http://hooks.invalid/n8n"
    url, headers, body = sent[0]
    expected = (
        "sha256="
        + hmac.new(
            b"hook-secret", json.dumps(body, sort_keys=True).encode(), hashlib.sha256
        ).hexdigest()
    )
    assert headers["X-Civic-Signature"] == expected
    assert body["event"] == "work_order" and body["dept"] == "utilities"
    async with sessions() as db:
        rows = (
            await db.scalars(
                select(Action).where(Action.ref == a["ref"], Action.kind == "webhook")
            )
        ).all()
    assert len(rows) == 1 and rows[0].payload["ok"] is True


async def test_webhook_off_by_default(client, monkeypatch):
    # No DEPT_WEBHOOK_URL configured: no outbound attempt and no webhook action.
    monkeypatch.delenv("DEPT_WEBHOOK_URL", raising=False)
    a = await create(client, "receipt", "Central", "digital receipt")
    await drain(2)
    async with sessions() as db:
        rows = (
            await db.scalars(
                select(Action).where(Action.ref == a["ref"], Action.kind == "webhook")
            )
        ).all()
    assert rows == []
