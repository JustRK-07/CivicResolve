import type { Locale } from "./index";
import { categoryText } from "./categories";
import { talukaName } from "./nandedMap";

export type QuickChip = { field: string; label: string; text: string };
type Item = { code: string; label: string; zone: string };

export function zoneText(zone: string, lang: Locale) {
  const name = talukaName(zone, lang);
  return name && name !== zone ? name : zone;
}

export function quickChips(
  draft: { missing?: string[]; zone?: string } | undefined,
  items: Item[],
  lang: Locale,
): QuickChip[] {
  const field = draft?.missing?.[0];
  if (!field || !items.length) return [];
  if (field === "zone") {
    return Array.from(new Set(items.map((i) => i.zone))).map((zone) => {
      const label = zoneText(zone, lang);
      return { field: "zone", label, text: label };
    });
  }
  if (field === "category") {
    const pool = draft?.zone
      ? items.filter((i) => i.zone === draft.zone)
      : items;
    const seen = new Map<string, string>();
    for (const item of pool) {
      if (!seen.has(item.code))
        seen.set(item.code, categoryText(item.code, lang, item.label));
    }
    return Array.from(seen, ([, label]) => ({
      field: "category",
      label,
      text: label,
    })).slice(0, 6);
  }
  if (field === "urgency") {
    const rows: [string, string][] =
      lang === "en"
        ? [
            ["Low", "low"],
            ["Normal", "normal"],
            ["Urgent", "urgent"],
          ]
        : lang === "mr"
          ? [
              ["कमी", "कमी"],
              ["सामान्य", "सामान्य"],
              ["तातडीचे", "तातडीचे"],
            ]
          : [
              ["कम", "कम"],
              ["सामान्य", "सामान्य"],
              ["तुरंत", "तुरंत"],
            ];
    return rows.map(([label, text]) => ({ field: "urgency", label, text }));
  }
  if (field === "affected") {
    return [1, 2, 5, 10].map((n) => ({
      field: "affected",
      label: String(n),
      text:
        lang === "mr" ? `${n} लोक` : lang === "hi" ? `${n} लोग` : `${n} people`,
    }));
  }
  return [];
}
