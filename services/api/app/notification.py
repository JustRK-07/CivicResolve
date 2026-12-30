"""Consent-gated, privacy-safe email and SMS notification delivery."""

import hashlib
import hmac
import json
import os
import secrets
import smtplib
import ssl
from asyncio import to_thread
from datetime import timedelta
from email.message import EmailMessage

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import select

from .api import AUTH, DB
from .db import (
    Case,
    Category,
    NotificationDelivery,
    NotificationOutbox,
    NotificationPreference,
    now,
    sessions,
    utc,
)
from .domain import require
from .privacy import seal, unseal

router = APIRouter(prefix="/api/v1/notifications")


class PreferencesInput(BaseModel):
    email: str = Field(default="", max_length=254)
    phone: str = Field(default="", max_length=32)
    email_opt_in: bool = False
    sms_opt_in: bool = False


class VerifyInput(BaseModel):
    channel: str = Field(pattern="^(email|sms)$")


class ConfirmInput(BaseModel):
    channel: str = Field(pattern="^(email|sms)$")
    code: str = Field(min_length=6, max_length=12)


class ChannelOptOutInput(BaseModel):
    channel: str = Field(pattern="^(email|sms|all)$")


def _scope(owner, channel):
    return f"{owner}:notification:{channel}"


def _email_valid(value):
    return "@" in value and "." in value.rsplit("@", 1)[-1]


def _phone_valid(value):
    digits = "".join(c for c in value if c.isdigit())
    return value.startswith("+") and 8 <= len(digits) <= 15


async def _prefs(db, owner):
    pref = await db.get(NotificationPreference, owner)
    if not pref:
        pref = NotificationPreference(owner=owner)
        db.add(pref)
        await db.flush()
    return pref


@router.get("/preferences")
async def preferences(db=DB, u=AUTH):
    pref = await db.get(NotificationPreference, u.id)
    return {
        "email": bool(pref and pref.email_encrypted),
        "phone": bool(pref and pref.phone_encrypted),
        "email_opt_in": bool(pref and pref.email_opt_in),
        "sms_opt_in": bool(pref and pref.sms_opt_in),
        "email_verified": bool(pref and pref.email_verified),
        "sms_verified": bool(pref and pref.sms_verified),
    }


@router.put("/preferences")
async def update_preferences(body: PreferencesInput, db=DB, u=AUTH):
    pref = await _prefs(db, u.id)
    if body.email:
        require(_email_valid(body.email), 422, "invalid email")
        pref.email_encrypted = seal(body.email.encode(), _scope(u.id, "email"))
        pref.email_verified = False
    elif body.email_opt_in:
        require(pref.email_encrypted, 422, "email is required")
    if body.phone:
        require(_phone_valid(body.phone), 422, "invalid phone")
        pref.phone_encrypted = seal(body.phone.encode(), _scope(u.id, "sms"))
        pref.sms_verified = False
    elif body.sms_opt_in:
        require(pref.phone_encrypted, 422, "phone is required")
    pref.email_opt_in = body.email_opt_in
    pref.sms_opt_in = body.sms_opt_in
    return await preferences(db, u)


@router.post("/preferences/opt-out")
async def opt_out(body: ChannelOptOutInput, db=DB, u=AUTH):
    pref = await db.get(NotificationPreference, u.id)
    if not pref:
        return {"email_opt_in": False, "sms_opt_in": False}
    if body.channel in ("email", "all"):
        pref.email_opt_in = False
    if body.channel in ("sms", "all"):
        pref.sms_opt_in = False
    return await preferences(db, u)


async def _send_verification(channel, recipient, code):
    if channel == "email":
        await send_email(
            recipient, "CivicResolve verification", f"Verification code: {code}"
        )
    else:
        await send_sms(recipient, f"CivicResolve verification code: {code}")


@router.post("/preferences/verify/request")
async def request_verification(body: VerifyInput, db=DB, u=AUTH):
    pref = await _prefs(db, u.id)
    encrypted = (
        pref.email_encrypted if body.channel == "email" else pref.phone_encrypted
    )
    require(encrypted, 422, f"{body.channel} is required")
    recipient = unseal(encrypted, _scope(u.id, body.channel)).decode()
    code = f"{secrets.randbelow(900000) + 100000}"
    pref.verification_channel = body.channel
    pref.verification_code_hash = hashlib.sha256(code.encode()).hexdigest()
    pref.verification_expires = now() + timedelta(minutes=10)
    await db.flush()
    await _send_verification(body.channel, recipient, code)
    return {"sent": True, "expires_minutes": 10}


@router.post("/preferences/verify/confirm")
async def confirm_verification(body: ConfirmInput, db=DB, u=AUTH):
    pref = await _prefs(db, u.id)
    require(
        pref.verification_channel == body.channel
        and pref.verification_code_hash
        and pref.verification_expires
        and utc(pref.verification_expires) >= now(),
        409,
        "verification request expired",
    )
    require(
        hmac.compare_digest(
            pref.verification_code_hash, hashlib.sha256(body.code.encode()).hexdigest()
        ),
        401,
        "invalid verification code",
    )
    if body.channel == "email":
        pref.email_verified = True
    else:
        pref.sms_verified = True
    pref.verification_channel = pref.verification_code_hash = None
    pref.verification_expires = None
    return await preferences(db, u)


async def enqueue_notification(db, c, event):
    """Create a privacy-safe outbox row for opted-in public cases only."""
    if not c.category:
        return None
    cat = await db.get(Category, c.category)
    if c.restricted or not cat or cat.hidden or cat.sensitive:
        return None
    pref = await db.get(NotificationPreference, c.owner)
    if not pref:
        return None
    channels = []
    if pref.email_opt_in and pref.email_verified:
        channels.append("email")
    if pref.sms_opt_in and pref.sms_verified:
        channels.append("sms")
    if not channels:
        return None
    row = NotificationOutbox(
        owner=c.owner,
        ref=c.id,
        event=event,
        channels=channels,
        state="pending",
    )
    db.add(row)
    await db.flush()
    return row.id


async def send_email(recipient, subject, text):
    host = os.getenv("SMTP_HOST")
    sender = os.getenv("SMTP_FROM") or os.getenv("EMAIL_FROM")
    require(host and sender, 503, "email provider unavailable")
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = sender
    message["To"] = recipient
    message.set_content(text)

    def send():
        port = int(os.getenv("SMTP_PORT", "587"))
        cls = smtplib.SMTP_SSL if os.getenv("SMTP_SSL") == "1" else smtplib.SMTP
        with cls(host, port, timeout=10) as client:
            if os.getenv("SMTP_TLS", "1") == "1" and os.getenv("SMTP_SSL") != "1":
                client.starttls(context=ssl.create_default_context())
            user = os.getenv("SMTP_USER")
            password = os.getenv("SMTP_PASS") or os.getenv("SMTP_PASSWORD")
            if user:
                client.login(user, password or "")
            client.send_message(message)

    await to_thread(send)


async def send_sms(recipient, text):
    sid = os.getenv("TWILIO_ACCOUNT_SID")
    token = os.getenv("TWILIO_AUTH_TOKEN")
    sender = os.getenv("TWILIO_FROM")
    require(sid and token and sender, 503, "sms provider unavailable")
    import httpx

    async with httpx.AsyncClient(timeout=10, trust_env=False) as client:
        response = await client.post(
            f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
            auth=(sid, token),
            data={"From": sender, "To": recipient, "Body": text},
        )
    require(response.status_code < 300, 502, "sms provider rejected message")


async def _n8n(c, event, channels):
    url = os.getenv("NOTIFY_WEBHOOK_URL")
    if not url:
        return False
    body = {
        "event": event,
        "ref": c.id,
        "state": c.state,
        "channels": channels,
    }
    secret = os.getenv("NOTIFY_WEBHOOK_SECRET") or os.environ["JWT_KEY"]
    signature = (
        "sha256="
        + hmac.new(
            secret.encode(), json.dumps(body, sort_keys=True).encode(), hashlib.sha256
        ).hexdigest()
    )
    import httpx

    async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
        response = await client.post(
            url,
            headers={
                "Content-Type": "application/json",
                "X-Civic-Signature": signature,
            },
            json=body,
        )
    require(response.status_code < 300, 502, "n8n rejected notification")
    return True


async def deliver_notification(id):
    async with sessions.begin() as db:
        row = await db.get(NotificationOutbox, id, with_for_update=True)
        if not row or row.state in ("sent", "dead"):
            return
        c = await db.get(Case, row.ref)
        pref = await db.get(NotificationPreference, row.owner)
        cat = await db.get(Category, c.category) if c and c.category else None
        if (
            not c
            or c.owner != row.owner
            or not pref
            or c.restricted
            or not cat
            or cat.hidden
            or cat.sensitive
        ):
            row.state = "dead"
            return
        email = (
            unseal(pref.email_encrypted, _scope(row.owner, "email")).decode()
            if pref.email_opt_in and pref.email_verified and pref.email_encrypted
            else None
        )
        phone = (
            unseal(pref.phone_encrypted, _scope(row.owner, "sms")).decode()
            if pref.sms_opt_in and pref.sms_verified and pref.phone_encrypted
            else None
        )
        use_n8n = bool(os.getenv("NOTIFY_WEBHOOK_URL"))
        delivered = set(
            await db.scalars(
                select(NotificationDelivery.channel).where(
                    NotificationDelivery.outbox == row.id,
                    NotificationDelivery.status == "sent",
                )
            )
        )
        # Consent can be withdrawn while a job is pending. Never retry a
        # successful channel after only the other channel failed.
        allowed = {"email": email, "sms": phone}
        results = []
        for channel in row.channels:
            if not allowed.get(channel) or channel in delivered:
                continue
            provider = "n8n"
            status = "failed"
            detail = None
            try:
                if channel == "email":
                    if use_n8n:
                        await _n8n(c, row.event, ["email"])
                    else:
                        await send_email(
                            email,
                            "CivicResolve case update",
                            f"CivicResolve update for {c.id}. "
                            "Open the secure app to view details.",
                        )
                        provider = "smtp"
                elif channel == "sms":
                    if use_n8n:
                        await _n8n(c, row.event, ["sms"])
                    else:
                        await send_sms(
                            phone,
                            f"CivicResolve update for {c.id}. Open the secure app.",
                        )
                        provider = "twilio"
                status = "sent"
            except Exception as exc:
                detail = type(exc).__name__
            db.add(
                NotificationDelivery(
                    outbox=row.id,
                    owner=row.owner,
                    channel=channel,
                    status=status,
                    provider=provider,
                    detail=detail,
                )
            )
            try:
                from .telemetry import export_action

                await export_action(
                    trace=c.trace,
                    ref=c.id,
                    name="notification",
                    event=row.event,
                    outcome=status,
                    provider=provider,
                    detail=detail,
                )
            except Exception:
                pass
            results.append(status)
        row.attempts += 1
        if not results and not delivered:
            row.state = "dead"
        elif all(x == "sent" for x in results):
            row.state = "sent"
        elif row.attempts >= 5:
            row.state = "dead"
        else:
            row.state = "pending"
            row.due = now() + timedelta(seconds=2**row.attempts)


async def reserve_notifications():
    async with sessions.begin() as db:
        rows = list(
            await db.scalars(
                select(NotificationOutbox)
                .where(
                    NotificationOutbox.state.in_(("pending", "leased")),
                    NotificationOutbox.due <= now(),
                )
                .order_by(NotificationOutbox.due)
                .limit(24)
                .with_for_update(skip_locked=True)
            )
        )
        for row in rows:
            row.state = "leased"
            row.due = now() + timedelta(seconds=60)
        return [r.id for r in rows]
