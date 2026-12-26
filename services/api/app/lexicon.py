"""Suggestions, never the authority for policy flags.

Patterns use explicit boundaries: ASCII alternatives get a leading word
boundary (so "ration" no longer matches inside "corporation"), Devanagari
alternatives get a leading script lookbehind, and stems that false-trigger
inside longer words ("दिवा" in "दिवाळी", "water" in "waterlogging") get a
targeted guard. More specific categories are listed before the generic water
entry so "waterlogging"/"drain water" resolve to drainage, not supply.
"""

import re

phrases = {
    "C001": r"\bpothole|खड्ड|गड्ढ",
    "C002": r"\bsidewalk|\bfootpath|फुटपाथ",
    "C003": r"\bpipeline|\bleaking pipe\b|\bpipe\b|पाइप|गळती",
    "C005": r"\bdirty water\b|\bquality of water\b|दूषित|गंदा पानी",
    "C008": r"\bdrain|नाली|गटार",
    "C027": r"\bflood",
    "C004": r"\bwater(?!log)|पाणी|पानी|paani|pani",
    "C006": r"\bwaste collection|\bgarbage|कचरा",
    "C007": r"\bdumping|\blitter",
    "C009": r"\bstreet ?light|दिवा(?![\u0900-\u097f])",
    "C010": r"\bexposed wire|\belectric shock",
    "C011": r"\bhealth cent",
    "C012": r"\bsanitation",
    "C013": r"\bcertificate|प्रमाणपत्र",
    "C014": r"\bland record",
    "C015": r"\bpanchayat|पंचायत",
    "C016": r"\bpublic park",
    "C017": r"\bharass|छळ|उत्पीड",
    "C018": r"\bchild|बाल",
    "C019": r"\bwelfare",
    "C020": r"\bschool|शाळा",
    "C021": r"\bbus stop|\bbus shelter",
    "C022": r"\bagricultur",
    "C023": r"\bcanal|\birrigation",
    "C024": r"\bveterinary",
    "C025": r"\bration",
    "C026": r"\bthreat|धमकी",
    "C028": r"\bwrong department|चुकीच्या विभाग|गलत विभाग",
    "C029": r"\brepeated unresolved",
    "C030": r"\bconfidential medical",
}


def suggest(text):
    return next((k for k, v in phrases.items() if re.search(v, text, re.I)), None)


def keywords():
    """Lowercased literal keyword tokens from the table. Callers pass these to
    privacy.mask(protect=…) so civic nouns and category words survive masking
    instead of being eaten by the bare-pronoun PERSON rule."""
    out = set()
    for value in phrases.values():
        for alt in value.split("|"):
            alt = re.sub(r"\\[bB]|\(\?!log\)|\(\?![^)]*\)|\(\?<![^)]*\)", "", alt)
            alt = alt.strip().casefold()
            if alt and alt.isprintable():
                out.add(alt)
    return frozenset(out)
