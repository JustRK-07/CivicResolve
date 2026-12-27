import asyncio
import base64
import hashlib
import io
import os
from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from PIL import Image
from pydantic import Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from .actions import resolution
from .api import AUTH, DB, authorized
from .db import Audit, Case, Chat, Support, Upload, User
from .domain import (
    Confirm,
    Draft,
    Input,
    audit,
    current,
    edit,
    emit,
    fingerprint,
    owned,
    previous,
    require,
    scoped_chat,
    submit,
)
from .privacy import mask, seal, unseal

router = APIRouter(prefix="/api/v1")


class Push(Confirm):
    account: str
    local: UUID
    seq: int = Field(gt=0)
    created: datetime
    pack: str = Field(max_length=64)
    kind: Literal["submit", "dispute"]
    draft: Draft | None = None
    ref: str | None = None


@router.post("/sync/push")
async def push(body: Push, db=DB, u=AUTH):
    require(u.role == "citizen" and u.id == body.account)
    await db.get(User, u.id, with_for_update={"key_share": True})
    fp = fingerprint(body.model_dump())
    if saved := await previous(db, u, body.operation, fp):
        return saved
    require(body.pack == await current(db), 409, "policy updated, review again")
    if body.kind == "dispute":
        require(body.ref and not body.draft, 422)
        return await resolution(db, await owned(db, u, body.ref), u, body, True, fp)
    d = body.draft
    require(
        d and d.version == body.version and d.affected and d.urgency != "unknown", 409
    )
    id = str(body.local)
    require(not await db.get(Chat, id), 409)
    chat = Chat(id=id, owner=u.id, pack=body.pack, version=d.version - 1)
    db.add(chat)
    await db.flush()
    try:
        await edit(db, u, chat, d.model_copy(update={"version": d.version - 1}))
        return await submit(db, u, chat, body, fp)
    except IntegrityError:
        # Two devices pushed the same local identifier concurrently.
        raise HTTPException(409, "conflict, retry") from None


class Chunk(Input):
    digest: str = Field(pattern="^[a-f0-9]{64}$")
    size: int = Field(gt=0, le=5000000)
    offset: int = Field(ge=0)
    data: str = Field(max_length=360000)
    mime: Literal["image/jpeg", "image/png"]
    consent: Literal[True]


@router.put("/intake/sessions/{id}/evidence")
async def upload(id: str, body: Chunk, db=DB, u=AUTH):
    chat = await scoped_chat(db, u, id)
    require(
        not await db.scalar(select(Case.id).where(Case.chat == id))
        and not await db.scalar(select(Support.id).where(Support.chat == id)),
        409,
        "Evidence must precede submission",
    )
    # Row lock serializes chunk appends on PostgreSQL; concurrent same-offset
    # chunks then retry with the advanced offset instead of double-appending.
    row = await db.scalar(
        select(Upload)
        .where(Upload.chat == id, Upload.digest == body.digest)
        .with_for_update()
    )
    scope = id + body.digest
    if not row:
        require(
            await db.scalar(select(func.count(Upload.id)).where(Upload.chat == id)) < 5,
            413,
        )
        row = Upload(
            owner=u.id,
            chat=id,
            digest=body.digest,
            size=body.size,
            mime=body.mime,
            offset=0,
            encrypted=seal(b"", scope),
        )
        db.add(row)
        await db.flush()
    require(row.owner == u.id and row.size == body.size and row.mime == body.mime, 409)
    if row.offset == body.offset and not row.complete:
        try:
            chunk = base64.b64decode(body.data, validate=True)
        except ValueError:
            require(False, 422)
        raw = unseal(row.encrypted, scope) + chunk
        require(len(chunk) > 0 and len(raw) <= body.size, 413)
        row.offset = len(raw)
        if row.offset == body.size:
            require(hashlib.sha256(raw).hexdigest() == row.digest, 422)
            try:
                with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG"]) as im:
                    if (
                        im.width * im.height > 12000000
                        or Image.MIME[im.format] != row.mime
                    ):
                        raise ValueError
                    im.load()
                    out = io.BytesIO()
                    im.convert("RGB").save(out, "JPEG", quality=85)
                    raw = out.getvalue()
            except Exception:
                require(False, 422, "invalid image")
            row.complete = True
            db.add(
                Audit(
                    actor=u.id,
                    trace=id,
                    decision=dict(
                        reason="evidence submitted",
                        rule=chat.pack,
                        evidence=[row.id],
                        outcome="Image accepted for review",
                        rationale="Image format and upload digest checked. Repair remains unverified.",
                    ),
                )
            )
            await emit(db, chat, "evidence", dict(id=row.id, verified=False))
        row.encrypted = seal(raw, scope)
    return dict(id=row.id, offset=row.offset, complete=row.complete)


@router.get("/officer/{ref}/evidence")
async def evidence(ref: str, db=DB, u=AUTH):
    c, _ = await authorized(db, u, ref)
    audit(db, c, u.id, "evidence accessed")
    return [
        dict(
            id=r.id,
            verified=False,
            jpeg=base64.b64encode(unseal(r.encrypted, c.chat + r.digest)).decode(),
            ocr=unseal(r.ocr, c.chat + r.digest).decode() if r.ocr else None,
        )
        for r in await db.scalars(
            select(Upload).where(Upload.chat == c.chat, Upload.complete)
        )
    ]


ocr_slot = asyncio.Semaphore(2)


def downscale_for_ocr(raw: bytes) -> bytes:
    # The OCR.space free tier accepts files up to 1 MB (per official docs);
    # keep a safety margin below it.
    if len(raw) <= 900_000:
        return raw
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    small = raw
    for limit, quality in ((1600, 82), (1200, 78), (900, 72), (700, 66)):
        scale = min(1.0, limit / max(im.size))
        buf = io.BytesIO()
        im.resize(
            (max(1, round(im.width * scale)), max(1, round(im.height * scale)))
        ).save(buf, "JPEG", quality=quality)
        small = buf.getvalue()
        if len(small) <= 900_000:
            return small
    return small


async def ocr_space(blob: bytes):
    # OCR.space free API per official docs: POST /parse/image, apikey header,
    # multipart file, Engine 2 with language auto-detect. Latin scripts only;
    # Devanagari is not among the documented languages.
    import httpx

    async with httpx.AsyncClient(timeout=20, trust_env=False) as client:
        r = await client.post(
            "https://api.ocr.space/parse/image",
            headers={"apikey": os.environ["OCR_SPACE_KEY"]},
            files={"file": ("evidence.jpg", blob, "image/jpeg")},
            data=dict(
                language="auto",
                OCREngine="2",
                scale="true",
                isTable="true",
                isOverlayRequired="false",
            ),
        )
        r.raise_for_status()
        data = r.json()
        if data.get("IsErroredOnProcessing"):
            raise RuntimeError(data.get("ErrorMessage") or "OCR rejected")
        return "\n".join(
            (res.get("ParsedText") or "").strip()
            for res in data.get("ParsedResults") or []
            if res.get("FileParseExitCode") == 1
        ).strip()[:2000]


@router.post("/intake/sessions/{id}/evidence/{upload}/ocr")
async def ocr(id: str, upload: str, consent: bool = False, db=DB, u=AUTH):
    chat = await scoped_chat(db, u, id)
    require(consent, 403, "consent required")
    require(os.getenv("OCR_SPACE_KEY"), 503, "OCR unavailable")
    row = await db.scalar(select(Upload).where(Upload.chat == id, Upload.id == upload))
    require(row and row.owner == u.id, 404)
    scope = id + row.digest
    if row.ocr is not None:
        # Results are cached per upload: the free tier allows 500 calls/day.
        return dict(id=row.id, text=unseal(row.ocr, scope).decode(), cached=True)
    raw = unseal(row.encrypted, scope)
    require(row.complete and raw, 409, "upload incomplete")
    try:
        async with ocr_slot:
            text = await ocr_space(await asyncio.to_thread(downscale_for_ocr, raw))
    except Exception:
        require(False, 502, "OCR failed")
    masked = mask(text).text[:2000]
    row.ocr = seal(masked.encode(), scope)
    db.add(
        Audit(
            actor="AI_SYSTEM",
            trace=id,
            decision=dict(
                reason="ocr",
                rule=chat.pack,
                evidence=[row.id],
                model="ocr.space-engine-2",
                outcome="Masked text stored",
                rationale="The uploader consented to recognition on this image.",
            ),
        )
    )
    await emit(db, chat, "ocr", dict(id=row.id, text=masked))
    return dict(id=row.id, text=masked, cached=False)
