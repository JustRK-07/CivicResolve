import type { Client } from "../contracts";
import { labels, type Locale, statusLabel } from "./index";
import { talukaName } from "./nandedMap";

const messages = {
  en: {
    policy: "Policy",
    services: "Service timelines",
    areas: "areas",
    types: "categories",
    news: "active updates",
  },
  hi: {
    policy: "नीति",
    services: "सेवा समयसीमा",
    areas: "क्षेत्र",
    types: "श्रेणियाँ",
    news: "सक्रिय अपडेट",
  },
  mr: {
    policy: "धोरण",
    services: "सेवेची कालमर्यादा",
    areas: "परिसर",
    types: "प्रकार",
    news: "सक्रिय बातम्या",
  },
};
type Action = {
  kind: "case" | "news" | "map" | "policy";
  title: string;
  detail: string;
  run: () => void;
};
export function homeActions(
  c: Client,
  lang: Locale,
  openMap: (zone: string) => void,
  select: (id: string) => void,
) {
  const t = labels[lang],
    copy = messages[lang];
  const items = c.catalog?.items ?? [];
  const areas = new Set(items.map((i) => i.zone));
  const summaries = c.regions.filter((r) => areas.has(r.zone));
  const active = summaries
    .filter((r) => r.active_advisories > 0)
    .sort(
      (a, b) =>
        b.overdue_advisories - a.overdue_advisories ||
        b.active_advisories - a.active_advisories ||
        (b.last_updated ?? "").localeCompare(a.last_updated ?? "") ||
        a.zone.localeCompare(b.zone),
    );
  const focus = active[0];
  const actions: Action[] = [];
  const next = c.cases
    .filter(
      (ticket) =>
        ticket.state !== "CLOSED" && !ticket.hidden && !ticket.restricted,
    )
    .sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline))[0];
  if (next)
    actions.push({
      kind: "case",
      title: t[24],
      detail:
        talukaName(next.zone, lang) + " · " + statusLabel(next.state, lang),
      run: () => select(next.chat),
    });
  if (focus)
    actions.push({
      kind: "news",
      title: t[35],
      detail: focus.headline?.[lang] || talukaName(focus.zone, lang),
      run: () => {
        if (!c.online || c.text.trim()) openMap(focus.zone);
        else void c.regionPrompt(focus.zone, "ask", lang);
      },
    });
  if (summaries.length)
    actions.push({
      kind: "map",
      title: t[52],
      detail: `${summaries.length} ${copy.areas} · ${active.reduce((n, row) => n + row.active_advisories, 0)} ${copy.news}`,
      run: () => openMap(""),
    });
  if (items.length && c.online && !c.text.trim())
    actions.push({
      kind: "policy",
      title: copy.services,
      detail: `${new Set(items.map((i) => i.code)).size} ${copy.types}`,
      run: () => {
        if (!c.text.trim()) void c.sendText(copy.policy);
      },
    });
  return actions.slice(0, 3);
}
