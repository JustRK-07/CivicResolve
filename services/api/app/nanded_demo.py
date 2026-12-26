"""Small public development policy. Contains no challenge records or real contacts."""

import asyncio
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from .advisories import seed_demo
from .db import engine
from .importer import activate
from .regions import ZONE_ALIASES

# Minimum routing coverage for the public walkthrough and regression tests.
ROUTES = {
    "D001": ("C001", "C002"),
    "D002": ("C003", "C004", "C005"),
    "D003": ("C006", "C007", "C008"),
    "D005": ("C009",),
    "D012": ("C021",),
    "D017": ("C017", "C018", "C026", "C030"),
    "D020": ("C029",),
}


async def activate_demo():
    if os.getenv("MODE") != "development":
        raise ValueError("development only")
    departments = ["department,zone"]
    categories = ["category,department,zone,sensitive,hidden,eligible,sla_hours"]
    for zone in sorted(ZONE_ALIASES):
        for department, codes in ROUTES.items():
            departments.append(f"{department},{zone}")
            for code in codes:
                flags = "true,true" if department == "D017" else "false,false"
                categories.append(f"{code},{department},{zone},{flags},false,24")
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        (folder / "department_directory.csv").write_text("\n".join(departments) + "\n")
        (folder / "grievance_category_master.csv").write_text(
            "\n".join(categories) + "\n"
        )
        (folder / "mock_grievance_history.csv").write_text(
            "id,category,zone,opened,description\n"
        )
        await activate(folder, seed=True)


async def run():
    try:
        await activate_demo()
        await seed_demo()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(run())
