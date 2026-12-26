import pytest

import ml.pipeline as ml


def test_model(tmp_path, monkeypatch):
    monkeypatch.setattr(ml, "ROOT", tmp_path)
    m = ml.train()
    assert m["metrics"] is None and m["usage"] == "DEMO_ONLY"
    v = m["version"]
    assert ml.predict("पाणी नाही", m["pack"], set(), v)["category"] is None
    assert ml.predict("xxx", m["pack"], {"water"}, v) is None
    ml.load.cache_clear()
    (tmp_path / (v + ".json")).write_text("{}")
    with pytest.raises(ValueError):
        ml.load(v)


def test_holdout():
    train, test = ml.split([dict(group=i % 8, opened=i) for i in range(10)])
    assert max(x["opened"] for x in train) < min(x["opened"] for x in test)
    assert not {x["group"] for x in train} & {x["group"] for x in test}
    assert ml.sla_model([]) is None
