"""Read-only participant snapshots. Test cases never enter the importer."""

import csv
import hashlib
import io
import os
import re
from datetime import timedelta
from pathlib import Path

from .db import Category, uid


def check(ok, msg):
    if not ok:
        raise ValueError(msg)


def valid(field, value):
    kind = field["type"]
    rule = field["constraint"]
    if kind == "integer":
        lo, hi = map(int, rule.split(".."))
        return type(value) is int and lo <= value <= hi
    if kind == "boolean":
        return type(value) is bool
    if kind == "text":
        return isinstance(value, str) and 0 < len(value.strip()) <= 500
    return isinstance(value, str) and value in rule.split("|")


def missing(meta, answers):
    return [
        k for k, f in meta.get("questions", {}).items() if not valid(f, answers.get(k))
    ]


def evaluate(cat, submitted, answers):
    m = cat.policy_data
    return dict(
        dept=m["department_id"],
        due=submitted + timedelta(hours=cat.hours),
        review=m["review"],
        protected=cat.hidden or cat.sensitive,
        missing=missing(m, answers),
        evidence=m["evidence"],
        windows=m["windows"],
    )


def load(version, invalid=None, root=None):
    check(version in ("V2", "V3", "V4"), "unknown snapshot")
    root = Path(root or os.getenv("POLICY_ROOT", "HackFusion_Policy_Updates"))
    digest = hashlib.sha256(version.encode())

    def rows(name, keys, columns):
        path = root / version / (name + ".csv")
        if invalid and name == "grievance_category_master":
            check(
                version == "V3"
                and invalid
                in (
                    "duplicate_id",
                    "unknown_department",
                    "unknown_field",
                    "unsafe_closure",
                ),
                "invalid fixture",
            )
            path = root / "invalid_V3" / (invalid + ".csv")
        raw = path.read_bytes()
        digest.update(len(raw).to_bytes(8, "big") + raw)
        reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")), strict=True)
        headers = reader.fieldnames or []
        check(
            len(headers) == len(set(headers))
            and set(columns.split() + keys.split()) <= set(headers),
            name + ":1 invalid headers",
        )
        seen = set()
        for r in reader:
            line = f"{name}:{reader.line_num} "
            check(None not in r and None not in r.values(), line + "malformed row")
            key = tuple(r[k] for k in keys.split())
            check(all(key) and key not in seen, line + "duplicate or empty key")
            seen.add(key)
            yield r, line

    def flag(v):
        check(v in ("True", "False"), line + "invalid boolean")
        return v == "True"

    def days(r):
        check(
            bool(re.fullmatch(r"[1-9]\d{0,2}", r["sla_days"])),
            line + "invalid deadline",
        )
        return int(r["sla_days"])

    depts, names, fields, local, cats = {}, {}, {}, {}, {}
    for r, line in rows(
        "department_directory",
        "department_id",
        "department_name jurisdiction_mapping mock_webhook_id is_real_contact",
    ):
        d = r["department_id"]
        zones = r["jurisdiction_mapping"].partition(": ")[2].split("; ")
        check(
            re.fullmatch("D[0-9]{3}", d)
            and not flag(r["is_real_contact"])
            and len(set(zones)) == len(zones) == 16
            and all(z.isalpha() for z in zones)
            and r["mock_webhook_id"] == "MOCK-WEBHOOK-" + d,
            line + "invalid mock department",
        )
        names[d] = r["department_name"]
        for z in zones:
            depts[d, z] = uid()
    for r, line in rows("fields", "field_id", "prompt type constraint"):
        t, x = r["type"], r["constraint"]
        check(
            r["prompt"].strip()
            and (
                (t in ("boolean", "text") and not x)
                or (
                    t == "integer"
                    and re.fullmatch(r"-?\d+\.\.-?\d+", x)
                    and int(x.split("..")[0]) <= int(x.split("..")[1])
                )
                or (
                    t == "enum"
                    and all(x.split("|"))
                    and len(set(x.split("|"))) == len(x.split("|"))
                )
            ),
            line + "invalid field constraint",
        )
        fields[r["field_id"]] = r
    for r, line in rows(
        "local_rules", "category_id taluka", "department_id sla_days require_review"
    ):
        z, d = r["taluka"], r["department_id"]
        check((d, z) in depts, line + "unknown department or taluka")
        local[r["category_id"], z] = (d, days(r), flag(r["require_review"]), line)
    cols = "category subcategory responsible_department_id responsible_department default_assignee default_priority sla_days sensitive identity_hiding auto_resolution_allowed required_fields"
    if version != "V2":
        cols += " evidence_mode"
    if version == "V4":
        cols += " escalation_hours"
    for r, line in rows("grievance_category_master", "category_id", cols):
        code, dept = r["category_id"], r["responsible_department_id"]
        check(
            dept in names and names[dept] == r["responsible_department"],
            line + "unknown department",
        )
        s, h, a = [
            flag(r[k])
            for k in ("sensitive", "identity_hiding", "auto_resolution_allowed")
        ]
        check(not (s or h) or not a, line + "unsafe closure")
        required = r["required_fields"].split("|") if r["required_fields"] else []
        check(
            set(required) <= fields.keys() and len(set(required)) == len(required),
            line + "unknown field or repeated field",
        )
        mode = r.get("evidence_mode", "original")
        windows = r.get("escalation_hours", "24|12")
        check(
            (version == "V2" or mode in ("before_after", "officer_note"))
            and re.fullmatch(r"[1-9]\d{0,3}\|[1-9]\d{0,3}", windows),
            line + "invalid evidence or escalation",
        )
        for z in zones:
            d, n, review, _ = local.get((code, z), (dept, days(r), False, line))
            check((d, z) in depts, line + "invalid jurisdiction")
            meta = dict(
                version=version,
                category=r["category"],
                subcategory=r["subcategory"],
                default_priority=r["default_priority"],
                department_id=d,
                responsible_department=names[d],
                default_assignee=r["default_assignee"]
                if d == dept
                else names[d] + " - Duty Officer (Demo)",
                review=s or h or not a or review,
                questions={k: fields[k] for k in required},
                evidence=mode,
                windows=list(map(int, windows.split("|"))),
            )
            cats[code, z] = Category(
                id=uid(),
                department=depts[d, z],
                code=code,
                sensitive=s,
                hidden=h,
                eligible=a and not review,
                hours=n * 24,
                policy_data=meta,
            )
    for key, row in local.items():
        check(key in cats, row[-1] + "unknown category")
    check(
        len(names) == 28
        and len(cats) == (int(version[1]) + 2) * 160
        and len(local) == len(cats) // 4
        and len(fields) == int(version[1]) * 2,
        "incomplete snapshot",
    )
    return digest.hexdigest(), depts, cats
