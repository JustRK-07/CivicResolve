import { useState } from "react";
import type { Client, Draft, Ticket } from "./index";
export type Locale = "en" | "hi" | "mr";
export type Question = {
  prompt: string;
  type: "boolean" | "enum" | "text" | "integer";
  constraint: string;
};
export type Answers = Record<string, string | number | boolean>;
export type Assistant = {
  role: "neighbor" | "family" | "anganwadi" | "volunteer";
  consent: boolean;
  alias?: string;
  phone?: string;
};
export const roles = ["neighbor", "family", "anganwadi", "volunteer"] as const;
export function words(lang: Locale) {
  return (en: string, mr: string, hi: string) =>
    lang === "mr" ? mr : lang === "hi" ? hi : en;
}
export function labels(lang: Locale) {
  const t = words(lang);
  return {
    title: t("Policy & fieldwork", "धोरण व क्षेत्रकाम", "नीति और क्षेत्र कार्य"),
    assist: t(
      "Filing for someone else?",
      "दुसऱ्यासाठी तक्रार करत आहात?",
      "किसी और के लिए शिकायत कर रहे हैं?",
    ),
    consent: t(
      "They asked me to report this",
      "त्यांनी मला तक्रार करायला सांगितली",
      "उन्होंने मुझे शिकायत दर्ज करने को कहा",
    ),
    role: [
      t("Neighbor", "शेजारी", "पड़ोसी"),
      t("Family", "कुटुंब", "परिवार"),
      t("Anganwadi worker", "अंगणवाडी सेविका", "आंगनवाड़ी कार्यकर्ता"),
      t("Volunteer", "स्वयंसेवक", "स्वयंसेवक"),
    ],
    questions: t("Additional details", "अधिक माहिती", "अतिरिक्त जानकारी"),
    save: t("Save answers", "उत्तरे जतन करा", "उत्तर सहेजें"),
    preview: t("Preview", "पूर्वावलोकन", "पूर्वावलोकन"),
    activate: t("Activate", "लागू करा", "लागू करें"),
    tasks: t("Linked work", "जोडलेली कामे", "संबंधित कार्य"),
    hot: t("Recurring issues", "वारंवार येणाऱ्या समस्या", "बार-बार आने वाली समस्याएँ"),
    refresh: t("Refresh", "पुन्हा तपासा", "फिर जाँचें"),
    note: t("Work note", "कामाचा तपशील", "कार्य विवरण"),
    send: t("Submit for confirmation", "पुष्टीसाठी पाठवा", "पुष्टि के लिए भेजें"),
    review: t("Evidence review", "पुरावा तपासणी", "साक्ष्य समीक्षा"),
    approve: t("Approve", "मंजूर करा", "मंज़ूर करें"),
    retry: t("Request another photo", "दुसरा फोटो मागवा", "दूसरी तस्वीर माँगें"),
    flag: t("Flag for audit", "लेखापरीक्षणासाठी पाठवा", "ऑडिट के लिए भेजें"),
    inspect: t("Schedule inspection", "तपासणी ठरवा", "निरीक्षण तय करें"),
    error: t(
      "Could not complete. Refresh and retry.",
      "पुन्हा तपासून प्रयत्न करा.",
      "फिर जाँचकर प्रयास करें।",
    ),
    yes: t("Yes", "होय", "हाँ"),
    no: t("No", "नाही", "नहीं"),
  };
}
export function promptFor(lang: Locale, k: string, q: Question) {
  const t = words(lang);
  const names: Record<string, string> = {
    landmark: t(q.prompt, "जवळची खूण", "पास का प्रमुख स्थान"),
    affected_sites: t(q.prompt, "बाधित ठिकाणे", "प्रभावित स्थल"),
    recurring: t(q.prompt, "यापूर्वी घडले का?", "पहले हुआ है?"),
    impact: t(q.prompt, "प्रभाव किती आहे?", "कितना असर है?"),
    time_band: t(q.prompt, "घटनेची वेळ", "घटना का समय"),
    access_blocked: t(q.prompt, "मार्ग बंद आहे का?", "रास्ता बंद है?"),
    days_seen: t(q.prompt, "किती दिवसांपासून?", "कितने दिन से?"),
    channel: t(q.prompt, "उत्तर कसे हवे?", "जवाब कैसे चाहिए?"),
  };
  return (
    (names[k] || q.prompt) + (q.type === "integer" ? " · " + q.constraint : "")
  );
}
export function questions(c: Client, d: Partial<Draft>) {
  return (
    c.catalog?.items.find((x) => x.code === d.category && x.zone === d.zone)
      ?.questions ?? {}
  );
}
export type Snapshot = {
  pack: string;
  version: string;
  enabled: boolean;
  log: {
    version: string;
    status: string;
    at: string;
    error?: string;
    affected?: number;
  }[];
};
type Diff = {
  status: string;
  error?: string;
  affected?: number;
  changes?: {
    ref: string;
    before: string;
    after: string;
    days: number;
    previous_days: number;
    missing: string[];
    review: boolean;
  }[];
};
type Task = {
  ref: string;
  id: string;
  name: string;
  dept: string;
  status: string;
  frozen: boolean;
  revision?: number;
  depends?: string;
  history: { from: string; to: string; reason: string }[];
};
type Hot = {
  scheduled: boolean;
  zone: string;
  category: string;
  recurring: boolean;
  cases: { ref: string; at: string; repair?: string; state: string }[];
};
export function useLab(c: Client, lang: Locale) {
  const [policy, set] = useState<Snapshot>(),
    [tasks, work] = useState<Task[]>([]),
    [spots, hot] = useState<Hot[]>([]),
    [diff, show] = useState<Diff>(),
    [target, pick] = useState("V2"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const role = c.auth?.role,
    k = labels(lang);
  async function read() {
    if (role === "admin") set(await c.request<Snapshot>("packs"));
    if (role !== "district") work(await c.request<Task[]>("work"));
    if (role !== "reviewer") hot(await c.request<Hot[]>("hotspots"));
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch {
      fail(k.error);
    } finally {
      wait(false);
    }
  }
  function change(apply: boolean, invalid?: string) {
    return run(async () => {
      const result = await c.request<Diff>(
        "packs/" + (apply ? "activate" : "preview"),
        {
          version: invalid ? "V3" : target,
          expected_pack: policy?.pack,
          invalid,
        },
      );
      show(result);
      if (apply) {
        await read();
        await c.refresh();
      }
    });
  }
  return {
    policy,
    tasks,
    spots,
    diff,
    target,
    select: (v: string) => {
      pick(v);
      show(undefined);
    },
    change,
    error,
    busy,
    load: () => run(read),
    act: (path: string, body: object) =>
      run(async () => {
        await c.request(path, body);
        await read();
        await c.refresh();
      }),
  };
}
export function labCase(c: Client, r: Ticket) {
  return {
    answer: (answers: Answers) =>
      c.run(async () => {
        await c.request(
          "grievances/" + r.ref + "/answers",
          { answers, version: r.version },
          "PUT",
        );
        await c.refresh();
      }),
    decide: (action: string) =>
      c.run(async () => {
        await c.request("officer/" + r.ref + "/verify", {
          action,
          version: r.version,
        });
        await c.refresh();
      }),
  };
}
import { nandedTalukas } from "@civic/design";
export function hotspotPins(spots: Hot[]) {
  return nandedTalukas.flatMap((p) => {
    const local = spots.filter((g) => g.zone === p.zone);
    if (!local.length) return [];
    const chronic = local.some((g) => g.recurring);
    return [
      {
        id: p.zone,
        label: p.zone + " · " + local.length,
        lat: p.lat,
        lon: p.lon,
        color: chronic ? "#963900" : "#135b90",
        symbol: chronic ? "!" : String(local.length),
        approximate: true,
      },
    ];
  });
}
