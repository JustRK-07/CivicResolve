import asyncio
import os
from datetime import timedelta
from typing import TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from sqlalchemy import select

from .db import Action, Case, Chat, Incident, now, sessions, uid, utc
from .domain import audit, current, emit, mapping, policy, require
from .privacy import mask
from .retrieval import retrieve, similarity


class Result(TypedDict):
    ok: bool
    value: dict
    start: str
    end: str


class State(TypedDict, total=False):
    ref: str
    trace: str
    run: str
    version: int
    pack: str
    restricted: bool
    retrieval: Result
    duplicate: Result
    jurisdiction: Result
    impact: Result
    sla: Result
    decision: str


NODES = ("retrieval", "duplicate", "jurisdiction", "impact", "sla")


async def read(name, c):
    async with sessions() as db:
        if name == "retrieval":
            return {"evidence": await retrieve(db, c)}
        if name == "duplicate":
            rows = await db.scalars(
                select(Incident)
                .where(
                    Incident.service == c.details["category"],
                    Incident.zone == c.details["zone"],
                    Incident.created >= now() - timedelta(days=2),
                )
                .order_by(Incident.created.desc())
                .limit(100)
            )
            best = 0
            result = {}
            for incident in rows:
                anchor = await db.get(Case, incident.anchor)
                if (
                    not anchor
                    or anchor.state in ("RESOLVED", "CLOSED")
                    or anchor.restricted
                    or anchor.pack != c.pack
                    or anchor.category != c.category
                ):
                    continue
                sim = similarity(
                    c.details["description"], anchor.details["description"]
                )
                age = (
                    abs((utc(c.created) - utc(anchor.created)).total_seconds()) / 172800
                )
                score = 0.65 * sim + 0.2 + 0.15 * (1 - age)
                if sim >= 0.72 and age <= 1 and score >= 0.8 and score > best:
                    best = score
                    result = dict(candidate=incident.id, score=round(score, 3))
            return result
        if name == "jurisdiction":
            _, dept = await mapping(db, c.pack, c.details)
            return dict(department=dept.code)
        if name == "impact":
            urgency = {"normal": 0.5, "low": 0.2, "high": 1}.get(c.details["urgency"])
            count = c.details["affected"]
            if not count or not urgency:
                return {"priority": None}
            cat, _ = await mapping(db, c.pack, c.details)
            severity = {"HIGH": 1, "MEDIUM": 0.5, "LOW": 0.2}.get(
                (cat.policy_data or {}).get("default_priority"), 0.5
            )
            return dict(
                priority=round(
                    0.5 * severity + 0.3 * urgency + 0.2 * min(count / 100, 1), 2
                ),
                sentiment="distress" if "!" in c.details["description"] else "unknown",
            )
        return dict(overdue=utc(c.deadline) <= now(), probability=None)


async def export(state):
    if not os.getenv("LANGFUSE_HOST"):
        return
    import httpx

    events = []
    for name in NODES:
        if name not in state:
            continue
        r = state[name]
        events.append(
            dict(
                id=uid(),
                timestamp=r["end"],
                type="span-create",
                body=dict(
                    id=uid(),
                    traceId=state["trace"],
                    name=name,
                    startTime=r["start"],
                    endTime=r["end"],
                    level="DEFAULT" if r["ok"] else "ERROR",
                    metadata=dict(
                        policy=state["decision"],
                        evidence=r["value"].get("evidence", []),
                    ),
                ),
            )
        )
    async with httpx.AsyncClient(timeout=3) as client:
        response = await client.post(
            os.environ["LANGFUSE_HOST"] + "/api/public/ingestion",
            auth=(os.environ["LANGFUSE_PUBLIC_KEY"], os.environ["LANGFUSE_SECRET_KEY"]),
            json={"batch": events},
        )
        response.raise_for_status()


async def run_graph(ref, version, parallel=True, reader=read, persist=True):
    key = f"graph:{ref}:{version}"
    async with sessions() as db:
        c = await db.get(Case, ref)
        saved = await db.scalar(select(Action).where(Action.key == key))
        if saved:
            return saved.payload
        require(c and c.version == version and c.pack == await current(db), 409)
        cat, _ = await mapping(db, c.pack, c.details)
        rule = policy(cat, c.details)
        restricted = (
            c.restricted or mask(c.details["description"]).risky or rule == "RESTRICTED"
        )

    async def progress(name, outcome, extra=None):
        if not persist:
            return
        async with sessions.begin() as db:
            await emit(
                db,
                await db.get(Chat, c.chat),
                "node." + outcome,
                dict(node=name, **(extra or {})),
                c.trace,
            )

    def branch(name):
        async def execute(state: State):
            await progress(name, "started")
            start = now().isoformat()
            try:
                data = await asyncio.wait_for(reader(name, c), timeout=4)
                ok = True
            except Exception:
                data, ok = {}, False
            end = now().isoformat()
            await progress(
                name,
                "completed" if ok else "failed",
                {"evidence": data.get("evidence", [])},
            )
            return {name: Result(ok=ok, value=data, start=start, end=end)}

        return execute

    async def gate(state: State):
        async with sessions() as db:
            fresh = c.pack == await current(db)
        ok = fresh and not restricted and all(state[n]["ok"] for n in NODES)
        return {"decision": rule if ok else "MANUAL"}

    graph = StateGraph(State)
    graph.add_node("policy", gate)
    if restricted:
        graph.add_edge(START, "policy")
    else:
        for i, n in enumerate(NODES):
            graph.add_node(n, branch(n))
            graph.add_edge(START if parallel or i == 0 else NODES[i - 1], n)
        graph.add_edge(list(NODES) if parallel else NODES[-1], "policy")
    graph.add_edge("policy", END)
    app = graph.compile(checkpointer=InMemorySaver())
    initial = State(
        ref=ref,
        version=version,
        pack=c.pack,
        run=uid(),
        trace=c.trace,
        restricted=restricted,
    )
    result = await app.ainvoke(
        initial, {"configurable": {"thread_id": key}, "max_concurrency": 3}
    )
    if persist:
        async with sessions.begin() as db:
            fresh = await db.get(Case, ref, with_for_update=True)
            require(fresh.version == version and fresh.pack == await current(db), 409)
            old = await db.scalar(select(Action).where(Action.key == key))
            if old:
                return old.payload
            db.add(Action(ref=ref, key=key, kind="analysis", payload=result))
            audit(
                db,
                fresh,
                "AI_SYSTEM",
                result["decision"],
                run=result["run"],
                branches={n: result[n]["ok"] for n in NODES if n in result},
            )
        await progress("policy", "completed", {"decision": result["decision"]})
        try:
            await export(result)
        except Exception:
            await progress("telemetry", "failed")
    return result
