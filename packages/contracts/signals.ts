import { useState, useEffect } from "react";
import type { Client, PhotoCheck, ImpactScore, NewsItem } from "./index";
import { words, type Locale } from "./lab.ts";

export function signalLabels(lang: Locale) {
  const t = words(lang);
  return {
    impact: t("Impact", "परिणाम", "प्रभाव"),
    sort: t("Sort by impact", "परिणामानुसार क्रम", "प्रभाव के अनुसार क्रम"),
    submitReview: t(
      "Send for human review",
      "मानवी तपासणीसाठी पाठवा",
      "मानवीय समीक्षा के लिए भेजें",
    ),
    notified: t("Notified in-app", "अ‍ॅपमध्ये कळवले", "ऐप में सूचना भेजी"),
    rules: t("Rules", "नियम", "नियम"),
    review: t(
      "Photo flagged for human review",
      "फोटो मानवी तपासणीसाठी चिन्हांकित",
      "फोटो मानवीय समीक्षा के लिए चिह्नित",
    ),
    teams: t(
      "Which other teams need to work here?",
      "आणखी कोणत्या पथकांची गरज आहे?",
      "किन अन्य टीमों की ज़रूरत है?",
    ),
    only: t("Only primary", "फक्त मुख्य पथक", "केवल मुख्य टीम"),
    primary: t("Primary", "मुख्य", "मुख्य"),
    help: t(
      "Select only the additional repairs you need.",
      "फक्त आवश्यक अतिरिक्त दुरुस्त्या निवडा.",
      "केवल ज़रूरी अतिरिक्त मरम्मत चुनें।",
    ),
    service: {
      water: t("pipeline leak", "जलवाहिनीची गळती", "पाइपलाइन में रिसाव"),
      electric: t("streetlight failure", "पथदिवा बंद", "स्ट्रीट लाइट बंद"),
      road: t("road surface damage", "रस्ता खराब", "सड़क खराब"),
      drainage: t("blocked drain", "नाला तुंबला", "नाली जाम"),
    },
    tier: {
      low: t("low", "कमी", "कम"),
      moderate: t("moderate", "मध्यम", "मध्यम"),
      high: t("high", "जास्त", "अधिक"),
      critical: t("critical", "गंभीर", "गंभीर"),
    },
    dimensions: {
      safety: t("safety", "सुरक्षितता", "सुरक्षा"),
      congestion: t("congestion", "वाहतूक कोंडी", "जाम"),
      population: t("population", "लोकसंख्या", "जनसंख्या"),
      duration_risk: t("duration risk", "कालावधीचा धोका", "अवधि का जोखिम"),
      recurrence: t("recurrence", "पुनरावृत्ती", "दोहराव"),
    },
    impactNote: t(
      "Advisory estimate only. Staff verify urgency and priority.",
      "हा अंदाज आहे. कर्मचारी तातडी व प्राधान्य तपासतील.",
      "यह अनुमान है। कर्मचारी तात्कालिकता और प्राथमिकता जाँचेंगे।",
    ),
    scanNote: t(
      "Screening signals are inconclusive. Verify the original evidence on site.",
      "ही तपासणी निर्णायक नाही. मूळ पुरावा प्रत्यक्ष तपासा.",
      "जाँच निर्णायक नहीं है। मूल साक्ष्य स्थल पर जाँचें।",
    ),
    blocked: t(
      "Upload blocked. Choose a different photo.",
      "अपलोड थांबवले. दुसरा फोटो निवडा.",
      "अपलोड रोका गया। दूसरा फोटो चुनें।",
    ),
    warning: t(
      "Replace this photo or send it for human review.",
      "फोटो बदला किंवा मानवी तपासणीसाठी पाठवा.",
      "फोटो बदलें या मानवीय समीक्षा के लिए भेजें।",
    ),
    scanning: t("Scanning…", "तपासणी सुरू…", "जाँच जारी…"),
    failed: t(
      "Screening failed. Choose a valid JPEG or PNG up to 5 MB.",
      "तपासणी अयशस्वी. ५ MB पर्यंतचा JPEG किंवा PNG निवडा.",
      "जाँच विफल। ५ MB तक का JPEG या PNG चुनें।",
    ),
    offline: t(
      "Connect to screen this image.",
      "फोटो तपासण्यासाठी इंटरनेट जोडा.",
      "फोटो जाँचने के लिए इंटरनेट जोड़ें।",
    ),
  };
}
export function impactText(value: ImpactScore, lang: Locale) {
  const k = signalLabels(lang),
    t = words(lang);
  const metrics = (
    Object.keys(value.dimensions) as (keyof ImpactScore["dimensions"])[]
  ).map((key) => ({
    key,
    label: k.dimensions[key],
    score: value.dimensions[key],
  }));
  const top = metrics.reduce((a, b) => (a.score >= b.score ? a : b));
  return {
    metrics,
    tier: k.tier[value.tier],
    source: value.source === "deepseek" ? "DeepSeek" : k.rules,
    rationale:
      lang === "en"
        ? value.rationale
        : t("Highest dimension", "सर्वाधिक गुण", "सर्वाधिक अंक") +
          " · " +
          top.label,
  };
}
export function scanText(value: PhotoCheck, lang: Locale) {
  const t = words(lang),
    k = signalLabels(lang);
  const reasons: Record<string, string> = {
    "Generator metadata detected": t(
      "Generator metadata detected",
      "निर्मिती साधनाची नोंद सापडली",
      "जनरेटर की जानकारी मिली",
    ),
    "Missing camera metadata": t(
      "Missing camera metadata",
      "कॅमेऱ्याची माहिती नाही",
      "कैमरे की जानकारी नहीं",
    ),
    "Common synthetic dimensions": t(
      "Common synthetic dimensions",
      "कृत्रिम प्रतिमेचा सामान्य आकार",
      "कृत्रिम चित्र का सामान्य आकार",
    ),
    "Camera and exposure tags present": t(
      "Camera and exposure tags present",
      "कॅमेरा व प्रकाशाच्या नोंदी आहेत",
      "कैमरा और एक्सपोज़र की जानकारी है",
    ),
    "Low JPEG detail": t("Low JPEG detail", "JPEG तपशील कमी", "JPEG विवरण कम"),
    "Uniform texture": t("Uniform texture", "एकसारखा पोत", "एकसमान बनावट"),
    "Local classifier flagged synthetic content": k.review,
    "Local classifier unavailable": t(
      "Local classifier unavailable",
      "स्थानिक वर्गीकरण उपलब्ध नाही",
      "स्थानीय वर्गीकरण उपलब्ध नहीं",
    ),
  };
  const verdict = value.ai_generated
    ? t("Suspected AI-generated", "AI ने तयार केल्याचा संशय", "AI से बने होने का संदेह")
    : value.is_authentic
      ? t("Likely real", "बहुधा खरा", "संभवतः असली")
      : t("Uncertain", "अनिश्चित", "अनिश्चित");
  const source =
    value.source === "local_model"
      ? t("Local model", "स्थानिक मॉडेल", "स्थानीय मॉडल")
      : t("Forensics", "प्रतिमा तपासणी", "चित्र जाँच");
  return [
    verdict,
    [
      source,
      t("AI score", "AI गुण", "AI अंक") +
        " " +
        Math.round(value.score * 100) +
        "%",
      ...value.signals.map((s) => reasons[s] ?? s),
    ].join(" · "),
    k.scanNote,
    value.blocked ? k.blocked : value.warning ? k.warning : "",
  ].filter(Boolean);
}
export function newsLabel(n: NewsItem, lang: Locale) {
  const t = words(lang);
  return n.synthetic
    ? t("Synthetic demo", "काल्पनिक उदाहरण", "काल्पनिक उदाहरण")
    : n.verified
      ? t("Officer-verified", "अधिकाऱ्यांनी पडताळलेले", "अधिकारी द्वारा सत्यापित")
      : t("Local news", "स्थानिक बातमी", "स्थानीय समाचार");
}
export function useImpact(c: Client, dirty: boolean) {
  const h = c.current!;
  const key = h.chat + "/" + h.version;
  const [score, set] = useState<{ key: string; value?: ImpactScore }>();
  const enabled =
    c.online &&
    !dirty &&
    !c.isLocal &&
    !!h.version &&
    !c.ticket &&
    !!h.draft.category &&
    !!h.draft.zone;
  useEffect(() => {
    if (!enabled || h.draft.impact) return;
    let live = true;
    const id = setTimeout(
      () =>
        void c
          .request<ImpactScore>("intake/sessions/" + h.chat + "/impact", {
            version: h.version,
          })
          .then((value) => {
            if (live) set({ key, value });
          })
          .catch(() => {
            if (live) set({ key });
          }),
      450,
    );
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [enabled, key, h.draft.impact]);
  return {
    enabled,
    value: enabled
      ? (h.draft.impact ?? (score?.key === key ? score.value : undefined))
      : undefined,
    finished: score?.key === key,
  };
}
