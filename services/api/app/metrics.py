import os

from fastapi import APIRouter, Depends, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    Counter,
    Gauge,
    Histogram,
    generate_latest,
)
from sqlalchemy import func, select

from .db import Outbox, database

router = APIRouter()
requests = Counter("civic_requests", "HTTP responses", ["status"])
latency = Histogram("civic_request_seconds", "Time to response headers")
depth = Gauge("civic_outbox", "Durable operations by state", ["state"])


@router.get("/metrics", include_in_schema=False)
async def metrics(db=Depends(database)):
    totals = dict(
        (
            await db.execute(select(Outbox.state, func.count()).group_by(Outbox.state))
        ).all()
    )
    for state in ("pending", "leased", "dead", "sent"):
        depth.labels(state).set(totals.get(state, 0))
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


@router.get("/health/models")
async def models():
    from ml.pipeline import load

    version = os.getenv("MODEL_VERSION")
    if not version:
        return dict(category="rules", speech=bool(os.getenv("WHISPER_PATH")))
    try:
        return dict(
            version=version,
            model=load(version)["meta"]["method"],
            usage="DEMO_ONLY",
            speech=bool(os.getenv("WHISPER_PATH")),
        )
    except (OSError, KeyError, ValueError):
        return dict(category="unavailable")
