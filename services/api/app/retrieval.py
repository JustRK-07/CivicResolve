import asyncio
import json
import logging
import os
import re
from difflib import SequenceMatcher

from sqlalchemy import select, text

from ml.pipeline import embeddings

from .db import Category, Department, History, sessions
from .domain import current
from .lexicon import suggest
from .privacy import mask

log = logging.getLogger("civic.retrieval")

SYNONYMS = {
    "पाणी": "water",
    "पानी": "water",
    "pani": "water",
    "paani": "water",
    "जल": "water",
    "supply": "water",
    "पुरवठा": "water",
    "आपूर्ति": "water",
    "खड्डा": "pothole",
    "खड्डे": "pothole",
    "गड्ढा": "pothole",
    "गड्ढे": "pothole",
    "khadda": "pothole",
    "gaddha": "pothole",
    "potholes": "pothole",
    "रस्ता": "road",
    "रस्ते": "road",
    "सड़क": "road",
    "सड़कें": "road",
    "rasta": "road",
    "sadak": "road",
    "कचरा": "garbage",
    "कूड़ा": "garbage",
    "kachra": "garbage",
    "kuda": "garbage",
    "trash": "garbage",
    "waste": "garbage",
    "गटार": "drain",
    "नाला": "drain",
    "नाली": "drain",
    "gatar": "drain",
    "naali": "drain",
    "nala": "drain",
    "drainage": "drain",
    "दिवा": "light",
    "दिवे": "light",
    "पथदिवे": "light",
    "लाइट": "light",
    "बत्ती": "light",
    "streetlight": "light",
    "streetlights": "light",
    "पाण्याची": "water",
    "पाण्याचे": "water",
    "पाण्यात": "water",
    "पाण्यासाठी": "water",
    "पानीपुरवठा": "water",
    "पाणीपुरवठा": "water",
}


def normalized(t):
    words = re.findall(r"[a-z]+|[\u0900-\u097f]+|[\u0966-\u096f\d]+", t.lower())
    out = []
    for word in words:
        word = word.translate(str.maketrans("०१२३४५६७८९", "0123456789"))
        canonical = SYNONYMS.get(word, word)
        if (
            canonical.endswith("s")
            and len(canonical) > 4
            and canonical[:-1] in SYNONYMS.values()
        ):
            canonical = canonical[:-1]
        out.append(canonical)
    return " ".join(out)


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
        rows = (
            await db.execute(
                select(History, Category)
                .join(Category, History.category == Category.id)
                .join(Department, Category.department == Department.id)
                .where(
                    Department.pack == await current(db),
                    ~Category.sensitive,
                    ~Category.hidden,
                )
            )
        ).all()
        rows = [(h, cat) for h, cat in rows if not mask(h.description).risky]

        def contextual(h, cat):
            pd = cat.policy_data or {}
            prefix = (
                f"{pd['category']}: {pd['subcategory']} | "
                if pd.get("category") and pd.get("subcategory")
                else ""
            )
            return prefix + mask(h.description).text

        vectors = await asyncio.to_thread(
            embeddings, [contextual(h, cat) for h, cat in rows], "passage"
        )
        for (h, _), v in zip(rows, vectors, strict=True):
            await db.execute(
                text(
                    "INSERT INTO precedent_vectors VALUES (:id,:model,cast(:vector as vector)) ON CONFLICT(id) DO UPDATE SET model=excluded.model,embedding=excluded.embedding"
                ),
                dict(id=h.id, model=version, vector=json.dumps(v.tolist())),
            )


async def retrieve(db, c):
    desc = mask(c.details["description"])
    if c.restricted or desc.risky:
        return []
    if (
        os.getenv("E5_VERSION")
        and os.getenv("E5_PATH")
        and db.bind.dialect.name == "postgresql"
    ):
        try:
            v = (await asyncio.to_thread(embeddings, [desc.text]))[0]
            async with db.begin_nested():
                rows = (
                    await db.execute(
                        text(
                            """SELECT DISTINCT ON (h.description) h.source,
                                      1 - (v.embedding <=> cast(:v as vector)) AS score,
                                      h.description
                               FROM history h
                               JOIN precedent_vectors v ON h.id = v.id
                               JOIN categories p ON p.id = h.category
                               JOIN departments d ON d.id = p.department
                               WHERE d.pack = :pack
                                 AND v.model = :model
                                 AND NOT p.sensitive
                                 AND NOT p.hidden
                               ORDER BY h.description, score DESC"""
                        ),
                        dict(
                            pack=c.pack,
                            v=json.dumps(v.tolist()),
                            model=os.environ["E5_VERSION"],
                        ),
                    )
                ).all()
            if rows:
                ranked = sorted(
                    ((float(s), k) for k, s, hdesc in rows if not mask(hdesc).risky),
                    reverse=True,
                )
                return [
                    k
                    for s, k in ranked[:3]
                    if s >= float(os.getenv("E5_MIN_SCORE", "0.78"))
                ]
        except Exception:
            log.warning("pgvector retrieval unavailable; using lexical fallback")
    # Search all non-sensitive, non-hidden history across the active pack (not a single taluka).
    rows = await db.scalars(
        select(History)
        .join(Category, History.category == Category.id)
        .join(Department, Category.department == Department.id)
        .where(
            Department.pack == c.pack,
            ~Category.sensitive,
            ~Category.hidden,
        )
        .limit(1000)
    )
    matches = []
    seen = set()
    for h in rows:
        if h.description in seen or mask(h.description).risky:
            continue
        seen.add(h.description)
        if not set(normalized(desc.text).split()).intersection(
            normalized(h.description).split()
        ) and not (suggest(desc.text) and suggest(desc.text) == suggest(h.description)):
            continue
        score = similarity(desc.text, h.description)
        if suggest(desc.text) == suggest(h.description) == c.details["category"]:
            score = max(0.4, score)
        matches.append((score, h.source))
    return [k for s, k in sorted(matches, reverse=True)[:3] if s >= 0.32]


if __name__ == "__main__":
    asyncio.run(reindex())
