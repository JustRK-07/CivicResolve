import hashlib
import json
from datetime import timedelta
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, update

from . import i18n
from .db import (
    Audit,
    Case,
    Category,
    Chat,
    Current,
    Department,
    Event,
    Operation,
    Outbox,
    Support,
    Vault,
    now,
    uid,
    utc,
)
from .lexicon import suggest
from .privacy import mask, seal


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Draft(Input):
    description: str = Field(min_length=2, max_length=2000)
    category: str = Field(max_length=64)
    zone: str = Field(max_length=64)
    urgency: Literal["low", "normal", "high", "unknown"]
    affected: int | None = Field(default=None, ge=1, le=1000000)
    version: int = Field(ge=0)
    consent: bool = False


class Confirm(Input):
    version: int = Field(gt=0)
    operation: UUID
    confirm: Literal[True]


class RateLimited(Exception):
    """Structured 429 raised by database-enforced flood controls."""

    detail = "Message limit reached. Wait before sending another message."

    def __init__(
        self,
        code: str,
        retry_after: int,
        *,
        actor=None,
        ref=None,
        trace=None,
        decision=None,
        window: int = 60,
    ):
        super().__init__(code)
        self.code = code
        self.retry_after = max(1, int(retry_after))
        self.actor = actor
        self.ref = ref
        self.trace = trace
        self.decision = decision
        self.window = max(1, int(window))


def require(ok, code=403, reason="not allowed"):
    if not ok:
        raise HTTPException(code, reason)


async def current(db):
    return (
        await db.get(Current, 1, with_for_update={"read": True}, populate_existing=True)
    ).pack


async def mapping(db, pack, data):
    row = (
        await db.execute(
            select(Category, Department)
            .join(Department)
            .where(
                Department.pack == pack,
                Department.zone == data["zone"],
                Category.code == data["category"],
            )
        )
    ).first()
    require(row, 409, "unmapped category or location")
    return row


def policy(cat, d, verified=False):
    if cat.hidden or cat.sensitive or d.get("risk", True):
        return "RESTRICTED"
    if (
        d["urgency"] in ("high", "unknown")
        or not d.get("affected")
        or cat.code == "other"
        or (cat.policy_data and d.get("confidence", 0) < 0.9)
    ):
        return "MANUAL"
    if (
        cat.eligible
        and cat.code in ("receipt", "C028")
        and d.get("confidence", 0) >= 0.9
    ):
        return "RESOLVE" if verified else "MOCK_ONLY"
    return "ASSIGN"


async def scoped_chat(db, u, id, *, finalize=False):
    require(u.role == "citizen")
    # A join and a submission consume the same draft but write different tables.
    # SQLite ignores FOR UPDATE. Acquire its writer lock before checking either.
    if finalize and db.bind.dialect.name == "sqlite":
        await db.execute(
            update(Chat)
            .where(Chat.id == id, Chat.owner == u.id)
            .values(version=Chat.version)
        )
    c = await db.get(Chat, id, with_for_update={"key_share": True})
    require(c and c.owner == u.id, 404)
    return c


async def owned(db, u, ref):
    c = await db.get(Case, ref, with_for_update=True)
    require(c and c.owner == u.id and u.role == "citizen", 404)
    return c


def can_review(u, c, dept):
    return (
        u.role
        in (("reviewer",) if c.restricted else ("officer", "supervisor", "reviewer"))
        and u.dept == dept.code
        and u.zone == dept.zone
    )


async def emit(db, chat, kind, payload, trace=None):
    # Serialize sequence allocation through commit to avoid replay gaps.
    if db.bind.dialect.name == "postgresql":
        from sqlalchemy import text

        await db.execute(
            text("select pg_advisory_xact_lock(7411, hashtext(:owner))"),
            {"owner": chat.owner},
        )
    db.add(
        Event(
            chat=chat.id,
            owner=chat.owner,
            kind=kind,
            payload=payload,
            trace=trace or chat.id,
        )
    )


async def broadcast(db, kind, payload, trace=None):
    # Ownerless event (owner/chat NULL) replayed to every authenticated cursor;
    # used for region-wide advisory updates that are not tied to one session.
    if db.bind.dialect.name == "postgresql":
        from sqlalchemy import text

        await db.execute(text("select pg_advisory_xact_lock(7411, 0)"))
    db.add(
        Event(chat=None, owner=None, kind=kind, payload=payload, trace=trace or uid())
    )


def audit(db, c, actor, reason, **fields):
    db.add(
        Audit(
            actor=actor,
            ref=c.id,
            trace=c.trace,
            decision=dict(
                episode=c.episode,
                rule=c.pack,
                state=c.state,
                version=c.version,
                reason=reason,
                model=fields.pop(
                    "model", "policy-v1" if actor == "AI_SYSTEM" else "human-v1"
                ),
                confidence=fields.pop("confidence", None),
                evidence=fields.pop("evidence", []),
                **fields,
            ),
        )
    )


def view(c):
    return dict(
        ref=c.id,
        chat=c.chat,
        category=c.details["category"],
        zone=c.details["zone"],
        state=c.state,
        version=c.version,
        deadline=utc(c.deadline).isoformat() if c.deadline else None,
        episode=c.episode,
        trace=c.trace,
        restricted=c.restricted,
    )


def snapshot(chat):
    return dict(chat=chat.id, version=chat.version, pack=chat.pack, draft=chat.draft)


async def edit(db, u, chat, d):
    require(
        chat.version == d.version
        and not await db.scalar(select(Support.id).where(Support.chat == chat.id))
        and not await db.scalar(select(Case).where(Case.chat == chat.id)),
        409,
        "draft changed",
    )
    pack = await current(db)
    data = d.model_dump(exclude={"version", "consent"})
    cat, _ = await mapping(db, pack, data)
    protected = mask(d.description)
    exact = protected.text.lower().strip(" .।") in {
        "get digital receipt",
        "digital receipt",
        "पावती",
        "रसीद",
    }
    # A change of category must not remove an earlier restriction.
    hints = set(filter(None, [chat.draft.get("category"), suggest(protected.text)]))
    flagged = await db.scalar(
        select(Category.id)
        .join(Department)
        .where(
            Department.pack == pack,
            Category.code.in_(hints),
            Category.sensitive | Category.hidden,
        )
        .limit(1)
    )
    data.update(
        description=protected.text,
        risk=protected.risky
        or bool(chat.draft.get("risk"))
        or bool(flagged)
        or cat.hidden
        or cat.sensitive,
        entities=list(protected.entities) or chat.draft.get("entities", []),
        confidence=1.0
        if (exact and cat.code == "receipt")
        or (
            cat.policy_data
            and suggest(protected.text) == cat.code
            and (
                cat.code != "C028"
                or protected.text.lower().strip(" .")
                in {"complaint routed to wrong department", "wrong department"}
            )
        )
        else 0.0,
    )
    if d.consent and protected.entities and not cat.hidden:
        v = Vault(
            owner=u.id,
            encrypted=seal(json.dumps(protected.entities).encode(), chat.id),
            expires=now() + timedelta(days=7),
        )
        db.add(v)
        await db.flush()
        chat.vault = v.id
    else:
        chat.vault = None
    chat.version += 1
    chat.pack = pack
    data["lang"] = chat.draft.get("lang") or i18n.detect_lang(protected.text)
    chat.draft = data
    db.add(
        Audit(
            actor=u.id,
            trace=chat.id,
            decision=dict(
                reason="draft saved",
                rule=pack,
                version=chat.version,
                outcome="Ready for confirmation",
            ),
        )
    )
    await emit(db, chat, "draft", snapshot(chat))
    return snapshot(chat)


def fingerprint(payload):
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, default=str).encode()
    ).hexdigest()


async def previous(db, u, key, fp):
    op = await db.scalar(
        select(Operation).where(Operation.owner == u.id, Operation.key == str(key))
    )
    if op:
        require(op.fingerprint == fp, 409, "operation reused")
    return op.receipt if op else None


async def submit(db, u, chat, d, sync_fp=None):
    fp = sync_fp or fingerprint([chat.id, d.version])
    if receipt := await previous(db, u, d.operation, fp):
        return receipt
    require(
        d.confirm is True
        and chat.version == d.version
        and chat.pack == await current(db)
        and not chat.draft.get("missing")
        and not await db.scalar(select(Support.id).where(Support.chat == chat.id))
        and not await db.scalar(select(Case.id).where(Case.chat == chat.id)),
        409,
        "preview again",
    )
    cat, _ = await mapping(db, chat.pack, chat.draft)
    rule = policy(cat, chat.draft)
    c = Case(
        id="CR-" + uid().replace("-", "")[:16].upper(),
        chat=chat.id,
        owner=u.id,
        pack=chat.pack,
        category=cat.id,
        state="HUMAN_REVIEW" if rule in ("RESTRICTED", "MANUAL") else "SUBMITTED",
        restricted=rule == "RESTRICTED",
        details=chat.draft,
        deadline=now() + timedelta(hours=cat.hours),
    )
    db.add(c)
    await db.flush()
    receipt = view(c)
    db.add(Operation(owner=u.id, key=str(d.operation), fingerprint=fp, receipt=receipt))
    db.add(Outbox(ref=c.id, key=c.id, kind="triage", version=1))
    intake = await db.scalar(
        select(Audit).where(Audit.trace == chat.id).order_by(Audit.seq.desc()).limit(1)
    )
    audit(
        db,
        c,
        u.id,
        "confirmed",
        intake=chat.id,
        intake_head=intake.checksum if intake else None,
    )
    audit(db, c, "AI_SYSTEM", rule)
    await emit(db, chat, "confirmation", receipt, c.trace)
    lang = chat.draft.get("lang", "en")
    await emit(
        db,
        chat,
        "message.delta",
        dict(text=i18n.t("received", lang, ref=c.id), lang=lang, mode="confirmation"),
        c.trace,
    )
    return receipt
