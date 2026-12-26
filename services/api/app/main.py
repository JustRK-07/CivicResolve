from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .db import Current, database

app = FastAPI(title="CivicResolve")


@app.get("/health/live")
def live():
    return {"status": "live"}


@app.get("/health/ready")
async def ready(db=Depends(database)):
    if not await db.get(Current, 1):
        raise HTTPException(503, "catalog unavailable")
    return {"status": "ready"}


app.add_middleware(
    CORSMiddleware,
    allow_origins=["null"],
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Authorization", "Content-Type"],
)
