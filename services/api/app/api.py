import json
import os
from asyncio import to_thread
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends
from fastapi.security import HTTPBearer
from pydantic import Field
from sqlalchemy import select

from .db import (
    Action,
    Case,
    Category,
    Chat,
    Department,
    User,
    Vault,
    database,
    now,
    utc,
)
from .domain import (
    Confirm,
    Draft,
    Input,
    audit,
    can_review,
    current,
    edit,
    emit,
    mapping,
    owned,
    require,
    scoped_chat,
    submit,
    view,
)
from .privacy import unseal

router = APIRouter(prefix="/api/v1")
DB = Depends(database, scope="function")


class Login(Input):
    account: str = Field(max_length=64)
    password: str = Field(max_length=200)


def key():
    secret = os.environ["JWT_KEY"]
    require(len(secret) >= 32, 503)
    return secret


@router.post("/auth")
async def login(body: Login, db=DB):
    user = await db.get(User, body.account)
    try:
        require(
            user
            and await to_thread(PasswordHasher().verify, user.password, body.password),
            401,
        )
    except VerificationError:
        require(False, 401)
    return dict(
        account=user.id,
        role=user.role,
        token=jwt.encode(
            dict(sub=user.id, exp=now() + timedelta(hours=1), aud="civic"),
            key(),
            algorithm="HS256",
        ),
    )


async def actor(auth=Depends(HTTPBearer()), db=DB):
    try:
        sub = jwt.decode(
            auth.credentials,
            key(),
            algorithms=["HS256"],
            audience="civic",
            options={"require": ["sub", "exp"]},
        )["sub"]
    except jwt.InvalidTokenError:
        require(False, 401)
    u = await db.get(User, sub)
    require(u, 401)
    return u


AUTH = Depends(actor, scope="function")


@router.get("/catalog")
async def catalog(db=DB, u=AUTH):
    pack = await current(db)
    rows = (
        await db.execute(
            select(Category, Department).join(Department).where(Department.pack == pack)
        )
    ).all()
    return dict(
        pack=pack,
        items=[
            dict(
                code=c.code,
                zone=d.zone,
                department=d.code,
                hours=c.hours,
                label=(c.policy_data or {}).get("subcategory", c.code),
            )
            for c, d in rows
        ],
    )


@router.post("/intake/sessions")
async def start(db=DB, u=AUTH):
    require(u.role == "citizen")
    chat = Chat(owner=u.id, pack=await current(db))
    db.add(chat)
    await db.flush()
    return {"chat": chat.id}


@router.put("/intake/sessions/{id}/draft")
async def draft(id: str, body: Draft, db=DB, u=AUTH):
    return await edit(db, u, await scoped_chat(db, u, id), body)


@router.post("/intake/sessions/{id}/confirm")
async def confirm(id: str, body: Confirm, db=DB, u=AUTH):
    await db.get(User, u.id, with_for_update={"key_share": True})
    return await submit(db, u, await scoped_chat(db, u, id), body)


@router.get("/grievances")
async def mine(db=DB, u=AUTH):
    return [
        view(c)
        for c in await db.scalars(
            select(Case)
            .where(Case.owner == u.id)
            .order_by(Case.created.desc())
            .limit(100)
        )
    ]


@router.get("/grievances/{ref}")
async def track(ref: str, db=DB, u=AUTH):
    c = await owned(db, u, ref)
    return dict(
        **view(c),
        actions=[
            dict(kind=a.kind, at=utc(a.created), id=a.id)
            for a in await db.scalars(
                select(Action).where(Action.ref == ref).order_by(Action.created)
            )
        ],
    )


@router.get("/officer/queue")
async def queue(db=DB, u=AUTH):
    require(u.role in ("officer", "reviewer", "supervisor"))
    rows = await db.execute(
        select(Case, Department)
        .join(Category, Case.category == Category.id)
        .join(Department, Category.department == Department.id)
        .where(
            Department.zone == u.zone,
            Department.code == u.dept,
            Department.pack == await current(db),
        )
    )
    rows = rows.all()
    permitted = [c.id for c, d in rows if can_review(u, c, d)]
    info = {}
    for a in await db.scalars(
        select(Action).where(Action.ref.in_(permitted)).order_by(Action.created)
    ):
        data = info.setdefault(a.ref, {})
        if a.kind == "analysis":
            syn = a.payload.get("synthesis") or {}
            data.update(
                reason=a.payload["decision"],
                evidence=a.payload.get("retrieval", {})
                .get("value", {})
                .get("evidence", []),
                summary=syn.get("summary"),
                next_step=syn.get("next_step"),
                **a.payload.get("impact", {}).get("value", {}),
            )
        if a.kind == "possible_duplicate":
            data["duplicate"] = a.payload
        data["last_action"] = a.kind
    return [
        dict(
            **view(c),
            **info.get(c.id, {}),
            restricted=c.restricted,
            description=c.details["description"],
            confidence=c.details["confidence"],
            incident=c.incident,
        )
        for c, d in rows
        if can_review(u, c, d)
    ]


async def authorized(db, u, ref):
    c = await db.get(Case, ref, with_for_update=True)
    require(c and c.pack == await current(db), 409)
    cat, dept = await mapping(db, c.pack, c.details)
    require(can_review(u, c, dept))
    return c, cat


@router.post("/officer/{ref}/unmask")
async def reveal(ref: str, db=DB, u=AUTH):
    c, cat = await authorized(db, u, ref)
    chat = await db.get(Chat, c.chat)
    require(u.role == "reviewer" and chat.vault and not cat.hidden)
    v = await db.get(Vault, chat.vault)
    require(v and utc(v.expires) > now())
    audit(db, c, u.id, "vault accessed")
    return json.loads(unseal(v.encrypted, chat.id))


@router.post("/officer/{ref}/review")
async def review(ref: str, body: Confirm, db=DB, u=AUTH):
    c, _ = await authorized(db, u, ref)
    require(
        c.version == body.version
        and c.state in ("ASSIGNED", "HUMAN_REVIEW", "REOPENED"),
        409,
    )
    c.state = "IN_PROGRESS"
    c.version += 1
    audit(db, c, u.id, "review accepted")
    await emit(db, await db.get(Chat, c.chat), "status", view(c), c.trace)
    return view(c)
