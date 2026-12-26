import base64
import hashlib
import io
from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter
from PIL import Image
from pydantic import Field
from sqlalchemy import select

from .actions import resolution
from .api import AUTH, DB, authorized
from .db import Chat, Upload, User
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
from .privacy import seal, unseal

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
    await db.get(User, u.id, with_for_update=True)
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
    await edit(db, u, chat, d.model_copy(update={"version": d.version - 1}))
    return await submit(db, u, chat, body, fp)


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
    row = await db.scalar(
        select(Upload).where(Upload.chat == id, Upload.digest == body.digest)
    )
    scope = id + body.digest
    if not row:
        require(
            await db.scalar(
                select(__import__("sqlalchemy").func.count(Upload.id)).where(
                    Upload.chat == id
                )
            )
            < 5,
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
        )
        for r in await db.scalars(
            select(Upload).where(Upload.chat == c.chat, Upload.complete)
        )
    ]
