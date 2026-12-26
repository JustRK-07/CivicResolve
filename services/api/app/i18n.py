"""Per-message language detection and grounded EN/MR/HI chatbot replies.

Every bot string is a template in this module; facts are always filled from
database state, never invented. Clients use the same `lang` code for TTS.
"""

import re

LANGS = ("en", "mr", "hi")

# Devanagari markers chosen to be distinctive per language. Shared words
# (समस्या, प्रकार, विभाग, अधिकारी, लोक) are deliberately left out of both sets.
_MR_DEV = re.compile(
    r"पाणी|नाही|आहे|आहेत|आहोत|माझ|आमच्या|पावती|करा|करत|झाल|होत|येत|नको|"
    r"पाहिजे|किती|कोणता|कोणती|कुठे|तक्रार|धोरण|काय|मध्ये|जवळ|सुरू|दुरुस्त|"
    r"खड्डे|रस्त|उजेड|कचरा|गटार|परिसर|स्थिती|मदत|तातडीचे|लोकांना|मिळाले|"
    r"पुष्टी|तपासा|कधी|कसे|कशी|रडार|धोका|जोखीम|सहभागी|सारख|पुरावा|आक्षेप|नोंदव"
)
_HI_DEV = re.compile(
    r"है|हैं|नहीं|हुआ|हुई|हुए|करें|करो|किया|गया|गई|रहा|रही|रहे|चाहिए|"
    r"कितना|कितनी|कितने|कौन|कहाँ|शिकायत|सड़क|गड्ढा|बिजली|कूड़ा|नाला|इलाका|"
    r"स्थिति|क्या|क्यों|कैसे|कब|होगा|समाधान|जाँच|पुष्टि|दर्ज|तुरंत|"
    r"समय|सीमा|जोखिम|जुड़|जोड़|शामिल|सहमति"
)
# Romanised code-mixed hints.
_MR_ROMAN = re.compile(
    r"\b(?:ahe|aahe|ahet|madhe|madhye|yet|yete|kiti|kuthe|majha|mazha|"
    r"amchya|pahije|nako|durust|rasta|khadda|porisar|parisar|sahbhagi|"
    r"purava|doka|dhoka)\b",
    re.I,
)
_HI_ROMAN = re.compile(
    r"\b(?:hai|hain|nahin|nahi|karo|karen|kijiye|chahiye|kitna|kitne|kaun|"
    r"kahan|shikayat|sadak|gaddha|bijli|kachra|naali|nala|ilaka|samay|seema|"
    r"madad|samadhan|kya|kyun|kaise|kab|mein|raha|rahi|rahe|pani|paani|"
    r"jankari|purava)\b",
    re.I,
)
_DEVANAGARI = re.compile(r"[\u0900-\u097f]")


def detect_lang(text: str | None, fallback: str = "en", hint: str | None = None) -> str:
    """Pick mr/hi/en from the message text.

    Clear script/code-mix markers win; otherwise an explicit voice/STT `hint`
    wins, then plain Latin text is English and neutral text keeps `fallback`.
    """
    if fallback not in LANGS:
        fallback = "en"
    if hint not in LANGS:
        hint = None
    if not text or not text.strip():
        return hint or fallback
    if _DEVANAGARI.search(text):
        mr = len(_MR_DEV.findall(text))
        hi = len(_HI_DEV.findall(text))
        if mr > hi:
            return "mr"
        if hi > mr:
            return "hi"
        # Script alone is ambiguous: prefer the voice hint, then conversation lang.
        if hint:
            return hint
        return fallback if fallback in ("mr", "hi") else "hi"
    cleaned = re.sub(r"CR-[0-9A-Fa-f]{16}", " ", text)
    mr = len(_MR_ROMAN.findall(cleaned))
    hi = len(_HI_ROMAN.findall(cleaned))
    if mr:
        mr += 1  # distinctive Marathi roman forms outweigh generic "nahi"
    if mr > hi:
        return "mr"
    if hi > mr:
        return "hi"
    if hint:
        return hint
    if re.search(r"[A-Za-z]{2,}", cleaned):
        return "en"
    return fallback


CATEGORY_LABELS: dict[str, dict[str, str]] = {
    "C001": {
        "en": "Potholes / damaged roads",
        "mr": "खड्डे / खराब रस्ते",
        "hi": "गड्ढे / खराब सड़कें",
    },
    "C002": {
        "en": "Footpath / sidewalk damage",
        "mr": "पदपथ / फूटपाथ खराब",
        "hi": "फुटपाथ / साइडवॉक क्षतिग्रस्त",
    },
    "C003": {
        "en": "Pipeline leakage",
        "mr": "पाइपलाइन गळती",
        "hi": "पाइपलाइन रिसाव",
    },
    "C004": {
        "en": "Irregular water supply",
        "mr": "अनियमित पाणीपुरवठा",
        "hi": "अनियमित जल आपूर्ति",
    },
    "C005": {
        "en": "Water quality concern",
        "mr": "पाण्याची गुणवत्ता तक्रार",
        "hi": "पानी की गुणवत्ता संबंधी शिकायत",
    },
    "C006": {
        "en": "Missed waste collection",
        "mr": "कचरा संकलन चुकले",
        "hi": "कचरा संग्रहण छूट गया",
    },
    "C007": {
        "en": "Open dumping / litter",
        "mr": "उघड्यावर कचरा टाकणे",
        "hi": "खुले में कचरा फेंकना",
    },
    "C008": {
        "en": "Blocked drainage",
        "mr": "गटार अडलेले",
        "hi": "नाली अवरुद्ध",
    },
    "C009": {
        "en": "Streetlight not working",
        "mr": "पथदिवे बंद",
        "hi": "स्ट्रीट लाइट बंद",
    },
    "C010": {
        "en": "Exposed wire / electrical hazard",
        "mr": "उघड्या तारा / विद्युत धोका",
        "hi": "खुली तारें / बिजली का खतरा",
    },
    "C011": {
        "en": "Public health centre facility issue",
        "mr": "आरोग्य केंद्र सुविधा तक्रार",
        "hi": "सार्वजनिक स्वास्थ्य केंद्र सुविधा समस्या",
    },
    "C012": {
        "en": "Unsafe public sanitation condition",
        "mr": "अस्वच्छ सार्वजनिक स्वच्छता",
        "hi": "असुरक्षित सार्वजनिक स्वच्छता स्थिति",
    },
    "C013": {
        "en": "Delayed certificate / record service",
        "mr": "प्रमाणपत्र / नोंद सेवा उशिरा",
        "hi": "प्रमाणपत्र / रिकॉर्ड सेवा में देरी",
    },
    "C014": {
        "en": "Land record correction request",
        "mr": "जमीन नोंद दुरुस्ती विनंती",
        "hi": "भूमि रिकॉर्ड सुधार अनुरोध",
    },
    "C015": {
        "en": "Gram panchayat service issue",
        "mr": "ग्रामपंचायत सेवा तक्रार",
        "hi": "ग्राम पंचायत सेवा समस्या",
    },
    "C016": {
        "en": "Public park / public space maintenance",
        "mr": "सार्वजनिक उद्यान / जागा देखभाल",
        "hi": "सार्वजनिक पार्क / स्थान रखरखाव",
    },
    "C017": {
        "en": "Women safety / harassment concern",
        "mr": "महिला सुरक्षा / छळ तक्रार",
        "hi": "महिला सुरक्षा / उत्पीड़न शिकायत",
    },
    "C018": {
        "en": "Child safety / protection concern",
        "mr": "बाल सुरक्षा तक्रार",
        "hi": "बाल सुरक्षा / संरक्षण शिकायत",
    },
    "C019": {
        "en": "Welfare scheme application delay",
        "mr": "कल्याण योजना अर्ज उशिरा",
        "hi": "कल्याण योजना आवेदन में देरी",
    },
    "C020": {
        "en": "Government school infrastructure issue",
        "mr": "सरकारी शाळा पायाभूत सुविधा",
        "hi": "सरकारी स्कूल बुनियादी ढांचा समस्या",
    },
    "C021": {
        "en": "Bus stop / public transport facility issue",
        "mr": "बसथांबा / सार्वजनिक वाहतूक सुविधा",
        "hi": "बस स्टॉप / सार्वजनिक परिवहन सुविधा समस्या",
    },
    "C022": {
        "en": "Agricultural extension service request",
        "mr": "कृषी विस्तार सेवा विनंती",
        "hi": "कृषि विस्तार सेवा अनुरोध",
    },
    "C023": {
        "en": "Irrigation support / canal maintenance",
        "mr": "सिंचन मदत / कालवा देखभाल",
        "hi": "सिंचाई सहायता / नहर रखरखाव",
    },
    "C024": {
        "en": "Veterinary service access issue",
        "mr": "पशुवैद्यकीय सेवा तक्रार",
        "hi": "पशु चिकित्सा सेवा समस्या",
    },
    "C025": {
        "en": "Ration shop service grievance",
        "mr": "धान्य दुकान सेवा तक्रार",
        "hi": "राशन दुकान सेवा शिकायत",
    },
    "C026": {
        "en": "Threat / immediate public safety concern",
        "mr": "धमकी / तात्काळ सार्वजनिक सुरक्षा",
        "hi": "धमकी / तत्काल सार्वजनिक सुरक्षा खतरा",
    },
    "C027": {
        "en": "Localised flooding / storm damage",
        "mr": "स्थानिक पूर / वादळ नुकसान",
        "hi": "स्थानीय बाढ़ / तूफान क्षति",
    },
    "C028": {
        "en": "Complaint routed to wrong department",
        "mr": "तक्रार चुकीच्या विभागाकडे",
        "hi": "शिकायत गलत विभाग को भेजी गई",
    },
    "C029": {
        "en": "Repeated unresolved civic issue",
        "mr": "वारंवार न सुटलेली नागरी समस्या",
        "hi": "बार-बार हल न हुई नागरिक समस्या",
    },
    "C030": {
        "en": "Confidential medical-service access concern",
        "mr": "गोपनीय वैद्यकीय सेवा प्रवेश तक्रार",
        "hi": "गोपनीय चिकित्सा सेवा पहुँच शिकायत",
    },
}


def category_label(code: str, lang: str = "en", fallback: str = "") -> str:
    row = CATEGORY_LABELS.get(code or "")
    if row:
        return row.get(lang) or row["en"]
    return fallback or code


def category_variants(code: str, fallback: str = "") -> set[str]:
    row = CATEGORY_LABELS.get(code or "")
    values = {fallback} if fallback else set()
    if row:
        values.update(row.values())
    return {v for v in values if v}


STATE_LABELS = {
    "SUBMITTED": ("Submitted", "सादर केले", "दर्ज हुई"),
    "TRIAGED": ("Triaged", "तपासले", "जाँच हुई"),
    "ASSIGNED": ("Assigned", "विभागाकडे पाठवले", "विभाग को भेजी"),
    "HUMAN_REVIEW": (
        "Manual review",
        "अधिकाऱ्यांकडे तपासणीसाठी",
        "अधिकारी की समीक्षा",
    ),
    "IN_PROGRESS": ("In progress", "काम सुरू", "कार्य जारी"),
    "RESOLVED": (
        "Awaiting citizen confirmation",
        "नागरिकाच्या पुष्टीची प्रतीक्षा",
        "नागरिक की पुष्टि बाकी है",
    ),
    "CLOSED": ("Closed", "बंद", "बंद"),
    "REOPENED": ("Reopened", "पुन्हा उघडले", "दोबारा खुली"),
}

LEVEL_LABELS = {
    "overdue": ("Overdue", "मुदत संपली", "समय सीमा पार"),
    "high": ("Due soon", "मुदत जवळ", "समय कम"),
    "watch": ("Watch", "लक्ष ठेवा", "नज़र रखें"),
    "low": ("Low", "कमी", "कम"),
}


def _pick(row: tuple[str, str, str], lang: str) -> str:
    return row[0 if lang == "en" else 1 if lang == "mr" else 2]


def state_label(state: str, lang: str = "en") -> str:
    return _pick(STATE_LABELS.get(state, (state, state, state)), lang)


def level_label(level: str, lang: str = "en") -> str:
    return _pick(LEVEL_LABELS.get(level, (level, level, level)), lang)


REPLIES: dict[str, dict[str, str]] = {
    "ask_category": {
        "en": "Choose a category.",
        "mr": "प्रकार निवडा.",
        "hi": "श्रेणी चुनें।",
    },
    "ask_zone": {
        "en": "Which area?",
        "mr": "कोणता परिसर?",
        "hi": "कौन सा इलाका?",
    },
    "ask_urgency": {
        "en": "How urgent is it?",
        "mr": "किती तातडीचे आहे?",
        "hi": "कितना ज़रूरी है?",
    },
    "ask_affected": {
        "en": "How many people are affected?",
        "mr": "किती लोक प्रभावित आहेत?",
        "hi": "कितने लोग प्रभावित हैं?",
    },
    "check_draft": {
        "en": "Check the masked draft before confirming.",
        "mr": "पुष्टी करण्यापूर्वी मसुदा तपासा.",
        "hi": "पुष्टि से पहले मसौदा जाँचें।",
    },
    "case_status": {
        "en": "Case {ref}: {state} · {dept}. Service deadline: {deadline}. Open the case card for the full timeline.",
        "mr": "तक्रार {ref}: {state} · {dept}. सेवेची अंतिम मुदत: {deadline}. संपूर्ण प्रवासासाठी तक्रार कार्ड उघडा.",
        "hi": "शिकायत {ref}: {state} · {dept}. सेवा की समय सीमा: {deadline}. पूरा विवरण शिकायत कार्ड में देखें।",
    },
    "dispute_hint": {
        "en": "Open the case card and confirm the dispute there.",
        "mr": "तक्रार कार्ड उघडून आक्षेप तिथे निश्चित करा.",
        "hi": "शिकायत कार्ड खोलकर वहीं आपत्ति दर्ज करें।",
    },
    "join_hint": {
        "en": "{count} people reported a similar issue nearby. Open the join card to follow it.",
        "mr": "जवळच {count} लोकांनी सारखी तक्रार केली आहे. सहभागी होण्यासाठी जॉइन कार्ड उघडा.",
        "hi": "आसपास {count} लोगों ने ऐसी ही शिकायत दर्ज की है। जुड़ने के लिए जॉइन कार्ड खोलें।",
    },
    "join_hint_generic": {
        "en": "A similar open report is nearby. Open the join card to follow it without adding evidence.",
        "mr": "जवळच एक सारखी खुली तक्रार आहे. पुरावा न जोडता पाठपुरावा करण्यासाठी जॉइन कार्ड उघडा.",
        "hi": "आसपास ऐसी ही एक खुली शिकायत है। सबूत जोड़े बिना फ़ॉलो करने के लिए जॉइन कार्ड खोलें।",
    },
    "no_similar": {
        "en": "No similar open reports were found right now.",
        "mr": "सध्या जवळची सारखी खुली तक्रार सापडली नाही.",
        "hi": "अभी आसपास ऐसी कोई खुली शिकायत नहीं मिली।",
    },
    "proof_hint": {
        "en": "Open your case card to compare before/after photos. Confirm if fixed, or reopen if the issue continues.",
        "mr": "पूर्वीचा आणि नंतरचा फोटो तुलना करण्यासाठी तक्रार कार्ड उघडा. दुरुस्त झाले असेल तर पुष्टी करा, नाहीतर पुन्हा उघडा.",
        "hi": "पहले और बाद का फ़ोटो देखने के लिए शिकायत कार्ड खोलें। ठीक हुआ हो तो पुष्टि करें, वरना शिकायत फिर खोलें।",
    },
    "proof_hint_ref": {
        "en": "Case {ref}: open the case card to compare before/after photos. Confirm if fixed, or reopen if the issue continues.",
        "mr": "तक्रार {ref}: पूर्वीचा आणि नंतरचा फोटो पाहण्यासाठी तक्रार कार्ड उघडा. दुरुस्त झाले असेल तर पुष्टी करा, नाहीतर पुन्हा उघडा.",
        "hi": "शिकायत {ref}: पहले और बाद का फ़ोटो देखने के लिए शिकायत कार्ड खोलें। ठीक हुआ हो तो पुष्टि करें, वरना शिकायत फिर खोलें।",
    },
    "radar_top": {
        "en": "Highest SLA risk right now: {zone} · {level} (score {score}). Open the Area Map to see the radar.",
        "mr": "सध्या सर्वाधिक मुदत-जोखीम: {zone} · {level} (गुण {score}). रडार पाहण्यासाठी परिसर नकाशा उघडा.",
        "hi": "अभी सबसे ज़्यादा समय-सीमा जोखिम: {zone} · {level} (स्कोर {score}). रडार देखने के लिए क्षेत्र मानचित्र खोलें।",
    },
    "radar_none": {
        "en": "No SLA risk hotspot is available yet. Open the Area Map for zone updates.",
        "mr": "अद्याप मुदत-जोखीम ठिकाण उपलब्ध नाही. परिसर नकाशावर अद्यतने पाहा.",
        "hi": "अभी समय-सीमा जोखिम स्थान उपलब्ध नहीं है। क्षेत्र मानचित्र पर अपडेट देखें।",
    },
    "policy_title": {
        "en": "Service timelines:",
        "mr": "सेवेची कालमर्यादा:",
        "hi": "सेवा समय-सीमाएँ:",
    },
    "error_start_new": {
        "en": "Start a new conversation for a new complaint.",
        "mr": "नवीन तक्रारीसाठी नवीन संवाद सुरू करा.",
        "hi": "नई शिकायत के लिए नई बातचीत शुरू करें।",
    },
    "error_already_joined": {
        "en": "You have already joined this complaint.",
        "mr": "तुम्ही या तक्रारीत आधीच सहभागी आहात.",
        "hi": "आप इस शिकायत से पहले ही जुड़ चुके हैं।",
    },
    "error_conflict": {
        "en": "Something changed. Refresh and try again.",
        "mr": "काहीतरी बदलले आहे. रिफ्रेश करून पुन्हा प्रयत्न करा.",
        "hi": "कुछ बदल गया है। रीफ़्रेश करके फिर कोशिश करें।",
    },
}

PROMPT_KEYS = {
    "category": "ask_category",
    "zone": "ask_zone",
    "urgency": "ask_urgency",
    "affected": "ask_affected",
}


def t(key: str, lang: str = "en", **values) -> str:
    row = REPLIES[key]
    if lang not in LANGS:
        lang = "en"
    text = row.get(lang) or row["en"]
    return text.format(**values) if values else text
