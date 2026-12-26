"""Durable, private command handlers. Never accept a tool name over HTTP."""

import logging
import random
from datetime import timedelta
from typing import Literal

from sqlalchemy import delete, select

from .db import (
    Action,
    Case,
    CaseCallback,
    Chat,
    Incident,
    Operation,
    Outbox,
    Vault,
    now,
    sessions,
    uid,
    utc,
)
from .domain import (
    audit,
    current,
    emit,
    fingerprint,
    mapping,
    policy,
    previous,
    require,
    view,
)
from .graph import run_graph

Tool = Literal["triage", "dispatch", "perform", "verify"]

log = logging.getLogger("civic.actions")


async def status(db, c, state, actor="AI_SYSTEM"):
    c.version += 1
    c.state = state
    audit(db, c, actor, state)
    await emit(db, await db.get(Chat, c.chat), "status", view(c), c.trace)


async def record(db, c, kind, payload, actor="AI_SYSTEM", notify=True):
    a = Action(
        id=uid(), ref=c.id, kind=kind, key=f"{c.id}:{c.episode}:{kind}", payload=payload
    )
    db.add(a)
    audit(db, c, actor, kind, receipt=a.id)
    if notify:
        await emit(
            db,
            await db.get(Chat, c.chat),
            "receipt",
            dict(ref=c.id, kind=kind, id=a.id),
            c.trace,
        )
    return a


async def find(db, c, kind):
    return await db.scalar(
        select(Action).where(Action.key == f"{c.id}:{c.episode}:{kind}")
    )


def enqueue(db, c, kind: Tool):
    db.add(
        Outbox(ref=c.id, key=f"{c.id}:{c.episode}:{kind}", version=c.version, kind=kind)
    )


async def triage(db, c, rule, result, cat, dept):
    if rule in ("MANUAL", "RESTRICTED") or rule != result["decision"]:
        if c.state != "HUMAN_REVIEW":
            await status(db, c, "HUMAN_REVIEW")
        await record(
            db,
            c,
            "review_required",
            dict(reason=rule if rule == result["decision"] else "incomplete checks"),
        )
        return
    await status(db, c, "TRIAGED")
    match = result["duplicate"]["value"]
    if match:
        await record(db, c, "possible_duplicate", match, notify=False)
        await status(db, c, "HUMAN_REVIEW")
        return
    incident = Incident(id=uid(), service=cat.code, zone=dept.zone, anchor=c.id)
    db.add(incident)
    await db.flush()
    c.incident = incident.id
    await status(db, c, "ASSIGNED")
    await record(
        db,
        c,
        "work_order",
        dict(
            dept=dept.code,
            assignee=(cat.policy_data or {}).get("default_assignee", "demo"),
            trace=c.trace,
        ),
    )
    enqueue(db, c, "dispatch")


async def dispatch(db, c, rule, result, cat, dept):
    order = await find(db, c, "work_order")
    require(
        order and order.payload["dept"] == dept.code and rule in ("ASSIGN", "MOCK_ONLY")
    )
    await record(db, c, "mock_ack", dict(order=order.id))
    if rule == "MOCK_ONLY":
        enqueue(db, c, "perform")


async def perform(db, c, rule, result, cat, dept):
    require(rule == "MOCK_ONLY")
    ack = await find(db, c, "mock_ack")
    require(ack and (await find(db, c, "work_order")).id == ack.payload["order"])
    # Materialize an actual local dispatch entry or digital receipt for this reference.
    kind = "demo_routing_entry" if cat.code == "C028" else "digital_receipt"
    await record(
        db,
        c,
        kind,
        dict(
            order=ack.payload["order"], reference=c.id, target=dept.code, trace=c.trace
        ),
    )
    enqueue(db, c, "verify")


async def verify(db, c, rule, result, cat, dept):
    require(
        rule == "MOCK_ONLY"
        and policy(cat, c.details, True) == "RESOLVE"
        and not c.restricted
        and c.state == "ASSIGNED"
    )
    proof = await find(
        db, c, "demo_routing_entry" if cat.code == "C028" else "digital_receipt"
    )
    order = await find(db, c, "work_order")
    require(
        proof
        and order
        and proof.payload
        == dict(order=order.id, reference=c.id, target=dept.code, trace=c.trace)
    )
    await record(
        db, c, "verified_mock_completion", dict(proof=proof.id, order=order.id)
    )
    await status(db, c, "RESOLVED")


REGISTRY = {
    "triage": triage,
    "dispatch": dispatch,
    "perform": perform,
    "verify": verify,
}


async def execute(id):
    async with sessions() as db:
        task = await db.get(Outbox, id)
        if not task or task.state in ("sent", "dead"):
            return
        c = await db.get(Case, task.ref)
        run = (
            task.kind == "triage"
            and c.version == task.version
            and c.pack == await current(db)
        )
    result = await run_graph(task.ref, task.version) if run else {}
    async with sessions.begin() as db:
        task = await db.get(Outbox, id, with_for_update=True)
        if task.state in ("sent", "dead"):
            return
        c = await db.get(Case, task.ref, with_for_update=True)
        if c.pack != await current(db):
            if c.state not in ("RESOLVED", "CLOSED", "HUMAN_REVIEW"):
                await status(db, c, "HUMAN_REVIEW")
            task.state = "dead"
            audit(db, c, "AI_SYSTEM", "policy changed")
            return
        if task.version != c.version:
            task.state = "sent"
            audit(db, c, "AI_SYSTEM", "obsolete task")
            return
        cat, dept = await mapping(db, c.pack, c.details)
        require(task.kind in REGISTRY and (not c.restricted or task.kind == "triage"))
        await REGISTRY[task.kind](db, c, policy(cat, c.details), result, cat, dept)
        task.state = "sent"


async def deliver(id):
    try:
        await execute(id)
    except Exception:
        log.exception("outbox delivery failed task=%s", id)
        async with sessions.begin() as db:
            row = await db.get(Outbox, id, with_for_update=True)
            if not row or row.state == "sent":
                return
            row.attempts += 1
            row.state = "dead" if row.attempts >= 5 else "pending"
            row.due = now() + timedelta(seconds=2**row.attempts + random.random())
            case = await db.get(Case, row.ref, with_for_update=True)
            audit(db, case, "AI_SYSTEM", "delivery " + row.state, task=row.kind)
            if row.state == "dead" and case.version == row.version:
                await status(db, case, "HUMAN_REVIEW")
            log.warning(
                "task=%s kind=%s state=%s attempts=%d",
                id,
                row.kind,
                row.state,
                row.attempts,
            )


async def reserve():
    async with sessions.begin() as db:
        rows = list(
            await db.scalars(
                select(Outbox)
                .where(Outbox.state.in_(["pending", "leased"]), Outbox.due <= now())
                .order_by(Outbox.due)
                .limit(24)
                .with_for_update(skip_locked=True)
            )
        )
        for row in rows:
            row.state = "leased"
            row.due = now() + timedelta(seconds=60)
        return [r.id for r in rows]


async def scan(at=None):
    at = at or now()
    async with sessions.begin() as db:
        expired = select(Vault.id).where(Vault.expires <= at)
        from sqlalchemy import update

        await db.execute(update(Chat).where(Chat.vault.in_(expired)).values(vault=None))
        await db.execute(delete(Vault).where(Vault.expires <= at))
        await db.execute(delete(CaseCallback).where(CaseCallback.expires <= at))
        rows = await db.scalars(
            select(Case)
            .where(
                Case.pack == await current(db),
                Case.state.notin_(["RESOLVED", "CLOSED"]),
                Case.deadline <= at + timedelta(hours=4),
            )
            .with_for_update(skip_locked=True)
        )
        for c in rows:
            kind = "breach" if utc(c.deadline) <= at else "pre_breach"
            if not await find(db, c, kind):
                await record(
                    db, c, kind, dict(deadline=utc(c.deadline).isoformat(), risk=None)
                )


async def resolution(db, c, u, body, dispute, sync_fp=None):
    fp = sync_fp or fingerprint([c.id, body.version, dispute])
    if saved := await previous(db, u, body.operation, fp):
        return saved
    require(
        c.state == "RESOLVED"
        and c.version == body.version
        and c.pack == await current(db),
        409,
    )
    cat, _ = await mapping(db, c.pack, c.details)
    await record(
        db,
        c,
        "dispute" if dispute else "accepted",
        dict(deadline=utc(c.deadline).isoformat()),
        u.id,
    )
    if dispute:
        c.episode += 1
        c.deadline = now() + timedelta(hours=cat.hours)
    await status(db, c, "REOPENED" if dispute else "CLOSED", u.id)
    db.add(
        Operation(owner=u.id, key=str(body.operation), fingerprint=fp, receipt=view(c))
    )
    return view(c)
