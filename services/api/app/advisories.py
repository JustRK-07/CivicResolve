"""Development-only synthetic regional advisory seed (`--seed-demo`).

Idempotent by stable advisory IDs and refuses to run outside
MODE=development. Every seeded advisory is attributed to a real seeded staff
account of the matching department (never AI_SYSTEM) and records an Audit row.
All advisory content is SYNTHETIC DEMO content.
"""

import argparse
import asyncio
import os
from datetime import timedelta

from sqlalchemy import select

from .db import (
    Audit,
    Category,
    Department,
    RegionalAdvisory,
    User,
    engine,
    now,
    sessions,
    uid,
)
from .domain import current
from .regions import active_zones

DEMO = [
    dict(
        id="demo-nanded-water",
        zone="Nanded",
        category="C004",
        severity="MEDIUM",
        status="IN_PROGRESS",
        title_en="Water supply maintenance in Nanded",
        title_mr="नांदेडमध्ये पाणीपुरवठा देखभाल",
        title_hi="नांदेड में जल आपूर्ति रखरखाव",
        body_en="Synthetic demo: pipeline repair is in progress for the Nanded municipal area. Supply is being restored in phases today.",
        body_mr="काल्पनिक डेमो: नांदेड शहरात पाइपलाइन दुरुस्ती सुरू आहे. आज पाणीपुरवठा टप्प्याटप्प्याने सुरू होईल.",
        body_hi="कृत्रिम डेमो: नांदेड शहर क्षेत्र में पाइपलाइन मरम्मत जारी है। आज पानी चरणबद्ध रूप से बहाल होगा।",
        eta_hours=6,
    ),
    dict(
        id="demo-bhokar-road",
        zone="Bhokar",
        category="C001",
        severity="HIGH",
        status="DELAYED",
        title_en="Road repair delayed in Bhokar",
        title_mr="भोकरमध्ये रस्ता दुरुस्तीला उशीर",
        title_hi="भोकर में सड़क मरम्मत में देरी",
        body_en="Synthetic demo: the road repair crew is running behind schedule after rain. Expect delays on the main approach road.",
        body_mr="काल्पनिक डेमो: पावसामुळे रस्ता दुरुस्तीचे काम मागे आहे. मुख्य रस्त्यावर उशीर अपेक्षित आहे.",
        body_hi="कृत्रिम डेमो: बारिश के कारण सड़क मरम्मत का काम पीछे है। मुख्य मार्ग पर देरी की संभावना है।",
        eta_hours=-3,
    ),
    dict(
        id="demo-loha-streetlight",
        zone="Loha",
        category="C009",
        severity="MEDIUM",
        status="RESOLVED",
        title_en="Streetlight restoration verified in Loha",
        title_mr="लोहा येथे पथदिवे पुनर्स्थापना पडताळली",
        title_hi="लोहा में स्ट्रीटलाइट बहाली सत्यापित",
        body_en="Synthetic demo: streetlight repair has been completed and verified for the Loha town lanes.",
        body_mr="काल्पनिक डेमो: लोहा शहरातील गल्ल्यांमधील पथदिवे दुरुस्ती पूर्ण झाली आहे.",
        body_hi="कृत्रिम डेमो: लोहा कस्बे की गलियों में स्ट्रीटलाइट मरम्मत पूर्ण हो चुकी है।",
        eta_hours=-24,
    ),
    dict(
        id="demo-degloor-sanitation",
        zone="Degloor",
        category="C006",
        severity="LOW",
        status="SCHEDULED",
        title_en="Sanitation drive scheduled in Degloor",
        title_mr="देगलूरमध्ये स्वच्छता मोहीम नियोजित",
        title_hi="देगलूर में स्वच्छता अभियान निर्धारित",
        body_en="Synthetic demo: a special waste collection drive is scheduled for Degloor wards this week.",
        body_mr="काल्पनिक डेमो: या आठवड्यात देगलूरच्या प्रभागांत विशेष कचरा संकलन मोहीम नियोजित आहे.",
        body_hi="कृत्रिम डेमो: इस सप्ताह देगलूर के वार्डों में विशेष कचरा संग्रह अभियान निर्धारित है।",
        eta_hours=24,
    ),
    dict(
        id="demo-kandhar-drainage",
        zone="Kandhar",
        category="C008",
        severity="MEDIUM",
        status="IN_PROGRESS",
        title_en="Drainage clearance in progress in Kandhar",
        title_mr="कंधारमध्ये गटार सफाई सुरू",
        title_hi="कंधार में नाली सफाई जारी",
        body_en="Synthetic demo: blocked drains are being cleared in the Kandhar market area to prevent waterlogging.",
        body_mr="काल्पनिक डेमो: पाणी साचू नये म्हणून कंधार बाजार भागात अडलेली गटारे साफ केली जात आहेत.",
        body_hi="कृत्रिम डेमो: जलभराव रोकने के लिए कंधार बाजार क्षेत्र में अवरुद्ध नालियों की सफाई हो रही है।",
        eta_hours=12,
    ),
    dict(
        id="demo-kinwat-busstop",
        zone="Kinwat",
        category="C021",
        severity="LOW",
        status="SCHEDULED",
        title_en="Bus shelter inspection in Kinwat",
        title_mr="किनवट येथे बस थांबा तपासणी",
        title_hi="किनवट में बस शेल्टर निरीक्षण",
        body_en="Synthetic demo: an inspection of the Kinwat bus shelter roof and seating is scheduled.",
        body_mr="काल्पनिक डेमो: किनवट बस थांब्याच्या छताची आणि बैठकीची तपासणी नियोजित आहे.",
        body_hi="कृत्रिम डेमो: किनवट बस शेल्टर की छत और बैठक व्यवस्था का निरीक्षण निर्धारित है।",
        eta_hours=18,
    ),
]


async def seed_demo():
    if os.getenv("MODE", "development") != "development":
        raise ValueError("development only")
    async with sessions.begin() as db:
        pack = await current(db)
        zones = set(await active_zones(db, pack))
        created = skipped = 0
        for item in DEMO:
            if await db.get(RegionalAdvisory, item["id"]):
                skipped += 1
                continue
            if item["zone"] not in zones:
                skipped += 1
                continue
            cat = (
                await db.execute(
                    select(Category)
                    .join(Department)
                    .where(
                        Department.pack == pack,
                        Department.zone == item["zone"],
                        Category.code == item["category"],
                    )
                )
            ).scalar_one_or_none()
            if cat is None or cat.sensitive or cat.hidden:
                skipped += 1
                continue
            dept = await db.get(Department, cat.department)
            verifier = await db.scalar(
                select(User)
                .where(
                    User.role.in_(["officer", "supervisor"]),
                    User.dept == dept.code,
                    (User.zone == item["zone"]) | (User.role == "supervisor"),
                )
                .order_by(User.role.asc(), User.id)
                .limit(1)
            )
            if verifier is None:
                skipped += 1
                continue
            at = now()
            adv = RegionalAdvisory(
                id=item["id"],
                pack=pack,
                zone=item["zone"],
                department=dept.code,
                category=item["category"],
                severity=item["severity"],
                status=item["status"],
                estimated_completion_at=at + timedelta(hours=item["eta_hours"]),
                published=True,
                version=1,
                updated=at,
                verified_by=verifier.id,
                verified_at=at,
                resolved_at=at if item["status"] == "RESOLVED" else None,
                confirm_count=0,
                title_en=item["title_en"],
                title_mr=item["title_mr"],
                title_hi=item["title_hi"],
                body_en=item["body_en"],
                body_mr=item["body_mr"],
                body_hi=item["body_hi"],
            )
            db.add(adv)
            await db.flush()
            audit = Audit(
                id=uid(),
                actor=verifier.id,
                ref=None,
                trace=adv.id,
                decision=dict(
                    rule=pack,
                    state=adv.status,
                    version=adv.version,
                    reason="demo seed advisory",
                    model="human-review",
                    confidence=None,
                    evidence=[],
                    advisory=adv.id,
                    zone=adv.zone,
                    department=adv.department,
                    action="seed",
                ),
            )
            db.add(audit)
            await db.flush()
            adv.audit_id = audit.id
            created += 1
    result = dict(seeded=created, skipped=skipped)
    print(result)
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--seed-demo", action="store_true")
    args = cli.parse_args()
    if args.seed_demo:

        async def run():
            try:
                await seed_demo()
            finally:
                await engine.dispose()

        asyncio.run(run())
