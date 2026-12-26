"""Masked two-way officer-citizen case thread and citizen-consented callback vault.

All message bodies pass through local PII masking before persistence or event replay.
Restricted and identity-hiding categories allow ONLY the anonymous masked thread with
a scoped reviewer — callback requests and contact sharing are strictly denied (403).
External notifications (SMS/WhatsApp/email) remain simulated as `mock_notify` actions.
"""

import json
import re
from datetime import timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from .api import AUTH, DB, authorized
from .db import (
    Action,
    Audit,
    CaseCallback,
    CaseMessage,
    Chat,
    Operation,
    now,
    uid,
    utc,
)
from .domain import (
    Input,
    emit,
    fingerprint,
    mapping,
    owned,
    previous,
    require,
)
from .privacy import mask, seal, unseal

router = APIRouter(prefix="/api/v1")


class ThreadMessage(Input):
    text: str = Field(min_length=2, max_length=2000)
    operation: UUID


class CallbackRequest(Input):
    note: str = Field(default="", max_length=500)
    operation: UUID


class CallbackConsent(Input):
    contact: str = Field(min_length=7, max_length=120)
    consent: Literal[True]
    operation: UUID


class CallbackRevoke(Input):
    operation: UUID


def _record_audit(db, c, actor_id, reason, **fields):
    row = Audit(
        id=uid(),
        actor=actor_id,
        ref=c.id,
        trace=c.trace,
        decision=dict(
            rule=c.pack,
            state=c.state,
            version=c.version,
            reason=reason,
            model="human-thread",
            confidence=None,
            evidence=[],
            **fields,
        ),
    )
    db.add(row)
    return row.id


async def _save_operation(db, u, operation, fp, receipt):
    # SQLite has no row locks: a concurrent duplicate operation UUID surfaces
    # as a unique-constraint race at flush. Translate it to a recoverable 409
    # (the transaction rolls back message/audit/mock_notify writes with it).
    db.add(Operation(owner=u.id, key=str(operation), fingerprint=fp, receipt=receipt))
    try:
        await db.flush()
    except IntegrityError:
        raise HTTPException(409, "conflict, retry") from None


def _mock_notify(db, c, target, message_id, kind):
    db.add(
        Action(
            id=uid(),
            ref=c.id,
            kind="mock_notify",
            key=f"{c.id}:notify:{message_id}",
            payload=dict(
                channel="in_app_mock",
                target=target,
                event=kind,
                message=message_id,
                delivered=False,
                simulated=True,
            ),
        )
    )


async def _callback_state(db, c, cat):
    if cat.hidden or c.restricted:
        return False, "unavailable", None
    cb = await db.scalar(select(CaseCallback).where(CaseCallback.ref == c.id))
    if cb:
        if utc(cb.expires) > now():
            return True, "shared", utc(cb.expires).isoformat()
        recent = await db.scalar(
            select(CaseMessage.kind)
            .where(
                CaseMessage.ref == c.id,
                CaseMessage.kind.in_(("callback_request", "callback_revoked")),
                CaseMessage.created > cb.expires,
            )
            .order_by(CaseMessage.created.desc(), CaseMessage.id.desc())
            .limit(1)
        )
        if recent == "callback_request":
            return True, "requested", None
        return True, "expired", None
    # No active row: the latest request/revoke message decides whether the
    # citizen should see a pending consent form again after revoking.
    latest = await db.scalar(
        select(CaseMessage.kind)
        .where(
            CaseMessage.ref == c.id,
            CaseMessage.kind.in_(("callback_request", "callback_revoked")),
        )
        .order_by(CaseMessage.created.desc(), CaseMessage.id.desc())
        .limit(1)
    )
    return True, ("requested" if latest == "callback_request" else "none"), None


async def _list_thread(db, c, cat, viewer_is_staff=False):
    rows = await db.scalars(
        select(CaseMessage)
        .where(CaseMessage.ref == c.id)
        .order_by(CaseMessage.created.asc(), CaseMessage.id.asc())
        .limit(200)
    )
    allowed, cb_state, cb_expires = await _callback_state(db, c, cat)
    return dict(
        ref=c.id,
        restricted=c.restricted,
        callback_allowed=allowed,
        callback_state=cb_state,
        callback_expires=cb_expires,
        messages=[
            dict(
                id=m.id,
                sender=m.sender,
                kind=m.kind,
                body=m.body,
                at=utc(m.created).isoformat(),
                audit=m.audit_id,
                mine=(m.sender != "citizen")
                if viewer_is_staff
                else (m.sender == "citizen"),
            )
            for m in rows
        ],
    )


def _msg_view(m, mine):
    return dict(
        id=m.id,
        sender=m.sender,
        kind=m.kind,
        body=m.body,
        at=utc(m.created).isoformat(),
        audit=m.audit_id,
        mine=mine,
    )


@router.get("/officer/{ref}/messages")
async def staff_thread(ref: str, db=DB, u=AUTH):
    c, cat = await authorized(db, u, ref)
    return await _list_thread(db, c, cat, viewer_is_staff=True)


@router.get("/grievances/{ref}/messages")
async def citizen_thread(ref: str, db=DB, u=AUTH):
    c = await owned(db, u, ref)
    cat, _ = await mapping(db, c.pack, c.details)
    return await _list_thread(db, c, cat, viewer_is_staff=False)


@router.post("/officer/{ref}/messages")
async def staff_send(ref: str, body: ThreadMessage, db=DB, u=AUTH):
    c, _ = await authorized(db, u, ref)
    fp = fingerprint(["staff_msg", ref, body.text])
    if saved := await previous(db, u, body.operation, fp):
        return saved
    masked = mask(body.text)
    audit_id = _record_audit(
        db, c, u.id, "officer message sent", masked_entities=len(masked.entities)
    )
    msg = CaseMessage(
        id=uid(),
        ref=c.id,
        actor=u.id,
        sender=u.role,
        kind="message",
        body=masked.text,
        audit_id=audit_id,
    )
    db.add(msg)
    await db.flush()
    _mock_notify(db, c, "citizen", msg.id, "case_message")
    await emit(
        db,
        await db.get(Chat, c.chat),
        "case.message",
        dict(ref=c.id, id=msg.id, sender=u.role, text=masked.text, kind="message"),
        c.trace,
    )
    receipt = _msg_view(msg, mine=True)
    await _save_operation(db, u, body.operation, fp, receipt)
    return receipt


@router.post("/grievances/{ref}/messages")
async def citizen_send(ref: str, body: ThreadMessage, db=DB, u=AUTH):
    c = await owned(db, u, ref)
    fp = fingerprint(["citizen_msg", ref, body.text])
    if saved := await previous(db, u, body.operation, fp):
        return saved
    _, dept = await mapping(db, c.pack, c.details)
    masked = mask(body.text)
    audit_id = _record_audit(
        db, c, u.id, "citizen reply sent", masked_entities=len(masked.entities)
    )
    msg = CaseMessage(
        id=uid(),
        ref=c.id,
        actor=u.id,
        sender="citizen",
        kind="message",
        body=masked.text,
        audit_id=audit_id,
    )
    db.add(msg)
    await db.flush()
    _mock_notify(db, c, dept.code, msg.id, "case_message")
    await emit(
        db,
        await db.get(Chat, c.chat),
        "case.message",
        dict(ref=c.id, id=msg.id, sender="citizen", text=masked.text, kind="message"),
        c.trace,
    )
    receipt = _msg_view(msg, mine=True)
    await _save_operation(db, u, body.operation, fp, receipt)
    return receipt


@router.post("/officer/{ref}/callback-request")
async def request_callback(ref: str, body: CallbackRequest, db=DB, u=AUTH):
    c, cat = await authorized(db, u, ref)
    require(
        not cat.hidden and not c.restricted,
        403,
        "callback unavailable for protected cases",
    )
    fp = fingerprint(["callback_req", ref, body.note])
    if saved := await previous(db, u, body.operation, fp):
        return saved
    note_text = (
        mask(body.note).text
        if body.note.strip()
        else "Officer requested a consented callback number for this case."
    )
    audit_id = _record_audit(db, c, u.id, "callback requested")
    msg = CaseMessage(
        id=uid(),
        ref=c.id,
        actor=u.id,
        sender=u.role,
        kind="callback_request",
        body=note_text,
        audit_id=audit_id,
    )
    db.add(msg)
    await db.flush()
    _mock_notify(db, c, "citizen", msg.id, "callback_request")
    await emit(
        db,
        await db.get(Chat, c.chat),
        "case.callback_request",
        dict(ref=c.id, id=msg.id, sender=u.role, text=note_text),
        c.trace,
    )
    receipt = _msg_view(msg, mine=True)
    await _save_operation(db, u, body.operation, fp, receipt)
    return receipt


@router.post("/grievances/{ref}/callback-consent")
async def share_callback(ref: str, body: CallbackConsent, db=DB, u=AUTH):
    c = await owned(db, u, ref)
    cat, dept = await mapping(db, c.pack, c.details)
    require(
        not cat.hidden and not c.restricted,
        403,
        "callback unavailable for protected cases",
    )
    fp = fingerprint(["callback_consent", ref, body.contact])
    if saved := await previous(db, u, body.operation, fp):
        return saved
    requested = await db.scalar(
        select(CaseMessage.id)
        .where(CaseMessage.ref == c.id, CaseMessage.kind == "callback_request")
        .limit(1)
    )
    require(requested, 409, "no callback requested")
    contact = re.sub(r"[\x00-\x1f\x7f]", "", body.contact).strip()
    digits = re.sub(r"\D", "", contact)
    require(
        len(digits) >= 7 or bool(re.fullmatch(r"[\w.+-]+@[\w.-]+\.\w+", contact)),
        422,
        "invalid phone or email",
    )
    expires = now() + timedelta(days=7)
    encrypted = seal(
        json.dumps(dict(contact=contact, consented_at=now().isoformat())).encode(),
        c.id + ":callback",
    )
    existing = await db.scalar(select(CaseCallback).where(CaseCallback.ref == c.id))
    if existing:
        existing.encrypted = encrypted
        existing.expires = expires
    else:
        db.add(CaseCallback(ref=c.id, owner=u.id, encrypted=encrypted, expires=expires))
    notice = "Citizen shared encrypted callback contact for this case (7-day expiry)."
    audit_id = _record_audit(db, c, u.id, "callback contact shared")
    msg = CaseMessage(
        id=uid(),
        ref=c.id,
        actor=u.id,
        sender="citizen",
        kind="callback_shared",
        body=notice,
        audit_id=audit_id,
    )
    db.add(msg)
    await db.flush()
    _mock_notify(db, c, dept.code, msg.id, "callback_shared")
    await emit(
        db,
        await db.get(Chat, c.chat),
        "case.callback_shared",
        dict(ref=c.id, id=msg.id, expires=expires.isoformat()),
        c.trace,
    )
    receipt = dict(shared=True, expires=expires.isoformat(), message=msg.id)
    await _save_operation(db, u, body.operation, fp, receipt)
    return receipt


@router.post("/grievances/{ref}/callback-revoke")
async def revoke_callback(ref: str, body: CallbackRevoke, db=DB, u=AUTH):
    c = await owned(db, u, ref)
    cat, _ = await mapping(db, c.pack, c.details)
    require(
        not cat.hidden and not c.restricted,
        403,
        "callback unavailable for protected cases",
    )
    fp = fingerprint(["callback_revoke", ref])
    if saved := await previous(db, u, body.operation, fp):
        return saved
    await db.execute(delete(CaseCallback).where(CaseCallback.ref == c.id))
    audit_id = _record_audit(db, c, u.id, "callback contact revoked")
    msg = CaseMessage(
        id=uid(),
        ref=c.id,
        actor=u.id,
        sender="citizen",
        kind="callback_revoked",
        body="Citizen revoked shared callback contact.",
        audit_id=audit_id,
    )
    db.add(msg)
    await db.flush()
    await emit(
        db,
        await db.get(Chat, c.chat),
        "case.callback_revoked",
        dict(ref=c.id, id=msg.id),
        c.trace,
    )
    receipt = dict(shared=False, message=msg.id)
    await _save_operation(db, u, body.operation, fp, receipt)
    return receipt


@router.post("/officer/{ref}/callback-contact")
async def view_callback(ref: str, db=DB, u=AUTH):
    c, cat = await authorized(db, u, ref)
    require(
        not cat.hidden and not c.restricted,
        403,
        "callback unavailable for protected cases",
    )
    cb = await db.scalar(select(CaseCallback).where(CaseCallback.ref == c.id))
    require(cb and utc(cb.expires) > now(), 404, "no active consented contact")
    _record_audit(db, c, u.id, "callback contact accessed")
    data = json.loads(unseal(cb.encrypted, c.id + ":callback"))
    return dict(
        contact=data["contact"],
        consented_at=data["consented_at"],
        expires=utc(cb.expires).isoformat(),
        verified_consent=True,
    )
