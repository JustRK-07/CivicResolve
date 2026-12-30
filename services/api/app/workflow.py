"""Case-scoped operations. Serialize mutations on the grievance row."""

import hashlib
import json
import os
from datetime import timedelta
from typing import Literal

from pydantic import Field
from sqlalchemy import select

from .api import AUTH, DB, authorized
from .db import Case, Category, Department, Event, User, Workflow, now, utc
from .domain import Input, audit, current, mapping, require
from .privacy import mask
from .updates import router


async def rows(db, c, kind):
    return list(
        await db.scalars(
            select(Workflow)
            .where(Workflow.ref == c.id, Workflow.kind == kind)
            .order_by(Workflow.created)
        )
    )


async def signal(db, c, role, dept, kind):
    if c.restricted:
        role = "reviewer"
    query = select(User.id).where(User.role == role, User.dept == dept)
    if role != "department_head":
        query = query.where(User.zone == c.details["zone"])
    for owner in await db.scalars(query):
        db.add(
            Event(
                owner=owner,
                kind=kind,
                trace=c.id,
                payload=dict(ref=c.id, step=c.details.get("level", 0)),
            )
        )


async def advance(db, c, at, dispute=False):
    from .actions import record, webhook

    cat, dept = await mapping(db, c.pack, c.details)
    level = c.details.get("level", 0)
    if level >= 3 or not c.deadline or (not dispute and utc(at) < utc(c.deadline)):
        return
    windows = (cat.policy_data or {}).get("windows", [24, 12])
    prior = utc(c.deadline).isoformat()
    if level < 2:
        c.deadline = utc(at) + timedelta(hours=windows[level])
    c.details = dict(c.details, level=level + 1, needs_human_intervention=level == 2)
    kind = ["breach", "department_escalation", "mandatory_review"][level]
    role = (
        "reviewer"
        if c.restricted
        else ("supervisor" if level == 0 else "department_head")
    )
    await record(
        db,
        c,
        kind,
        dict(
            deadline=prior,
            recipient=role,
            next_deadline=utc(c.deadline).isoformat(),
            risk=None,
        ),
    )
    await signal(db, c, role, dept.code, "sla.alert")
    if not dispute:
        await webhook(db, c, kind, dict(dept=dept.code))


async def start_tasks(db, c):
    if c.details["category"] != "C003" or c.restricted:
        return
    for key, code, depends in (
        ("water", "C003", None),
        ("electric", "C009", None),
        ("road", "C001", "water"),
    ):
        _, dept = await mapping(db, c.pack, dict(c.details, category=code))
        data = dict(
            name=key,
            dept=dept.code,
            depends=depends,
            status="blocked" if depends else "ready",
            history=[],
            frozen=False,
            deadline=utc(c.deadline).isoformat(),
        )
        db.add(Workflow(ref=c.id, key=c.id + ":task:" + key, kind="task", data=data))
        if not depends:
            await signal(db, c, "officer", dept.code, "task.ready")
    audit(db, c, "AI_SYSTEM", "linked repairs created")


async def gate(db, c):
    require(not c.details.get("followup"), 409, "Complete policy questions first")
    require(
        all(t.data["status"] == "done" for t in await rows(db, c, "task")),
        409,
        "Complete linked work first",
    )


class TaskChange(Input):
    action: Literal["start", "finish", "transfer", "release"]
    department: str = ""
    reason: str = Field(default="", max_length=300)
    revision: int


@router.get("/work")
async def inbox(db=DB, u=AUTH):
    require(u.role in ("officer", "admin", "supervisor", "department_head", "reviewer"))
    result = []
    for t, c in await db.execute(
        select(Workflow, Case)
        .join(Case, Workflow.ref == Case.id)
        .where(
            Case.pack == await current(db),
            ~Case.restricted,
            Workflow.kind == "task",
            Case.state.notin_(["CLOSED", "RESOLVED"]),
        )
    ):
        if u.role == "admin" or (
            u.dept == t.data["dept"]
            and (u.role == "department_head" or u.zone == c.details["zone"])
        ):
            result.append(dict(ref=c.id, id=t.id, **t.data))
    return result


@router.post("/work/{key}")
async def task(key: str, body: TaskChange, db=DB, u=AUTH):
    t = await db.get(Workflow, key)
    require(t and t.kind == "task", 404)
    c = await db.get(Case, t.ref, with_for_update=True)
    await db.refresh(t)
    d = dict(t.data)
    require(
        not c.restricted
        and c.pack == await current(db)
        and c.state not in ("RESOLVED", "CLOSED")
    )
    senior = u.role == "admin" or (u.role == "department_head" and u.dept == d["dept"])
    require(
        senior
        or (
            u.role in ("officer", "supervisor")
            and u.dept == d["dept"]
            and u.zone == c.details["zone"]
        )
    )
    require(body.revision == d.get("revision", 0) and d["status"] != "done", 409)
    if body.action == "release":
        require(senior and d["frozen"] and body.reason)
        d.update(frozen=False, release=body.revision)
    else:
        require(not d["frozen"] and d["status"] != "blocked", 409)
        if body.action == "transfer":
            require(
                body.reason
                and body.department != d["dept"]
                and await db.scalar(
                    select(Department.id).where(
                        Department.pack == c.pack,
                        Department.zone == c.details["zone"],
                        Department.code == body.department,
                    )
                ),
                422,
            )
            state = hashlib.sha256(
                json.dumps(
                    [d["status"], d.get("release"), c.episode], sort_keys=True
                ).encode()
            ).hexdigest()
            loop = any(
                h["from"] == body.department and h["state_hash"] == state
                for h in d["history"]
            )
            d["history"] = [
                *d["history"],
                {
                    "from": d["dept"],
                    "to": body.department,
                    "reason": mask(body.reason).text,
                    "at": now().isoformat(),
                    "state_hash": state,
                },
            ]
            d.update(dept=body.department, frozen=loop)
            await signal(
                db,
                c,
                "department_head" if loop else "officer",
                d["dept"],
                "task.loop" if loop else "task.ready",
            )
        elif body.action == "start":
            require(d["status"] == "ready", 409)
            d["status"] = "in_progress"
        else:
            require(d["status"] == "in_progress", 409)
            d["status"] = "done"
            for other in await rows(db, c, "task"):
                if other.data["depends"] == d["name"]:
                    other.data = dict(
                        other.data,
                        status="ready",
                        revision=other.data.get("revision", 0) + 1,
                    )
                    await signal(db, c, "officer", other.data["dept"], "task.ready")
    t.data = dict(d, revision=body.revision + 1)
    audit(
        db,
        c,
        u.id,
        "task loop frozen" if d["frozen"] else "task " + body.action,
        evidence=[key],
    )
    return t.data


class Clock(Input):
    hours: Literal[6, 24, 0]


@router.post("/packs/clock")
async def tick(body: Clock, db=DB, u=AUTH):
    require(
        u.role == "admin"
        and os.getenv("POLICY_LAB") == "1"
        and os.getenv("MODE") == "development"
    )
    for c in await db.scalars(
        select(Case)
        .where(
            Case.pack == await current(db), Case.state.notin_(["CLOSED", "RESOLVED"])
        )
        .with_for_update()
    ):
        if c.details.get("policy_version") in ("V2", "V3", "V4"):
            at = max(
                now(), utc(c.created) + timedelta(hours=c.details.get("demo_hours", 0))
            ) + timedelta(hours=body.hours)
            c.details = dict(
                c.details, demo_hours=(at - utc(c.created)).total_seconds() / 3600
            )
            await advance(db, c, at)
    return {"checked": True}


@router.get("/hotspots")
async def hotspots(db=DB, u=AUTH):
    require(u.role in ("officer", "supervisor", "admin", "district", "department_head"))
    groups = {}
    query = (
        select(Case, Department)
        .join(Category, Category.id == Case.category)
        .join(Department, Category.department == Department.id)
        .where(
            Case.pack == await current(db),
            ~Case.restricted,
            ~Category.hidden,
            ~Category.sensitive,
        )
        .order_by(Case.created)
    )
    for c, d in await db.execute(query):
        if u.role not in ("admin", "district") and (
            d.code != u.dept or (u.role != "department_head" and d.zone != u.zone)
        ):
            continue
        key = (d.zone, c.details["category"])
        groups.setdefault(key, []).append(c)
    result = []
    for (zone, category), cases in groups.items():
        if len(cases) < 2:
            continue
        from .db import Action

        repairs = await db.execute(
            select(Action.ref, Action.created).where(
                Action.ref.in_([c.id for c in cases]),
                Action.kind.in_(
                    ["after_photo", "verified_mock_completion", "work_note"]
                ),
            )
        )
        dates = {}
        for ref, at in repairs:
            dates[ref] = max(at, dates.get(ref, at))
        recurring = any(
            a.id in dates
            and a.state in ("CLOSED", "RESOLVED", "REOPENED")
            and utc(b.created) - utc(dates[a.id]) >= timedelta(days=14)
            and (not b.incident or a.incident != b.incident)
            for a in cases
            for b in cases
        )
        scheduled = bool(await rows(db, cases[-1], "inspection"))
        result.append(
            dict(
                scheduled=scheduled,
                zone=zone,
                category=category,
                recurring=recurring,
                cases=[
                    dict(ref=c.id, at=c.created, repair=dates.get(c.id), state=c.state)
                    for c in cases
                ],
                recommendation="Possible repeat failure. Field inspection required."
                if recurring
                else "Compare incident reports",
            )
        )
    return result


@router.post("/hotspots/{ref}/inspect")
async def inspect(ref: str, db=DB, u=AUTH):
    c, _ = await authorized(db, u, ref)
    require(
        any(
            g["recurring"] and g["cases"][-1]["ref"] == ref
            for g in await hotspots(db, u)
        ),
        409,
    )
    if not await rows(db, c, "inspection"):
        db.add(
            Workflow(
                ref=ref,
                kind="inspection",
                key=ref + ":inspect",
                data=dict(status="scheduled"),
            )
        )
        audit(db, c, u.id, "preventive inspection scheduled")
    return dict(status="scheduled")
