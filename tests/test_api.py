from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

from services.api.app.db import Base, engine
from services.api.app.importer import activate
from services.api.app.main import app, limits
from services.api.app.privacy import mask


@pytest.fixture
async def client():
    limits.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await activate(seed=True)
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test/api/v1/"
    ) as cl:
        await login(cl)
        yield cl
    await engine.dispose()


async def login(cl, account="citizen"):
    result = await cl.post("auth", json=dict(account=account, password="test"))
    cl.headers["authorization"] = "Bearer " + result.json()["token"]


async def draft(cl, code="water", zone="Central", desc="No water"):
    id = (await cl.post("intake/sessions")).json()["chat"]
    path = f"intake/sessions/{id}/"
    result = await cl.put(
        path + "draft",
        json=dict(
            version=0,
            description=desc,
            category=code,
            zone=zone,
            urgency="normal",
            affected=3,
        ),
    )
    assert result.status_code == 200
    return path


def intent(v=1):
    return dict(operation=str(uuid4()), confirm=True, version=v)


async def create(cl, *args):
    path = await draft(cl, *args)
    return (await cl.post(path + "confirm", json=intent())).json()


async def test_security(client):
    path = await draft(client)
    assert (await client.post(path + "confirm", json=intent(2))).status_code == 409
    payload = intent()
    a, b = [
        (await client.post(path + "confirm", json=payload)).json() for _ in range(2)
    ]
    assert a["ref"] == b["ref"]
    assert (
        await client.post(path + "confirm", json=dict(**intent(), close=True))
    ).status_code == 422
    await login(client, "second")
    assert (await client.get("grievances/" + a["ref"])).status_code == 404


async def test_restricted(client):
    a = await create(client, "harassment", "Central", "Threat 9555555555")
    b = await create(client, "anonymous", "North", "anonymous")
    assert a["state"] == b["state"] == "HUMAN_REVIEW"
    await login(client, "officer")
    assert a["ref"] not in (await client.get("officer/queue")).text
    await login(client, "reviewer")
    queue = (await client.get("officer/queue")).text
    assert a["ref"] in queue and b["ref"] not in queue and "9555555555" not in queue


@pytest.mark.parametrize(
    "text,secret",
    [
        ("मी राधा पाटील", "राधा"),
        ("मेरा नाम राम है", "राम"),
        ("my name is Joe", "Joe"),
        ("पाणी ९८७६५४३२१०", "९८७"),
        ("x@example.org", "example"),
        ("ABCDZ1234A", "1234"),
    ],
)
def test_privacy(text, secret):
    assert secret not in mask(text).text


@pytest.mark.parametrize(
    "msg", ["पाणी येत नाही", "पानी नहीं आ रहा", "No water", "pani nahi please help"]
)
async def test_conversation(client, msg):
    id = (await client.post("intake/sessions")).json()["chat"]
    path = f"intake/sessions/{id}/"
    a = (
        await client.post(
            path + "messages", json=dict(text=msg + " 9876543210", version=0)
        )
    ).json()
    assert "zone" in a["draft"]["missing"] and "9876543210" not in str(a)
    assert (await client.post(path + "confirm", json=intent())).status_code == 409
    b = (
        await client.post(
            path + "messages", json=dict(text="Central normal 2 people", version=1)
        )
    ).json()
    assert b["draft"]["category"] == "water"
    assert (await client.post(path + "confirm", json=intent(2))).status_code == 200
    events = (await client.get("events")).json()
    assert "9876543210" not in str(events)
    assert (await client.get("events?after=" + str(events[-1]["seq"]))).json() == []


async def test_graph(client):
    from services.api.app.graph import read, run_graph

    a = await create(client)

    async def fail(name, c):
        if name == "jurisdiction":
            raise TimeoutError
        return await read(name, c)

    r = await run_graph(a["ref"], 1, reader=fail)
    assert r["decision"] == "MANUAL"
    assert (await run_graph(a["ref"], 1))["run"] == r["run"]
    b = await create(client, "harassment")
    assert "retrieval" not in await run_graph(b["ref"], 1)
