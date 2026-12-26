// Approximate SCHEMATIC demo geometry for the 16 Nanded talukas.
// Not survey boundaries and not real geographic coordinates: hand-placed
// tiles on a shared grid so every polygon tiles without gaps and works
// completely offline in Electron and React Native (no map SDK, no tiles).
export type Taluka = {
  zone: string;
  names: { en: string; mr: string; hi: string };
  centroid: [number, number];
  path: string;
};

export const MAP_VIEWBOX = "0 0 1000 680";

export const nandedTalukas: Taluka[] = [
  {
    zone: "Kinwat",
    names: { en: "Kinwat", mr: "किनवट", hi: "किनवट" },
    centroid: [165, 112],
    path: "M60,40 L285,28 L272,196 L44,182 Z",
  },
  {
    zone: "Mahur",
    names: { en: "Mahur", mr: "महूर", hi: "महूर" },
    centroid: [396, 112],
    path: "M285,28 L520,44 L505,178 L272,196 Z",
  },
  {
    zone: "Bhokar",
    names: { en: "Bhokar", mr: "भोकर", hi: "भोकर" },
    centroid: [627, 110],
    path: "M520,44 L745,30 L738,190 L505,178 Z",
  },
  {
    zone: "Umri",
    names: { en: "Umri", mr: "उमरी", hi: "उमरी" },
    centroid: [846, 112],
    path: "M745,30 L955,52 L944,178 L738,190 Z",
  },
  {
    zone: "Himayatnagar",
    names: { en: "Himayatnagar", mr: "हिमायतनगर", hi: "हिमायतनगर" },
    centroid: [164, 260],
    path: "M44,182 L272,196 L280,338 L58,326 Z",
  },
  {
    zone: "Ardhapur",
    names: { en: "Ardhapur", mr: "अर्धापूर", hi: "अर्धापुर" },
    centroid: [392, 258],
    path: "M272,196 L505,178 L510,322 L280,338 Z",
  },
  {
    zone: "Mudkhed",
    names: { en: "Mudkhed", mr: "मुदखेड", hi: "मुदखेड" },
    centroid: [624, 256],
    path: "M505,178 L738,190 L742,336 L510,322 Z",
  },
  {
    zone: "Dharmabad",
    names: { en: "Dharmabad", mr: "धर्माबाद", hi: "धर्माबाद" },
    centroid: [844, 257],
    path: "M738,190 L944,178 L950,324 L742,336 Z",
  },
  {
    zone: "Hadgaon",
    names: { en: "Hadgaon", mr: "हदगाव", hi: "हदगांव" },
    centroid: [165, 408],
    path: "M58,326 L280,338 L276,492 L46,478 Z",
  },
  {
    zone: "Nanded",
    names: { en: "Nanded", mr: "नांदेड", hi: "नांदेड" },
    centroid: [394, 406],
    path: "M280,338 L510,322 L508,474 L276,492 Z",
  },
  {
    zone: "Biloli",
    names: { en: "Biloli", mr: "बिलोली", hi: "बिलोली" },
    centroid: [624, 405],
    path: "M510,322 L742,336 L736,488 L508,474 Z",
  },
  {
    zone: "Degloor",
    names: { en: "Degloor", mr: "देगलूर", hi: "देगलूर" },
    centroid: [842, 405],
    path: "M742,336 L950,324 L938,472 L736,488 Z",
  },
  {
    zone: "Naigaon",
    names: { en: "Naigaon", mr: "नायगाव", hi: "नायगांव" },
    centroid: [164, 554],
    path: "M46,478 L276,492 L270,616 L66,628 Z",
  },
  {
    zone: "Kandhar",
    names: { en: "Kandhar", mr: "कंधार", hi: "कंधार" },
    centroid: [388, 554],
    path: "M276,492 L508,474 L500,632 L270,616 Z",
  },
  {
    zone: "Loha",
    names: { en: "Loha", mr: "लोहा", hi: "लोहा" },
    centroid: [621, 554],
    path: "M508,474 L736,488 L740,620 L500,632 Z",
  },
  {
    zone: "Mukhed",
    names: { en: "Mukhed", mr: "मुखेड", hi: "मुखेड" },
    centroid: [840, 554],
    path: "M736,488 L938,472 L946,634 L740,620 Z",
  },
];

export function talukaName(zone: string, lang: "en" | "mr" | "hi"): string {
  const found = nandedTalukas.find((t) => t.zone === zone);
  return found ? found.names[lang] || found.names.en : zone;
}
