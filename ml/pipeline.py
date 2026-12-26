"""Local, data-only linear classifier registry. No object deserialization."""

import argparse
import hashlib
import json
import os
from functools import lru_cache
from pathlib import Path

from services.api.app.importer import FIX, parse
from services.api.app.privacy import mask

ROOT = Path("artifacts")


def split(rows):
    ordered = sorted(rows, key=lambda r: r["opened"])
    cut = int(0.8 * len(ordered))
    test = ordered[cut:]
    held = {r["group"] for r in test}
    return [
        r
        for r in ordered[:cut]
        if r["group"] not in held and r["opened"] < test[0]["opened"]
    ], test


@lru_cache(maxsize=1)
def encoder():
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(
        os.environ["E5_PATH"],
        local_files_only=True,
        trust_remote_code=False,
        device="cpu",
    )


def embeddings(texts, prefix="query"):
    return encoder().encode(
        [prefix + ": " + mask(x).text for x in texts],
        normalize_embeddings=True,
        batch_size=8,
    )


def dataset(folder):
    digest, _, cats, history = parse(folder)
    labels = {v.id: k[0] for k, v in cats.items() if not (v.sensitive or v.hidden)}
    rows = []
    for h in history.values():
        p = mask(h.description)
        if h.category not in labels or p.risky:
            continue
        rows.append(
            dict(
                text=p.text,
                label=labels[h.category],
                opened=h.opened,
                group=p.text.lower().strip(),
            )
        )
    return digest, rows


def vectorizer(vocab=None):
    from sklearn.feature_extraction.text import TfidfVectorizer

    return TfidfVectorizer(
        analyzer="char", ngram_range=(2, 5), max_features=25000, vocabulary=vocab
    )


def train(folder=FIX, e5=False):
    import sklearn
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import classification_report

    digest, rows = dataset(folder)
    demo = folder.resolve() == FIX.resolve()
    if demo:
        train_rows, test = rows, []
    elif len(rows) < 30:
        raise ValueError("insufficient history")
    else:
        # Hold out one later template per class, remove all copies from training.
        ordered = sorted(rows, key=lambda r: r["opened"])
        cutoff = ordered[int(len(rows) * 0.8)]["opened"]
        hold = {r["label"]: r["group"] for r in ordered if r["opened"] >= cutoff}
        train_rows = [
            r
            for r in ordered
            if r["opened"] < cutoff and r["group"] not in hold.values()
        ]
        test = [
            r for r in ordered if r["opened"] >= cutoff and r["group"] in hold.values()
        ]
    texts = [r["text"] for r in train_rows]
    y = [r["label"] for r in train_rows]
    if len(set(y)) < 2:
        raise ValueError("insufficient classes")
    meta = dict(
        pack=digest,
        usage="DEMO_ONLY",
        method="E5" if e5 else "char",
        seed=41,
        sklearn=sklearn.__version__,
        rows=len(y),
        holdout=len(test),
        threshold=0.90,
        calibration="none",
        metrics=None,
    )
    model = {}
    if e5:
        x = embeddings(texts)
        meta["encoder"] = os.environ["E5_VERSION"]
    else:
        v = vectorizer()
        x = v.fit_transform(texts)
        model.update(
            vocab={k: int(i) for k, i in v.vocabulary_.items()}, idf=v.idf_.tolist()
        )
    clf = LogisticRegression(random_state=41, max_iter=500).fit(x, y)
    model.update(
        classes=clf.classes_.tolist(),
        coef=clf.coef_.tolist(),
        bias=clf.intercept_.tolist(),
    )
    if test:
        samples = [r["text"] for r in test]
        scores = clf.predict_proba(embeddings(samples) if e5 else v.transform(samples))
        pred = clf.classes_[scores.argmax(axis=1)]
        truth = [r["label"] for r in test]
        confident = scores.max(axis=1) >= 0.9
        meta["metrics"] = classification_report(
            truth, pred, output_dict=True, zero_division=0
        )
        meta["coverage"] = float(confident.mean())
        meta["precision"] = (
            float(
                (pred[confident] == __import__("numpy").array(truth)[confident]).mean()
            )
            if confident.any()
            else None
        )
    ROOT.mkdir(exist_ok=True)
    blob = json.dumps(dict(meta=meta, model=model), sort_keys=True).encode()
    version = hashlib.sha256(blob).hexdigest()
    (ROOT / (version + ".json")).write_bytes(blob)
    (ROOT / (meta["method"] + ".sha256")).write_text(version)
    return dict(version=version, **meta)


@lru_cache(maxsize=2)
def load(version):
    if len(version) != 64 or set(version) - set("0123456789abcdef"):
        raise ValueError("invalid version")
    file = ROOT / (version + ".json")
    if file.is_symlink() or file.stat().st_size > 50000000:
        raise ValueError("invalid file")
    blob = file.read_bytes()
    if hashlib.sha256(blob).hexdigest() != version:
        raise ValueError("invalid hash")
    return json.loads(blob)


def predict(text, pack, active, version=None):
    version = version or os.getenv("MODEL_VERSION")
    if not version:
        return None
    import numpy as np
    from scipy.special import softmax

    data = load(version)
    m, meta = data["model"], data["meta"]
    if pack != meta["pack"]:
        return None
    if meta["method"] == "E5":
        if meta["encoder"] != os.getenv("E5_VERSION"):
            return None
        x = embeddings([text])
    else:
        v = vectorizer(m["vocab"])
        v.idf_ = np.array(m["idf"])
        x = v.transform([mask(text).text])
        if not x.nnz:
            return None
    z = (x @ np.array(m["coef"]).T + m["bias"])[0]
    p = softmax([0, z[0]] if len(z) == 1 else z)
    code = m["classes"][int(p.argmax())]
    return dict(
        category=code if code in active and max(p) >= meta["threshold"] else None,
        confidence=float(max(p)),
        version=version,
        usage=meta["usage"],
    )


def sla_model(rows):
    # Only completed observation windows, features frozen at intake.
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import average_precision_score, brier_score_loss

    if len(rows) < 100:
        return None
    train, test = split(rows)
    cutoff = test[0]["opened"]
    train = [r for r in train if r["observed"] <= cutoff]

    def features(part):
        x, y = [], []
        for r in part:
            end = r["resolved"]
            if not end and r["observed"] < r["deadline"]:
                continue
            y.append(int(not end or end > r["deadline"]))
            x.append(
                [
                    r["opened"].hour,
                    r["backlog_at_open"],
                    (r["deadline"] - r["opened"]).total_seconds() / 3600,
                ]
            )
        return x, y

    x, y = features(train)
    tx, ty = features(test)
    if len(set(y)) < 2 or len(set(ty)) < 2:
        return None
    model = LogisticRegression(max_iter=500).fit(x, y)
    p = model.predict_proba(tx)[:, 1]
    return dict(
        pr_auc=average_precision_score(ty, p),
        brier=brier_score_loss(ty, p),
        coef=model.coef_.tolist(),
        bias=model.intercept_.tolist(),
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("action", choices=["train", "evaluate", "pii"])
    cli.add_argument("--folder", type=Path, default=FIX)
    cli.add_argument("--e5", action="store_true")
    args = cli.parse_args()
    if args.action == "train":
        print(json.dumps(train(args.folder, args.e5)))
    elif args.action == "evaluate":
        v = (ROOT / ("E5.sha256" if args.e5 else "char.sha256")).read_text().strip()
        print(json.dumps(load(v)["meta"]))
    else:
        for kind, examples in {
            "PERSON": ["मी आशा", "मेरा नाम सीता", "my name is Sam"],
            "EMAIL": ["hi a@example.invalid"],
            "PHONE": ["पानी 9876543210"],
        }.items():
            print(
                kind,
                sum(f"[{kind}_" in mask(t).text for t in examples),
                "/",
                len(examples),
                "synthetic detections",
            )
