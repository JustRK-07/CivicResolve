"""Shared incidents, private completion evidence and public tracking."""

import asyncio
import base64
import hashlib
import io
import json
import os
from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException
from PIL import Image
from pydantic import Field
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from ml.pipeline import embeddings

from .actions import find, record, reopen, status
from .api import AUTH, DB, authorized
from .db import (
    Audit,
    Case,
    Completion,
    Incident,
    Support,
    Upload,
    User,
    now,
    uid,
    utc,
)
from .domain import (
    Confirm,
    audit,
    current,
    emit,
    mapping,
    owned,
    policy,
    require,
    scoped_chat,
    view,
)
from .privacy import seal, unseal
from .retrieval import similarity

router = APIRouter(prefix="/api/v1")


async def scores(db, description, candidates):
    descriptions = [c.details["description"] for c in candidates]
    lexical = [similarity(description, d) for d in descriptions]
    if (
        not candidates
        or db.bind.dialect.name != "postgresql"
        or not os.getenv("E5_PATH")
    ):
        return lexical
    # Only masked open-case descriptions in this category enter the local encoder.
    # Never mix historical reference cases into live incident matches.
    try:
        vectors = await asyncio.wait_for(
            asyncio.to_thread(embeddings, [description, *descriptions]), 5
        )
        async with db.begin_nested():
            distances = await db.scalars(
                text("""
                SELECT 1 - (cast(v as vector) <=> cast(:q as vector))
                FROM jsonb_array_elements_text(cast(:rows as jsonb)) WITH ORDINALITY AS t(v,n)
                ORDER BY n
            """),
                dict(
                    q=json.dumps(vectors[0].tolist()),
                    rows=json.dumps([v.tolist() for v in vectors[1:]]),
                ),
            )
            return [
                max(a, float(b)) if b and b >= 0.92 else a
                for a, b in zip(lexical, distances)
            ]
    except Exception:
        return lexical


async def candidates(db, u, chat, ref=None):
    d = chat.draft
    if not d.get("category") or d.get("missing") or chat.pack != await current(db):
        return []
    cat, _ = await mapping(db, chat.pack, d)
    if policy(cat, d) in ("RESTRICTED", "MOCK_ONLY") or cat.code == "other":
        return []
    require(not await db.scalar(select(Case.id).where(Case.chat == chat.id)), 409)
    stmt = select(Case).where(
        Case.pack == chat.pack,
        Case.category == cat.id,
        ~Case.restricted,
        Case.created >= now() - timedelta(hours=48),
        Case.owner != u.id,
        Case.state.notin_(["RESOLVED", "CLOSED"]),
        ~Case.id.in_(select(Support.ref).where(Support.owner == u.id)),
        (Case.incident.is_(None) | Case.id.in_(select(Incident.anchor))),
    )
    if ref:
        stmt = stmt.where(Case.id == ref).with_for_update()
    rows = list(await db.scalars(stmt.order_by(Case.created.desc()).limit(30)))
    ranked = sorted(
        zip(await scores(db, d["description"], rows), rows),
        key=lambda p: p[0],
        reverse=True,
    )
    return [c for score, c in ranked if score >= 0.72]


@router.get("/intake/sessions/{id}/matches")
async def match(id: str, db=DB, u=AUTH):
    chat = await scoped_chat(db, u, id)
    rows = await candidates(db, u, chat)
    if not rows:
        return None
    c = rows[0]
    count = 1 + await db.scalar(
        select(func.count()).select_from(Support).where(Support.ref == c.id)
    )
    return dict(
        ref=c.id,
        count=count if count >= 3 else None,
        version=chat.version,
        created=utc(c.created),
    )


class Join(Confirm):
    ref: str = Field(pattern=r"^CR-[A-F0-9]{16}$")


@router.post("/intake/sessions/{id}/join")
async def join(id: str, body: Join, db=DB, u=AUTH):
    chat = await scoped_chat(db, u, id, finalize=True)
    require(chat.version == body.version, 409)
    prior = await db.scalar(select(Support).where(Support.chat == id))
    if prior:
        require(prior.ref == body.ref, 409)
        return dict(ref=prior.ref)
    rows = await candidates(db, u, chat, body.ref)
    require(rows, 409, "Match unavailable. Refresh your draft.")
    c = rows[0]
    if not c.incident:
        incident = Incident(
            id=uid(), anchor=c.id, zone=c.details["zone"], service=c.details["category"]
        )
        db.add(incident)
        await db.flush()
        c.incident = incident.id
    db.add(Support(ref=c.id, owner=u.id, chat=id))
    try:
        await db.flush()
    except IntegrityError:
        raise HTTPException(409, "Already joined") from None
    audit(db, c, u.id, "joined")
    await emit(db, chat, "following", dict(ref=c.id, state=c.state))
    return dict(ref=c.id)


@router.get("/following")
async def following(db=DB, u=AUTH):
    return [
        dict(
            ref=c.id,
            state=c.state,
            zone=c.details["zone"],
            category=c.details["category"],
        )
        for c in await db.scalars(
            select(Case)
            .join(Support)
            .where(Support.owner == u.id, ~Case.restricted)
            .order_by(Support.created.desc())
        )
    ]


class Estimate(Confirm):
    target: datetime


@router.post("/officer/{ref}/eta")
async def set_eta(ref: str, body: Estimate, db=DB, u=AUTH):
    c, _ = await authorized(db, u, ref)
    require(
        c.state == "IN_PROGRESS"
        and body.version == c.version
        and not await find(db, c, "officer_eta"),
        409,
    )
    require(
        body.target.tzinfo and utc(body.target) > now(),
        422,
        "Select a future completion time",
    )
    c.version += 1
    await record(db, c, "officer_eta", dict(target=utc(body.target).isoformat()), u.id)
    return view(c)


class Finish(Confirm):
    photo: str = Field(default="", max_length=7000000)


def sanitize(data):
    try:
        raw = base64.b64decode(data, validate=True)
        if len(raw) > 5000000:
            raise ValueError
        with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG"]) as image:
            if image.width * image.height > 12000000:
                raise ValueError
            buf = io.BytesIO()
            image.convert("RGB").save(buf, "JPEG", quality=85)
            return buf.getvalue()
    except Exception:
        require(False, 422, "Invalid completion photo")


@router.post("/officer/{ref}/complete")
async def complete(ref: str, body: Finish, db=DB, u=AUTH):
    c, cat = await authorized(db, u, ref)
    require(c.state == "IN_PROGRESS" and body.version == c.version, 409)
    if not body.photo:
        await reopen(db, c, cat, "missing proof", u.id)
        return view(c)
    require(len(body.photo) <= 6666668, 413)
    jpeg = await asyncio.to_thread(sanitize, body.photo)
    digest = hashlib.sha256(jpeg).hexdigest()
    before = await db.scalars(
        select(Upload).where(Upload.chat == c.chat, Upload.complete)
    )
    require(
        all(jpeg != unseal(row.encrypted, c.chat + row.digest) for row in before),
        422,
        "Use a new after photo",
    )
    require(
        not await db.scalar(
            select(Completion.id).where(
                Completion.ref == ref, Completion.digest == digest
            )
        ),
        422,
        "Photo already used",
    )
    db.add(
        Completion(
            ref=ref,
            episode=c.episode,
            encrypted=seal(jpeg, f"{ref}:{c.episode}"),
            digest=digest,
        )
    )
    await record(db, c, "after_photo", dict(episode=c.episode), u.id)
    await status(db, c, "RESOLVED", u.id)
    return view(c)


@router.get("/grievances/{ref}/proof")
async def proof(ref: str, db=DB, u=AUTH):
    c = (
        await owned(db, u, ref)
        if u.role == "citizen"
        else (await authorized(db, u, ref))[0]
    )
    after = await db.scalar(
        select(Completion).where(Completion.ref == ref, Completion.episode == c.episode)
    )
    before = await db.scalar(
        select(Upload)
        .where(Upload.chat == c.chat, Upload.complete)
        .order_by(Upload.created)
    )
    audit(db, c, u.id, "proof accessed")
    return dict(
        before=base64.b64encode(
            unseal(before.encrypted, c.chat + before.digest)
        ).decode()
        if before
        else None,
        after=base64.b64encode(unseal(after.encrypted, f"{ref}:{c.episode}")).decode()
        if after
        else None,
    )


STAGES = {
    "confirmed": "Submitted",
    "TRIAGED": "Triaged",
    "HUMAN_REVIEW": "Manual review",
    "ASSIGNED": "Assigned",
    "review accepted": "Work started",
    "work_order": "Work order",
    "eta": "SLA target",
    "officer_eta": "Estimated completion",
    "IN_PROGRESS": "Work started",
    "RESOLVED": "Awaiting citizen confirmation",
    "CLOSED": "Citizen confirmed",
    "REOPENED": "Reopened",
    "breach": "SLA overdue",
}


@router.get("/public/timeline/{ref}")
async def timeline(ref: str, db=DB):
    c = await db.get(Case, ref)
    require(c and not c.restricted, 404)
    cat, dept = await mapping(db, c.pack, c.details)
    require(not cat.hidden and not cat.sensitive, 404)
    rows = await db.execute(
        select(Audit, User.role)
        .outerjoin(User, User.id == Audit.actor)
        .where(Audit.ref == ref)
        .order_by(Audit.created, Audit.id)
    )
    return [
        dict(
            stage=STAGES[a.decision["reason"]],
            role=role or "system",
            department=dept.code,
            at=utc(a.created),
            audit=a.id,
            target=a.decision.get("target"),
        )
        for a, role in rows
        if a.decision.get("reason") in STAGES
    ]
