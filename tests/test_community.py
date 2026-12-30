import base64
import io
from uuid import uuid4

from PIL import Image
from sqlalchemy import select
from test_api import client as client
from test_api import create, drain, intent, login
from test_participation import signup

from services.api.app.db import Case, Recognition, RepairCheck, User, sessions
from services.api.app.sla import current_alert


def image():
    buf = io.BytesIO()
    Image.effect_noise((128, 128), 45).save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


async def repaired(client, close=True):
    await login(client)
    ref = (
        await create(client, "water", "Central", "Burst water valve " + uuid4().hex[:7])
    )["ref"]
    await drain()
    v = (await client.get("grievances/" + ref)).json()["version"]
    await login(client, "officer")
    path = "officer/" + ref
    v = (await client.post(path + "/review", json=intent(v))).json()["version"]
    original = image()
    v = (
        await client.post(path + "/complete", json=dict(**intent(v), photo=original))
    ).json()["version"]
    await login(client)
    if close:
        assert (
            await client.post(
                "grievances/" + ref + "/confirm-resolution", json=intent(v)
            )
        ).json()["state"] == "CLOSED"
    return ref, original


def submission():
    return dict(
        episode=1,
        issue="incomplete",
        observation="Water still leaking from the repaired valve",
        consent=True,
        photo=image(),
    )


async def test_report_to_recognition(client):
    ref, original = await repaired(client)
    new = await signup(client)
    citizen = client.headers["authorization"]
    path = f"community/{ref}/report"
    row = (await client.get("community?ref=" + ref)).json()
    assert row["items"][0]["state"] == "CLOSED" and "description" not in str(row)
    body = submission()
    for invalid in [
        dict(photo="bad"),
        dict(observation="aaaaaaaaaaaaaaaa"),
        dict(observation="Call me at 9876543210 about the leak"),
        dict(consent=False),
        dict(points=100),
    ]:
        assert (await client.post(path, json=body | invalid)).status_code == 422
    assert (
        await client.post(path, json=body | dict(photo=original))
    ).status_code == 409
    assert (await client.post(path, json=body)).json() == dict(
        result="pending", points=0
    )
    assert (await client.post(path, json=submission())).status_code == 409
    assert (await client.get("community?ref=" + ref)).json()["items"][0]["submitted"]
    await login(client, "second")
    assert (await client.post(path, json=body)).status_code == 409
    assert (await client.post(path, json=submission())).status_code == 200
    await login(client, "supervisor")
    pending = (await client.get("community")).json()["items"]
    key = next(item["id"] for item in pending if item["ref"] == ref)
    review = "community/checks/" + key
    assert new["account"] not in str(pending)
    decision = dict(outcome="confirmed", field_checked=True)
    assert (await client.post(review, json=decision)).status_code == 409
    assert (await client.get(review)).json()["note"] == body["observation"]
    assert (
        await client.post(review, json=decision | dict(field_checked=False))
    ).status_code == 422
    await login(client, "officer")
    assert (await client.get(review)).status_code == 403
    await login(client, "supervisor")
    assert (await client.post(review, json=decision)).json()["points"] == 20
    assert (await client.post(review, json=decision)).status_code == 409
    async with sessions() as db:
        c = await db.get(Case, ref)
        assert (
            c.state == "REOPENED" and c.episode == 2 and not await current_alert(db, c)
        )
        checks = list(
            await db.scalars(select(RepairCheck).where(RepairCheck.ref == ref))
        )
        assert {r.result for r in checks} == {"confirmed", "superseded"}
        assert all(body["observation"].encode() not in r.encrypted for r in checks)
    client.headers["authorization"] = citizen
    profile = (await client.get("community?zone=Central")).json()
    assert profile["points"] == 20 and not profile["opted"]
    assert (
        await client.post("community/enroll", json=dict(zone="Central", opted=True))
    ).is_success
    assert (await client.get("community?zone=North")).json()["points"] == 0
    await login(client, "district")
    board = (await client.get("community?zone=Central")).json()["leaders"]
    assert new["account"] not in str(board)
    async with sessions() as db:
        code = await db.scalar(
            select(Recognition.id).where(Recognition.owner == new["account"])
        )
    assert any(row["code"] == code for row in board)
    recognize = "community/recognize/" + code
    await login(client, "nanded_leader")
    assert (await client.post(recognize, json={})).status_code == 403
    await login(client, "central_leader")
    assert (await client.get("officer/queue")).status_code == 403
    assert (await client.get(review)).status_code == 403
    assert (await client.get("community?zone=North")).json()["zone"] == "Central"
    assert (await client.post(recognize, json={})).is_success
    assert (await client.post(recognize, json={})).status_code == 409
    client.headers["authorization"] = citizen
    assert (await client.get("community?zone=Central")).json()["recognized"]
    assert (await client.post(recognize, json={})).status_code == 403
    assert (
        await client.post("community/enroll", json=dict(zone="Central", opted=False))
    ).is_success
    await login(client, "district")
    assert code not in (await client.get("community?zone=Central")).text


async def test_rejection_and_private_cases(client):
    ref, _ = await repaired(client, False)
    private = (await create(client, "harassment", "Central", "Threat"))["ref"]
    await signup(client)
    citizen = client.headers["authorization"]
    assert (await client.get("community?ref=" + private)).status_code == 404
    assert (
        await client.post(f"community/{private}/report", json=submission())
    ).status_code == 404
    assert (
        await client.post(
            f"community/{ref}/report", json=submission() | dict(episode=3)
        )
    ).status_code == 404
    assert (await client.post(f"community/{ref}/report", json=submission())).is_success
    await login(client, "supervisor")
    rows = (await client.get("community")).json()["items"]
    key = next(r["id"] for r in rows if r["ref"] == ref)
    path = "community/checks/" + key
    assert (await client.get(path)).is_success
    assert (
        await client.post(path, json=dict(outcome="rejected", field_checked=True))
    ).json()["points"] == 0
    client.headers["authorization"] = citizen
    profile = (await client.get("community?ref=" + ref)).json()
    assert profile["points"] == 0 and profile["history"][0]["result"] == "rejected"
    assert profile["items"][0]["state"] == "RESOLVED"


async def test_leaderboard_limit_and_scope(client, monkeypatch):
    from services.api.app.db import now

    ref, _ = await repaired(client)
    async with sessions.begin() as db:
        c = await db.get(Case, ref)
        ids = []
        for i in range(11):
            owner = "example" + uuid4().hex[:12]
            db.add(User(id=owner, role="citizen", password="disabled"))
            await db.flush()
            member = Recognition(owner=owner, zone="Central", pack=c.pack, opted=True)
            db.add(member)
            db.add(
                RepairCheck(
                    ref=ref,
                    episode=i + 20,
                    zone="Central",
                    owner=owner,
                    issue="recurring",
                    encrypted=b"x",
                    digest=uuid4().hex,
                    award=f"{ref}:{i + 20}",
                    decided=now(),
                    result="confirmed",
                )
            )
            await db.flush()
            ids.append(member.id)
    await login(client, "district")
    for limit, expected in [("4", 5), ("10", 10), ("12", 5)]:
        monkeypatch.setenv("CIVIC_RECOGNITION_LIMIT", limit)
        board = (await client.get("community?zone=Central")).json()["leaders"]
        assert len(board) == expected
        assert not any(
            x["code"] in ids
            for x in (await client.get("community?zone=North")).json()["leaders"]
        )
    assert (
        await client.post("community/recognize/" + ids[-1], json={})
    ).status_code == 409
    monkeypatch.setenv("CIVIC_RECOGNITION_PROGRAM", "Test partnership")
    assert (await client.post("community/recognize/" + ids[0], json={})).json()[
        "program"
    ] == "Test partnership"


async def test_burst_and_reused_evidence(client):
    first, _ = await repaired(client)
    second, _ = await repaired(client)
    body = submission()
    await signup(client)
    assert (await client.post(f"community/{first}/report", json=body)).is_success
    assert (
        await client.post(f"community/{second}/report", json=body)
    ).status_code == 409
    for i in range(5):
        await signup(client)
        res = await client.post(f"community/{first}/report", json=submission())
        assert res.status_code == (429 if i == 4 else 200)
