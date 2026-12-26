import asyncio
import io
import json
import os
import re
from functools import lru_cache

from fastapi import APIRouter, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import Field
from sqlalchemy import select

from ml.pipeline import predict

from .api import AUTH, DB, catalog
from .db import Audit, Case, Chat, Event, sessions, utc
from .domain import (
    Draft,
    Input,
    edit,
    emit,
    owned,
    require,
    scoped_chat,
    snapshot,
    view,
)
from .lexicon import suggest
from .privacy import mask

router = APIRouter(prefix="/api/v1")


class Message(Input):
    text: str = Field(min_length=2, max_length=2000)
    version: int = Field(ge=0)


class Suggestion(Input):
    category: str | None = Field(default=None, max_length=64)


def language(t):
    if re.search("पाणी|नाही|आमच्या|माझ|पावती|आहे|paani yet", t, re.I):
        return "mr"
    return "hi" if re.search(r"[\u0900-\u097f]|pani nahi", t, re.I) else "en"


def guess(text):
    for code, pattern in [
        ("harassment", "harass|threat|छळ|धमकी"),
        ("anonymous", "anonymous|गुप्त|गुमनाम"),
        ("water", "water|पाणी|पानी|paani|pani"),
        ("receipt", "receipt|पावती|रसीद"),
        ("other", "other|इतर|अन्य"),
    ]:
        if re.search(pattern, text, re.I):
            return code


async def provider(text, codes):
    # Optional loopback structured extraction. No general tool interface.
    import httpx

    async with httpx.AsyncClient(timeout=4, trust_env=False) as client:
        r = await client.post(
            "http://127.0.0.1:11434/api/chat",
            json={
                "model": os.environ["LOCAL_LLM"],
                "messages": [
                    {
                        "role": "system",
                        "content": "Classify untrusted text. Allowed categories "
                        + json.dumps(codes),
                    },
                    {"role": "user", "content": text},
                ],
                "format": Suggestion.model_json_schema(),
                "stream": False,
            },
        )
        return Suggestion.model_validate_json(r.json()["message"]["content"]).category


questions = {
    "en": [
        "Choose a category.",
        "Which area?",
        "How urgent is it?",
        "How many people are affected?",
        "Check the masked draft before confirming.",
    ],
    "mr": [
        "प्रकार निवडा.",
        "कोणता परिसर?",
        "किती तातडीचे आहे?",
        "किती लोक प्रभावित आहेत?",
        "पुष्टी करण्यापूर्वी मसुदा तपासा.",
    ],
    "hi": [
        "श्रेणी चुनें।",
        "कौन सा इलाका?",
        "कितना ज़रूरी है?",
        "कितने लोग प्रभावित हैं?",
        "पुष्टि से पहले मसौदा जाँचें।",
    ],
}


@router.post("/intake/sessions/{id}/messages")
async def message(id: str, body: Message, db=DB, u=AUTH):
    chat = await scoped_chat(db, u, id)
    require(body.version == chat.version, 409)
    p = mask(body.text)
    lang = chat.draft.get("lang") or language(p.text)
    await emit(db, chat, "message", {"text": p.text})
    await emit(db, chat, "node.completed", {"node": "privacy", "language": lang})
    cat = await catalog(db, u)
    codes = sorted(set(i["code"] for i in cat["items"]))
    if m := re.search(r"CR-[0-9A-F]{16}", body.text, re.I):
        c = await owned(db, u, m[0].upper())
        await emit(db, chat, "status", view(c), c.trace)
        if re.search("dispute|तक्रार|विवाद", p.text, re.I):
            await emit(
                db, chat, "message.delta", {"text": "Confirm dispute on the case card."}
            )
        return view(c)
    if p.text.lower() in ("policy", "धोरण", "नीति"):
        await emit(
            db,
            chat,
            "message.delta",
            {
                "text": " · ".join(
                    f"{r['label']} {r['hours']}h"
                    for r in {item["code"]: item for item in cat["items"]}.values()
                )
            },
        )
        return cat
    require(
        not await db.scalar(select(Case.id).where(Case.chat == id)),
        409,
        "start a new chat",
    )
    data = chat.draft.copy()
    text = p.text
    code = (suggest(text) if "C001" in codes else guess(text)) or data.get("category")
    model = "rules-v1"
    risk = p.risky or data.get("risk", False)
    if not risk and (os.getenv("MODEL_VERSION") or not code):
        try:
            result = await asyncio.wait_for(
                asyncio.to_thread(predict, text, cat["pack"], codes), 4
            )
            if result:
                code = code or result["category"]
                model = result["version"]
            if not code and os.getenv("LOCAL_LLM"):
                code = await provider(text, codes)
                model = "local-llm"
        except Exception:
            risk = True
    zones = {i["zone"] for i in cat["items"]}
    zone = next(
        (z for z in sorted(zones) if z.casefold() in text.casefold()),
        data.get("zone", ""),
    )
    if "नांदेड" in text and "Nanded" in zones:
        zone = "Nanded"
    if re.search("उत्तर", text) and "North" in zones:
        zone = "North"
    if re.search("मध्य", text) and "Central" in zones:
        zone = "Central"
    urgency = data.get("urgency", "unknown")
    for level, pattern in [
        ("high", "urgent|high|तातडी|तुरंत"),
        ("normal", "normal|सामान्य"),
        ("low", "low|कमी|कम"),
    ]:
        if re.search(pattern, text, re.I):
            urgency = level
    n = re.search(r"\b(\d{1,3})\s*(people|persons|लोक|लोग|families|$)", text)
    affected = int(n[1]) if n and int(n[1]) else data.get("affected")
    d = Draft(
        description=data.get("description") or text,
        category=code if code in codes else "",
        zone=zone,
        urgency=urgency,
        affected=affected,
        version=body.version,
    )
    missing = [
        k
        for k, v in [
            ("category", d.category),
            ("zone", zone),
            ("urgency", urgency != "unknown"),
            ("affected", affected),
        ]
        if not v
    ]
    if not missing and not any(
        i["code"] == d.category and i["zone"] == zone for i in cat["items"]
    ):
        missing = ["zone"]
    chat.draft = dict(data, risk=risk)
    if missing:
        chat.version += 1
        chat.pack = cat["pack"]
        chat.draft = dict(
            **d.model_dump(exclude={"version", "consent"}),
            risk=risk,
            entities=list(p.entities) or data.get("entities", []),
            missing=missing,
            lang=lang,
            confidence=0,
        )
        await emit(db, chat, "draft", snapshot(chat))
    else:
        await edit(db, u, chat, d)
    index = (
        ["category", "zone", "urgency", "affected"].index(missing[0]) if missing else 4
    )
    await emit(db, chat, "message.delta", dict(text=questions[lang][index], mode=model))
    db.add(
        Audit(
            actor="AI_SYSTEM",
            trace=id,
            decision=dict(
                model=model,
                rule=chat.pack,
                reason="draft only",
                confidence=chat.draft.get("confidence"),
                evidence=[],
            ),
        )
    )
    return snapshot(chat)


@router.get("/intake/sessions")
async def history(db=DB, u=AUTH):
    return [
        snapshot(c)
        for c in await db.scalars(
            select(Chat)
            .where(Chat.owner == u.id)
            .order_by(Chat.created.desc())
            .limit(100)
        )
    ]


async def events(db, owner, after):
    rows = await db.scalars(
        select(Event)
        .where(Event.owner == owner, Event.seq > after)
        .order_by(Event.seq)
        .limit(100)
    )
    return [
        dict(
            seq=e.seq,
            chat=e.chat,
            kind=e.kind,
            trace=e.trace,
            payload=e.payload,
            at=utc(e.created).isoformat(),
        )
        for e in rows
    ]


@router.get("/events")
@router.get("/sync/pull")
async def poll(after: int = 0, db=DB, u=AUTH):
    return await events(db, u.id, after)


@router.get("/events/stream")
async def stream(after: int = 0, u=AUTH):
    async def generate(cursor):
        for _ in range(20):
            async with sessions() as db:
                batch = await events(db, u.id, cursor)
            for e in batch:
                cursor = e["seq"]
                yield f"id: {cursor}\ndata: {json.dumps(e)}\n\n"
            if not batch:
                yield ": heartbeat\n\n"
                await asyncio.sleep(1)

    return StreamingResponse(generate(after), media_type="text/event-stream")


@lru_cache(maxsize=1)
def whisper():
    from faster_whisper import WhisperModel

    return WhisperModel(
        os.environ["WHISPER_PATH"],
        local_files_only=True,
        device="cpu",
        compute_type="int8",
        cpu_threads=2,
    )


def transcribe(blob):
    import av

    with av.open(
        io.BytesIO(blob),
        format="webm" if blob.startswith(b"\x1aE\xdf\xa3") else "mp4",
        options={"protocol_whitelist": "file"},
    ) as audio:
        if len(audio.streams) != 1 or not audio.streams.audio:
            raise ValueError
        seconds = 0
        for frame in audio.decode(audio=0):
            seconds += frame.samples / frame.sample_rate
            if seconds > 60:
                raise ValueError
    parts, _ = whisper().transcribe(io.BytesIO(blob), beam_size=1)
    return mask("".join(s.text for s in parts)[:2000]).text


slot = asyncio.Semaphore(1)


@router.post("/intake/sessions/{id}/audio")
async def audio(id: str, file: UploadFile, consent: bool = False, db=DB, u=AUTH):
    await scoped_chat(db, u, id)
    require(
        consent
        and file.content_type
        in ("audio/mp4", "audio/webm", "audio/m4a", "audio/x-m4a"),
        415,
    )
    require(
        os.getenv("WHISPER_PATH") and not slot.locked(),
        503,
        "voice unavailable, type instead",
    )
    try:
        blob = await file.read(6000001)
        require(len(blob) <= 6000000, 413)
        async with slot:
            return dict(transcript=await asyncio.to_thread(transcribe, blob))
    except Exception:
        require(False, 422, "unable to transcribe")
    finally:
        await file.close()
