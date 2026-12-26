import asyncio
import os
import re
from difflib import SequenceMatcher

from sqlalchemy import select, text

from ml.pipeline import embeddings

from .db import Category, Department, History, sessions
from .domain import current
from .lexicon import suggest
from .privacy import mask


def normalized(t):
    words = re.findall(r"[a-z]+|[\u0900-\u097f]+", t.lower())
    return " ".join(
        "water" if x in ("पाणी", "पानी", "pani", "paani") else x for x in words
    )


def similarity(a, b):
    a, b = normalized(a)[:500], normalized(b)[:500]
    if not a or not b:
        return 0
    return max(
        SequenceMatcher(None, a, b, autojunk=False).ratio(),
        len(set(a.split()) & set(b.split()))
        / max(1, len(set(a.split()) | set(b.split()))),
    )


async def reindex():
    version = os.environ["E5_VERSION"]
    async with sessions.begin() as db:
        if db.bind.dialect.name != "postgresql":
            raise ValueError("pgvector required")
        await db.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await db.execute(
            text(
                "CREATE TABLE IF NOT EXISTS precedent_vectors (id varchar primary key references history(id), model varchar not null, embedding vector not null)"
            )
        )
        rows = list(
            await db.scalars(
                select(History)
                .join(Category)
                .join(Department)
                .where(
                    Department.pack == await current(db),
                    ~Category.sensitive,
                    ~Category.hidden,
                )
            )
        )
        rows = [h for h in rows if not mask(h.description).risky]
        vectors = await asyncio.to_thread(
            embeddings, [h.description for h in rows], "passage"
        )
        for h, v in zip(rows, vectors, strict=True):
            await db.execute(
                text(
                    "INSERT INTO precedent_vectors VALUES (:id,:model,cast(:vector as vector)) ON CONFLICT(id) DO UPDATE SET model=excluded.model,embedding=excluded.embedding"
                ),
                dict(id=h.id, model=version, vector=str(v.tolist())),
            )


async def retrieve(db, c):
    desc = mask(c.details["description"])
    if c.restricted or desc.risky:
        return []
    if os.getenv("E5_VERSION"):
        v = (await asyncio.to_thread(embeddings, [desc.text]))[0]
        rows = await db.execute(
            text(
                """SELECT h.source,1-(v.embedding <=> cast(:v as vector)) as score FROM history h JOIN precedent_vectors v ON h.id=v.id JOIN categories p ON p.id=h.category WHERE h.category=:cat AND v.model=:model AND NOT p.sensitive AND NOT p.hidden ORDER BY score DESC LIMIT 3"""
            ),
            dict(cat=c.category, v=str(v.tolist()), model=os.environ["E5_VERSION"]),
        )
        return [k for k, s in rows if s >= 0.75]
    rows = await db.scalars(
        select(History).where(History.category == c.category).limit(200)
    )
    matches = []
    for h in rows:
        if mask(h.description).risky:
            continue
        score = similarity(desc.text, h.description)
        if suggest(desc.text) == suggest(h.description) == c.details["category"]:
            score = max(0.4, score)
        matches.append((score, h.source))
    return [k for s, k in sorted(matches, reverse=True)[:3] if s >= 0.32]


if __name__ == "__main__":
    asyncio.run(reindex())
