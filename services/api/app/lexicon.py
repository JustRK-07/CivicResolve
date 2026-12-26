"""Suggestions, never the authority for policy flags."""

import re

phrases = {
    "C001": "pothole|खड्ड|गड्ढ",
    "C002": "sidewalk|footpath|फुटपाथ",
    "C003": "pipeline|leaking pipe|पाइप|गळती",
    "C005": "dirty water|quality of water|दूषित|गंदा पानी",
    "C004": "water|पाणी|पानी|paani|pani",
    "C006": "waste collection|garbage|कचरा",
    "C007": "dumping|litter",
    "C008": "drain|नाली|गटार",
    "C009": "street ?light|दिवा",
    "C010": "exposed wire|electric shock",
    "C011": "health cent",
    "C012": "sanitation",
    "C013": "certificate|प्रमाणपत्र",
    "C014": "land record",
    "C015": "panchayat|पंचायत",
    "C016": "public park",
    "C017": "harass|छळ|उत्पीड",
    "C018": "child|बाल",
    "C019": "welfare",
    "C020": "school|शाळा",
    "C021": "bus stop|bus shelter",
    "C022": "agricultur",
    "C023": "canal|irrigation",
    "C024": "veterinary",
    "C025": "ration",
    "C026": "threat|धमकी",
    "C027": "flood",
    "C028": "wrong department|चुकीच्या विभाग|गलत विभाग",
    "C029": "repeated unresolved",
    "C030": "confidential medical",
}


def suggest(text):
    return next((k for k, v in phrases.items() if re.search(v, text, re.I)), None)
