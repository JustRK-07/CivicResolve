import json
from datetime import datetime, timedelta
from pathlib import Path

from services.api.app.importer import parse

from .pipeline import ROOT, sla_model


def evaluate(folder):
    digest, _, cats, history = parse(folder)
    hours = {c.id: c.hours for c in cats.values() if not (c.sensitive or c.hidden)}
    data = []
    for h in history.values():
        if h.category not in hours or not h.outcome or not h.outcome["resolved"]:
            continue
        end = datetime.fromisoformat(h.outcome["resolved"]).replace(
            tzinfo=h.opened.tzinfo
        )
        data.append(
            dict(
                opened=h.opened,
                observed=end,
                resolved=end,
                deadline=h.opened + timedelta(hours=hours[h.category]),
                group=h.description,
                backlog_at_open=0,
            )
        )
    result = sla_model(data)
    report = dict(pack=digest, usage="DEMO_ONLY", completed=len(data), model=result)
    ROOT.mkdir(exist_ok=True)
    (ROOT / "sla.json").write_text(json.dumps(report))
    return report


if __name__ == "__main__":
    print(evaluate(Path("Datasets")))
