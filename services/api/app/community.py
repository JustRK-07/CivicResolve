"""Citizen checks of completed public repairs. Only verified findings score."""

import asyncio
import base64
import hashlib
import io
import json
import os
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException
from PIL import Image
from pydantic import Field
from sqlalchemy import case, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import defer

from .actions import reopen
from .api import AUTH, DB, authorized
from .db import (
    Audit,
    Case,
    Category,
    Completion,
    Department,
    Event,
    Recognition,
    RepairCheck,
    Upload,
    User,
    Workflow,
    now,
    uid,
    utc,
)
from .domain import Input, audit, current, require
from .participation import sanitize
from .privacy import mask, seal, unseal

router = APIRouter(prefix="/api/v1/community")
POINTS = 20
VALUE = case((RepairCheck.award.like("v2:%"), POINTS), else_=10)


def places():
    value = os.getenv("CIVIC_RECOGNITION_LIMIT", "5")
    return int(value) if value in {"5", "6", "7", "8", "9", "10"} else 5


def eligible(pack):
    return (
        select(Case, Department, Completion.created)
        .join(Category, Category.id == Case.category)
        .join(Department, Department.id == Category.department)
        .join(
            Completion,
            (Completion.ref == Case.id) & (Completion.episode == Case.episode),
        )
        .where(
            Case.pack == pack,
            ~Case.restricted,
            ~Category.hidden,
            ~Category.sensitive,
            Case.state.in_(["RESOLVED", "CLOSED"]),
        )
    )


async def ranking(db, pack, zone):
    scores = (
        select(
            RepairCheck.owner.label("owner"),
            func.sum(VALUE).label("wins"),
            func.max(RepairCheck.decided).label("last"),
        )
        .join(Case, Case.id == RepairCheck.ref)
        .where(
            Case.pack == pack, RepairCheck.zone == zone, RepairCheck.award.is_not(None)
        )
        .group_by(RepairCheck.owner)
        .subquery()
    )
    return (
        await db.execute(
            select(Recognition, scores.c.wins)
            .join(scores, scores.c.owner == Recognition.owner)
            .where(
                Recognition.pack == pack, Recognition.zone == zone, Recognition.opted
            )
            .order_by(scores.c.wins.desc(), scores.c.last, Recognition.id)
            .limit(places())
        )
    ).all()


def notice(db, owner, kind, value):
    db.add(
        Event(
            owner=owner, chat=None, kind="community." + kind, payload=value, trace=uid()
        )
    )


async def flush(db):
    try:
        await db.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "Already recorded") from exc


@router.get("")
async def dashboard(zone: str = "", ref: str = "", offset: int = 0, db=DB, u=AUTH):
    require(u.role in ("citizen", "supervisor", "district", "local_leader"))
    pack = await current(db)
    zones = list(
        await db.scalars(
            select(Department.zone)
            .where(Department.pack == pack)
            .distinct()
            .order_by(Department.zone)
        )
    )
    query = eligible(pack)
    if u.role in ("supervisor", "local_leader"):
        require(u.zone, 403)
        zone = u.zone
    elif ref and u.role == "citizen":
        query = query.where(Case.id == ref)
        row = (await db.execute(query)).first()
        require(row, 404, "No eligible repair")
        zone = row[1].zone
    zone = zone or ("Nanded" if "Nanded" in zones else zones[0])
    require(zone in zones and offset >= 0, 422)
    query = query.where(Department.zone == zone)
    if u.role == "supervisor":
        rows = await db.execute(
            query.join(
                RepairCheck,
                (RepairCheck.ref == Case.id) & (RepairCheck.episode == Case.episode),
            )
            .add_columns(RepairCheck)
            .options(defer(RepairCheck.encrypted))
            .where(Department.code == u.dept, RepairCheck.result == "pending")
            .order_by(RepairCheck.created)
            .limit(50)
        )
        return dict(
            zone=zone,
            items=[
                dict(
                    ref=c.id,
                    category=c.details["category"],
                    episode=c.episode,
                    at=utc(check.created),
                    issue=check.issue,
                    id=check.id,
                    state=c.state,
                )
                for c, _, _, check in rows
            ],
        )
    board = await ranking(db, pack, zone)
    leaders = [
        dict(
            code=r.id,
            points=n,
            mine=r.owner == u.id,
            recognized=bool(r.recognized),
            program=r.program,
        )
        for r, n in board
    ]
    result = dict(
        zone=zone,
        limit=places(),
        leaders=leaders
        if len(board) >= 3 or u.role in ("district", "local_leader")
        else [],
        program=os.getenv("CIVIC_RECOGNITION_PROGRAM", "").strip()[:80] or None,
    )
    if u.role in ("district", "local_leader"):
        return result
    member = await db.scalar(
        select(Recognition).where(
            Recognition.owner == u.id,
            Recognition.pack == pack,
            Recognition.zone == zone,
        )
    )
    history = (
        select(RepairCheck)
        .join(Case, Case.id == RepairCheck.ref)
        .where(Case.pack == pack, RepairCheck.owner == u.id, RepairCheck.zone == zone)
    )
    wins = await db.scalar(
        history.with_only_columns(func.coalesce(func.sum(VALUE), 0)).where(
            RepairCheck.award.is_not(None)
        )
    )
    checks = list(
        await db.scalars(
            history.options(defer(RepairCheck.encrypted))
            .order_by(RepairCheck.created.desc())
            .limit(20)
        )
    )
    rows = (
        await db.execute(
            query.order_by(Completion.created.desc(), Case.id).offset(offset).limit(11)
        )
    ).all()
    submitted = set(
        await db.execute(
            select(RepairCheck.ref, RepairCheck.episode).where(
                RepairCheck.owner == u.id,
                RepairCheck.ref.in_([c.id for c, _, _ in rows]),
            )
        )
    )
    return dict(
        **result,
        points=wins,
        opted=bool(member and member.opted),
        recognized=bool(member and member.recognized),
        recognition=member.program if member else None,
        more=len(rows) > 10,
        history=[
            dict(
                ref=x.ref,
                result=x.result,
                points=(POINTS if x.award.startswith("v2:") else 10) if x.award else 0,
            )
            for x in checks
        ],
        items=[
            dict(
                ref=c.id,
                episode=c.episode,
                state=c.state,
                at=utc(completed),
                category=c.details["category"],
                submitted=(c.id, c.episode) in submitted,
            )
            for c, _, completed in rows[:10]
        ],
    )


class Report(Input):
    episode: int = Field(ge=1)
    issue: Literal["incomplete", "recurring"]
    observation: str = Field(min_length=15, max_length=600)
    photo: str = Field(min_length=1, max_length=7000000)
    consent: Literal[True]


def screen(body):
    observation = mask(body.observation)
    letters = [ch for ch in observation.text.casefold() if ch.isalpha()]
    require(
        not observation.risky
        and not observation.entities
        and len(letters) >= 10
        and len(set(letters)) >= 5,
        422,
        "Check the observation",
    )
    jpeg = sanitize(body.photo)
    with Image.open(io.BytesIO(jpeg)) as image:
        require(
            min(image.size) >= 96 and image.convert("L").entropy() > 2,
            422,
            "Use a clear photo",
        )
    return observation.text, jpeg, hashlib.sha256(jpeg).hexdigest()


@router.post("/{ref}/report")
async def report(ref: str, body: Report, db=DB, u=AUTH):
    require(u.role == "citizen")
    pack = await current(db)
    query = eligible(pack).where(Case.id == ref, Case.episode == body.episode)
    require((await db.execute(query)).first(), 404, "No eligible repair")
    note, jpeg, digest = await asyncio.to_thread(screen, body)
    if db.bind.dialect.name == "sqlite":
        await db.execute(update(User).where(User.id == u.id).values(role=User.role))
    await db.get(User, u.id, with_for_update=True)
    row = (await db.execute(query.with_for_update())).first()
    require(row, 409)
    c, dept, _ = row
    recent = select(func.count()).select_from(RepairCheck)
    require(
        await db.scalar(
            recent.where(
                RepairCheck.owner == u.id,
                RepairCheck.created >= now() - timedelta(days=1),
            )
        )
        < 5
        and await db.scalar(
            recent.where(
                RepairCheck.ref == ref,
                RepairCheck.created >= now() - timedelta(minutes=10),
            )
        )
        < 5,
        429,
    )
    require(
        not await db.scalar(select(Completion.id).where(Completion.digest == digest)),
        409,
    )
    for upload in await db.scalars(
        select(Upload).where(Upload.chat == c.chat, Upload.complete)
    ):
        require(jpeg != unseal(upload.encrypted, c.chat + upload.digest), 409)
    from .domain import completion_distance_limit
    from .geo import distance_m, valid_pin
    from .inspection import compare, hashes
    from .sync import photo_coordinates

    if await db.scalar(
        select(RepairCheck.id).where(
            RepairCheck.owner == u.id,
            RepairCheck.result == "rejected",
            RepairCheck.decided > now() - timedelta(minutes=10),
            RepairCheck.ref == ref,
        )
    ):
        require(False, 429, "Please wait before trying again")
    proof = await db.scalar(
        select(Completion).where(Completion.ref == ref, Completion.episode == c.episode)
    )
    if proof:
        old = unseal(proof.encrypted, f"{ref}:{c.episode}")
        require(
            compare(hashes(old)[0], hashes(jpeg)[0]) > 5, 409, "Use a new site photo"
        )
    with Image.open(io.BytesIO(base64.b64decode(body.photo))) as im:
        gps = photo_coordinates(im)
    if gps and valid_pin(c.lat, c.lon):
        require(
            distance_m(*gps, c.lat, c.lon) <= completion_distance_limit(),
            422,
            "Check the repair location",
        )
    key = uid()
    data = json.dumps(dict(note=note, photo=base64.b64encode(jpeg).decode())).encode()
    db.add(
        RepairCheck(
            id=key,
            owner=u.id,
            ref=ref,
            episode=c.episode,
            zone=dept.zone,
            issue=body.issue,
            encrypted=seal(data, key),
            digest=digest,
        )
    )
    await flush(db)
    audit(
        db,
        c,
        "participant",
        "repair_screened",
        evidence=[key],
        model="repair-rules-v1",
        outcome="Pending field verification",
    )
    for owner in await db.scalars(
        select(User.id).where(
            User.role == "supervisor", User.dept == dept.code, User.zone == dept.zone
        )
    ):
        notice(db, owner, "pending", dict(ref=ref))
    return dict(result="pending", points=0)


async def pending(db, u, key):
    require(u.role == "supervisor")
    ref = await db.scalar(select(RepairCheck.ref).where(RepairCheck.id == key))
    require(ref, 404)
    if db.bind.dialect.name == "sqlite":
        await db.execute(
            update(Case).where(Case.id == ref).values(version=Case.version)
        )
    c, cat = await authorized(db, u, ref)
    check = await db.get(RepairCheck, key, with_for_update=True)
    require(
        not c.restricted
        and not cat.hidden
        and not cat.sensitive
        and u.id != check.owner
    )
    require(
        check.result == "pending"
        and c.episode == check.episode
        and c.state in ("CLOSED", "RESOLVED"),
        409,
    )
    return c, cat, check


@router.get("/checks/{key}")
async def evidence(key: str, db=DB, u=AUTH):
    c, _, check = await pending(db, u, key)
    audit(db, c, u.id, "repair_evidence_viewed", evidence=[key])
    return json.loads(unseal(check.encrypted, key))


class Decision(Input):
    outcome: Literal["confirmed", "rejected"]
    field_checked: Literal[True]


@router.post("/checks/{key}")
async def decide(key: str, body: Decision, db=DB, u=AUTH):
    c, cat, check = await pending(db, u, key)
    require(
        await db.scalar(
            select(Audit.id).where(
                Audit.ref == c.id,
                Audit.actor == u.id,
                Audit.decision["reason"].as_string() == "repair_evidence_viewed",
                Audit.decision["evidence"][0].as_string() == key,
            )
        ),
        409,
        "Review evidence first",
    )
    check.reviewer = u.id
    check.result = body.outcome
    check.decided = now()
    if body.outcome == "confirmed":
        check.award = f"v2:{c.id}:{c.episode}"
        db.add(
            Workflow(
                key=check.award,
                kind="credit",
                ref=c.id,
                data=dict(check=check.id, points=POINTS),
            )
        )
    await flush(db)
    audit(
        db,
        c,
        u.id,
        "repair_" + body.outcome,
        evidence=[key],
        outcome=body.outcome,
        points=POINTS if check.award else 0,
    )
    if check.award:
        await reopen(db, c, cat, "Verified incomplete repair", u.id)
    notice(db, check.owner, "decision", dict(ref=c.id, result=check.result))
    return dict(result=check.result, points=POINTS if check.award else 0)


class Enroll(Input):
    zone: str
    opted: bool


@router.post("/enroll")
async def enroll(body: Enroll, db=DB, u=AUTH):
    require(u.role == "citizen")
    pack = await current(db)
    require(
        await db.scalar(
            select(RepairCheck.id)
            .join(Case, Case.id == RepairCheck.ref)
            .where(
                Case.pack == pack,
                RepairCheck.owner == u.id,
                RepairCheck.zone == body.zone,
                RepairCheck.award.is_not(None),
            )
        ),
        409,
    )
    row = await db.scalar(
        select(Recognition)
        .where(
            Recognition.owner == u.id,
            Recognition.pack == pack,
            Recognition.zone == body.zone,
        )
        .with_for_update()
    )
    if not row:
        row = Recognition(owner=u.id, pack=pack, zone=body.zone)
        db.add(row)
    row.opted = body.opted
    await flush(db)
    return dict(opted=row.opted)


@router.post("/recognize/{key}")
async def recognize(key: str, db=DB, u=AUTH):
    require(u.role in ("district", "local_leader"))
    pack = await current(db)
    if db.bind.dialect.name == "sqlite":
        await db.execute(
            update(Recognition)
            .where(Recognition.id == key)
            .values(opted=Recognition.opted)
        )
    row = await db.get(Recognition, key, with_for_update=True)
    require(row and row.opted and row.pack == pack, 404)
    require(u.role == "district" or row.zone == u.zone)
    require(not row.recognized, 409)
    board = await ranking(db, pack, row.zone)
    rank = next(
        (i for i, (candidate, _) in enumerate(board, 1) if candidate.id == key), None
    )
    require(rank, 409)
    row.recognized = now()
    row.rank = rank
    row.leader = u.id
    row.program = os.getenv("CIVIC_RECOGNITION_PROGRAM", "").strip()[:80] or None
    db.add(
        Audit(
            actor=u.id,
            trace=key,
            decision=dict(reason="local recognition", rank=rank, simulated=True),
        )
    )
    notice(db, row.owner, "recognition", dict(zone=row.zone))
    return dict(rank=rank, program=row.program)
