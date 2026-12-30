"""Run a fresh judging stack. Does not read the developer's application DB."""

import asyncio
import os
import secrets
import socket
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory


async def seed():
    from uuid import uuid4

    from services.api.app.db import Chat, User, engine, sessions, uid
    from services.api.app.domain import Confirm, Draft, current, edit, submit
    from services.api.app.importer import activate

    await activate(Path("Datasets"), seed=True)
    async with sessions.begin() as db:
        u = await db.get(User, "citizen")
        for d in ("D021", "D022", "D005", "D002", "D001"):
            for role in ("officer", "reviewer", "supervisor", "department_head"):
                db.add(
                    User(
                        id=f"{role}_{d.lower()}",
                        role=role,
                        dept=d,
                        zone=None if role == "department_head" else "Nanded",
                        password=u.password,
                    )
                )
        for i, (code, problem) in enumerate(
            [
                ("C001", "Pothole near the market"),
                ("C003", "Burst pipeline near the junction"),
                ("C004", "पाणी येत नाही"),
            ]
        ):
            chat = Chat(id=uid(), pack=await current(db), owner=u.id)
            db.add(chat)
            await db.flush()
            await edit(
                db,
                u,
                chat,
                Draft(
                    description=problem,
                    category=code,
                    zone="Nanded",
                    urgency="normal",
                    affected=5,
                    version=0,
                    lat=19.15 + i * 0.005,
                    lon=77.31 + i * 0.005,
                    location_precision="pin",
                ),
            )
            await submit(
                db, u, chat, Confirm(operation=uuid4(), version=1, confirm=True)
            )
    await engine.dispose()


async def worker(processes):
    from services.api.app.actions import execute, reserve, scan
    from services.api.app.notification import (
        deliver_notification,
        reserve_notifications,
    )

    while True:
        if any(p.poll() is not None for p in processes):
            raise RuntimeError("Lab service exited")
        for _ in range(10):
            for key in await reserve():
                await execute(key)
            for key in await reserve_notifications():
                await deliver_notification(key)
            await asyncio.sleep(1)
        await scan()


def main():
    from scripts.judge_demo import configure

    for port in (4180, 8750):
        with socket.socket() as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(("127.0.0.1", port))
    with TemporaryDirectory() as folder:
        configure(folder, monitor=Path(".env.judges").exists())
        os.environ.update(
            POLICY_LAB="1",
            PORT="4180",
            SITE_API_PORT="8750",
            SITE_INBOX=folder + "/site.db",
            ORCH_LLM_URL="",
            DEMO_PASSWORD=secrets.token_urlsafe(12),
        )
        if not Path("apps/desktop/dist/index.html").exists():
            raise SystemExit("Build desktop first")
        subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
        asyncio.run(seed())
        processes = []
        try:
            processes.append(
                subprocess.Popen(
                    [
                        sys.executable,
                        "-m",
                        "uvicorn",
                        "services.api.app.main:app",
                        "--host",
                        "127.0.0.1",
                        "--port",
                        "8750",
                        "--no-access-log",
                    ]
                )
            )
            processes.append(subprocess.Popen(["node", "apps/site/server.mjs"]))
            target = Path(".cache/policy-login")
            target.parent.mkdir(exist_ok=True)
            with os.fdopen(
                os.open(target, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w"
            ) as f:
                f.write(os.environ["DEMO_PASSWORD"] + "\n")
            print(
                "http://127.0.0.1:4180/app/ • accounts admin, citizen, officer_d021, reviewer_d021 • password in .cache/policy-login",
                flush=True,
            )
            asyncio.run(worker(processes))
        finally:
            for p in processes:
                p.terminate()
            for p in processes:
                p.wait()


if __name__ == "__main__":
    main()
