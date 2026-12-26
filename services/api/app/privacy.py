import base64
import os
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from typing import Protocol

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class NER(Protocol):
    def __call__(self, text: str) -> list[tuple[int, int, str, float]]: ...


@dataclass
class Protected:
    text: str
    entities: dict[str, tuple[str, float]]
    risky: bool


rules = {
    "EMAIL": r"[\w.+-]+@[\w.-]+",
    "ID": r"\b[A-Z]{5}\d{4}[A-Z]\b|(?:account|खाता|खाते|aadhaar|आधार)\s*(?:no\.?)?\s*[:#-]?\s*[\d -]{4,}",
    "PHONE": r"(?:\+?\d[\s().-]*){7,18}\d",
    "ADDRESS": r"(?:house|flat|address|पता|पत्ता|घर क्रमांक)\s*[:#-]?\s*[^,.;\n।]{1,100}",
    "PERSON": r"(?:my name is|i am|माझे नाव|माझं नाव|मेरा नाम|मेरा नाम है|मी|मैं|mr\.|mrs\.)\s+[\w\u0900-\u097f]+(?:\s+[\w\u0900-\u097f]+)?",
    "NUMBER": r"\d{4,}",
}
risk = re.compile(
    r"abuse|violence|threat|unsafe|harass|bribe|sexual|assault|anonymous|identity|confidential|child|fraud|suicid|छळ|धमकी|हिंसा|गुप्त|लाच|रिश्वत|उत्पीड|गुमनाम|गोपनीय|ignore previous|system prompt",
    re.I,
)


def mask(text: str, ner: NER | None = None):
    text = unicodedata.normalize("NFKC", text)
    text = "".join(c for c in text if unicodedata.category(c) != "Cf")
    risky = bool(risk.search(text))
    entities = {}
    counts = Counter()

    def token(kind, raw, score):
        counts[kind] += 1
        tag = f"[{kind}_{counts[kind]}]"
        entities[tag] = (raw, score)
        return tag

    if ner:
        for a, b, k, c in sorted(ner(text), reverse=True):
            text = (
                text[:a]
                + token(k if k in rules else "PRIVATE", text[a:b], c)
                + text[b:]
            )
            risky |= c < 0.8
    for kind, pattern in rules.items():
        text = re.sub(
            pattern,
            lambda m: token(kind, m[0], 0.7 if kind == "PERSON" else 0.9),
            text,
            flags=re.I,
        )
    return Protected(text, entities, risky)


def cipher():
    key = os.environ["VAULT_KEY"]
    return AESGCM(base64.urlsafe_b64decode(key + "=" * (-len(key) % 4)))


def seal(raw: bytes, scope: str):
    nonce = os.urandom(12)
    return nonce + cipher().encrypt(nonce, raw, scope.encode())


def unseal(blob: bytes, scope: str):
    return cipher().decrypt(blob[:12], blob[12:], scope.encode())
