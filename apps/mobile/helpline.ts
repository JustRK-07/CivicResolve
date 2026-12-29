import type { Locale, Taluka } from "@civic/design";

type Step =
  | "language"
  | "who"
  | "role"
  | "name"
  | "problem"
  | "zone"
  | "locality"
  | "affected"
  | "urgent"
  | "summary";
type Role = "volunteer" | "anganwadi" | "neighbour";
export type CallState = {
  step: Step;
  lang: Locale;
  role?: Role;
  name?: string;
  problem: string;
  zone: string;
  locality: string;
  affected: number;
  urgency: "normal" | "high";
};
export function initialCall(lang: Locale): CallState {
  return {
    lang,
    step: "language",
    problem: "",
    zone: "",
    locality: "",
    affected: 0,
    urgency: "normal",
  };
}
const roles: Role[] = ["volunteer", "anganwadi", "neighbour"];
const prompts = {
  en: {
    who: ["Who is this for?", "Myself", "Someone else"],
    role: [
      "How are you helping?",
      "Volunteer",
      "Anganwadi worker",
      "Neighbour",
    ],
    name: ["What is their first name only?", "Asha", "Ravi"],
    problem: [
      "What is the problem?",
      "No water supply",
      "Streetlight not working",
      "Pothole in the road",
    ],
    zone: ["Which taluka?", "Nanded", "Bhokar", "Kinwat"],
    locality: ["Which village or area?", "Market square", "Station road"],
    affected: ["How many people are affected?", "1", "5", "20"],
    urgent: ["Is it urgent?", "Yes", "No"],
    summary: ["Is this correct? Yes opens a draft for review.", "Yes", "No"],
  },
  mr: {
    who: ["तक्रार कोणासाठी आहे?", "स्वतःसाठी", "दुसऱ्या व्यक्तीसाठी"],
    role: ["तुमची भूमिका काय आहे?", "स्वयंसेवक", "अंगणवाडी सेविका", "शेजारी"],
    name: ["त्यांचे फक्त पहिले नाव सांगा.", "आशा", "रवी"],
    problem: [
      "समस्या काय आहे?",
      "पाणी येत नाही",
      "रस्त्यावरचा दिवा बंद आहे",
      "रस्त्यावर खड्डा आहे",
    ],
    zone: ["कोणता तालुका?", "नांदेड", "भोकर", "किनवट"],
    locality: ["गाव किंवा परिसर कोणता?", "बाजार चौक", "स्टेशन रोड"],
    affected: ["किती लोकांना त्रास होत आहे?", "१", "५", "२०"],
    urgent: ["हे तातडीचे आहे का?", "होय", "नाही"],
    summary: [
      "ही माहिती बरोबर आहे का? होय म्हटल्यावर मसुदा तपासता येईल.",
      "होय",
      "नाही",
    ],
  },
  hi: {
    who: ["शिकायत किसके लिए है?", "अपने लिए", "किसी और के लिए"],
    role: [
      "आप किस भूमिका में मदद कर रहे हैं?",
      "स्वयंसेवक",
      "आंगनवाड़ी कार्यकर्ता",
      "पड़ोसी",
    ],
    name: ["उनका केवल पहला नाम बताएं।", "आशा", "रवि"],
    problem: [
      "समस्या क्या है?",
      "पानी नहीं आ रहा है",
      "सड़क की बत्ती बंद है",
      "सड़क में गड्ढा है",
    ],
    zone: ["कौन सी तहसील?", "नांदेड", "भोकर", "किनवट"],
    locality: ["गाँव या इलाका कौन सा है?", "बाज़ार चौक", "स्टेशन रोड"],
    affected: ["कितने लोग प्रभावित हैं?", "१", "५", "२०"],
    urgent: ["क्या यह अत्यावश्यक है?", "हाँ", "नहीं"],
    summary: ["क्या यह सही है? हाँ कहने पर मसौदा देख सकेंगे।", "हाँ", "नहीं"],
  },
};
const language = [
  "Press 1 English, 2 मराठी, 3 हिंदी",
  "English",
  "मराठी",
  "हिंदी",
];
export function question(s: CallState) {
  const [text, ...chips] =
    s.step === "language" ? language : prompts[s.lang][s.step];
  return {
    text,
    chips,
    choice: ["language", "who", "role", "urgent", "summary"].includes(s.step),
  };
}
export function readback(s: CallState, zone: string) {
  const role = s.role ? prompts[s.lang].role[roles.indexOf(s.role) + 1] : "";
  const person = s.name ? s.name + " · " + role : prompts[s.lang].who[1];
  const urgent = s.urgency === "high";
  return [
    person,
    s.problem,
    s.locality + ", " + zone,
    s.lang === "mr"
      ? s.affected + " लोक. " + (urgent ? "तातडीचे" : "सामान्य")
      : s.lang === "hi"
        ? s.affected + " लोग। " + (urgent ? "अत्यावश्यक" : "सामान्य")
        : s.affected + " people. " + (urgent ? "Urgent" : "Normal priority"),
  ].join(". ");
}
function normalize(text: string) {
  return text
    .normalize("NFC")
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406))
    .toLowerCase()
    .replace(/[.,!?।]+$/u, "")
    .trim();
}
const counts: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  ten: 10,
  twenty: 20,
  एक: 1,
  दोन: 2,
  दो: 2,
  तीन: 3,
  चार: 4,
  पाच: 5,
  पाँच: 5,
  पांच: 5,
  दहा: 10,
  दस: 10,
  वीस: 20,
  बीस: 20,
};
export function answer(
  s: CallState,
  input: string,
  towns: readonly Pick<Taluka, "zone" | "names">[],
): CallState | "review" | undefined {
  const value = input
    .trim()
    .replace(/[.।]+$/u, "")
    .trim();
  const v = normalize(value);
  if (!v) return;
  const { chips } = question(s);
  let n = /^[123]$/.test(v)
    ? Number(v)
    : chips.findIndex((c) => normalize(c) === v) + 1;
  if (!n && s.step === "language")
    n =
      (
        { marathi: 2, hindi: 3, हिन्दी: 3, इंग्रजी: 1, इंग्लिश: 1 } as Record<
          string,
          number
        >
      )[v] ?? 0;
  if (!n && (s.step === "urgent" || s.step === "summary"))
    n = /^(yes|हो|होय|हां|हाँ|बरोबर|सही|हो बरोबर आहे)$/.test(v)
      ? 1
      : /^(no|नाही|नहीं|नही|नको)$/.test(v)
        ? 2
        : 0;
  switch (s.step) {
    case "language":
      return n
        ? { ...s, step: "who", lang: (["en", "mr", "hi"] as const)[n - 1] }
        : undefined;
    case "who":
      return n === 1 || n === 2
        ? { ...s, step: n === 1 ? "problem" : "role" }
        : undefined;
    case "role":
      return n ? { ...s, step: "name", role: roles[n - 1] } : undefined;
    case "name":
      return /^\p{L}[\p{L}\p{M}]{0,39}$/u.test(value)
        ? { ...s, step: "problem", name: value }
        : undefined;
    case "problem":
      return value.length >= 2 && value.length <= 1500
        ? { ...s, step: "zone", problem: value }
        : undefined;
    case "zone": {
      const matches = towns.filter((t) =>
        [t.zone, ...Object.values(t.names)].some((alias) =>
          v.split(/[\s,]+/).includes(normalize(alias)),
        ),
      );
      return matches.length === 1
        ? { ...s, step: "locality", zone: matches[0].zone }
        : undefined;
    }
    case "locality":
      return value.length >= 2 && value.length <= 120
        ? { ...s, step: "affected", locality: value }
        : undefined;
    case "affected": {
      const digits = v.match(/\d+/g);
      const count =
        digits?.length === 1 && !/[.+-]/.test(v)
          ? Number(digits[0])
          : counts[v.split(" ")[0]];
      return count > 0 && count <= 1000000
        ? { ...s, step: "urgent", affected: count }
        : undefined;
    }
    case "urgent":
      return n === 1 || n === 2
        ? { ...s, step: "summary", urgency: n === 1 ? "high" : "normal" }
        : undefined;
    case "summary":
      return n === 1
        ? "review"
        : n === 2
          ? { ...s, step: "problem" }
          : undefined;
  }
}
