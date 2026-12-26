// Public town references from GeoNames (CC BY 4.0). See docs/map.md.
import { outlines } from "./outlines";
type Town = {
  zone: string;
  names: { en: string; mr: string; hi: string };
  id: keyof typeof outlines;
  lat: number;
  lon: number;
  label: [number, number];
};
export const MAP_VIEWBOX = "0 0 1000 1000";
const towns: Town[] = [
  {
    zone: "Kinwat",
    names: { en: "Kinwat", mr: "किनवट", hi: "किनवट" },
    id: 1266518,
    lat: 19.62557,
    lon: 78.1987,
    label: [836, 208],
  },
  {
    zone: "Mahur",
    names: { en: "Mahur", mr: "महूर", hi: "महूर" },
    id: 1264332,
    lat: 19.84902,
    lon: 77.92416,
    label: [510, 71],
  },
  {
    zone: "Bhokar",
    names: { en: "Bhokar", mr: "भोकर", hi: "भोकर" },
    id: 1275865,
    lat: 19.21933,
    lon: 77.66962,
    label: [574, 436],
  },
  {
    zone: "Umri",
    names: { en: "Umri", mr: "उमरी", hi: "उमरी" },
    id: 1253804,
    lat: 19.0391,
    lon: 77.64539,
    label: [534, 540],
  },
  {
    zone: "Himayatnagar",
    names: { en: "Himayatnagar", mr: "हिमायतनगर", hi: "हिमायतनगर" },
    id: 8442865,
    lat: 19.42495,
    lon: 77.87605,
    label: [732, 322],
  },
  {
    zone: "Ardhapur",
    names: { en: "Ardhapur", mr: "अर्धापूर", hi: "अर्धापुर" },
    id: 1278429,
    lat: 19.28245,
    lon: 77.37245,
    label: [199, 392],
  },
  {
    zone: "Mudkhed",
    names: { en: "Mudkhed", mr: "मुदखेड", hi: "मुदखेड" },
    id: 1262651,
    lat: 19.15657,
    lon: 77.50304,
    label: [364, 515],
  },
  {
    zone: "Dharmabad",
    names: { en: "Dharmabad", mr: "धर्माबाद", hi: "धर्माबाद" },
    id: 1272857,
    lat: 18.89116,
    lon: 77.8494,
    label: [699, 626],
  },
  {
    zone: "Hadgaon",
    names: { en: "Hadgaon", mr: "हदगाव", hi: "हदगांव" },
    id: 1270554,
    lat: 19.49552,
    lon: 77.65863,
    label: [360, 269],
  },
  {
    zone: "Nanded",
    names: { en: "Nanded", mr: "नांदेड", hi: "नांदेड" },
    id: 1261977,
    lat: 19.16023,
    lon: 77.31497,
    label: [173, 472],
  },
  {
    zone: "Biloli",
    names: { en: "Biloli", mr: "बिलोली", hi: "बिलोली" },
    id: 1275601,
    lat: 18.77385,
    lon: 77.72463,
    label: [596, 707],
  },
  {
    zone: "Degloor",
    names: { en: "Degloor", mr: "देगलूर", hi: "देगलूर" },
    id: 1272606,
    lat: 18.54829,
    lon: 77.57695,
    label: [510, 838],
  },
  {
    zone: "Naigaon",
    names: { en: "Naigaon", mr: "नायगाव", hi: "नायगांव" },
    id: 1261570,
    lat: 18.84825,
    lon: 77.531,
    label: [372, 693],
  },
  {
    zone: "Kandhar",
    names: { en: "Kandhar", mr: "कंधार", hi: "कंधार" },
    id: 1268153,
    lat: 18.87312,
    lon: 77.19231,
    label: [146, 676],
  },
  {
    zone: "Loha",
    names: { en: "Loha", mr: "लोहा", hi: "लोहा" },
    id: 1264987,
    lat: 18.94484,
    lon: 77.11553,
    label: [100, 564],
  },
  {
    zone: "Mukhed",
    names: { en: "Mukhed", mr: "मुखेड", hi: "मुखेड" },
    id: 1262591,
    lat: 18.70636,
    lon: 77.36795,
    label: [288, 786],
  },
];

export const nandedTalukas = towns.map((town) => ({
  ...town,
  path: outlines[town.id],
  x: ((town.lon - 76.8) * 1000) / 1.85,
  y: ((19.99 - town.lat) * 1000) / 1.74,
}));
export type Taluka = (typeof nandedTalukas)[number];

export function talukaName(zone: string, lang: "en" | "mr" | "hi"): string {
  const found = nandedTalukas.find((t) => t.zone === zone);
  return found ? found.names[lang] || found.names.en : zone;
}

export const mapCopy = {
  en: [
    "Satellite",
    "District",
    "Town centres only",
    "Zoom in",
    "Zoom out",
    "Reset map",
    "Select a town to see local updates.",
    "Snow",
  ],
  mr: [
    "उपग्रह",
    "जिल्हा",
    "फक्त शहर केंद्रे",
    "मोठे करा",
    "लहान करा",
    "पूर्ण नकाशा",
    "बातम्यांसाठी शहर निवडा.",
    "हिमवर्षाव",
  ],
  hi: [
    "उपग्रह",
    "ज़िला",
    "केवल नगर केंद्र",
    "बड़ा करें",
    "छोटा करें",
    "पूरा नक्शा",
    "स्थानीय समाचार के लिए शहर चुनें।",
    "बर्फबारी",
  ],
};
export const pinPath =
  "M0 0C-4 -7 -19 -19 -19 -32A19 19 0 1 1 19 -32C19 -19 4 -7 0 0Z";
export function mapFrame(zone: string, zoom: number) {
  const town = nandedTalukas.find((t) => t.zone === zone);
  const size = 1000 / zoom;
  const start = (v = 500) => Math.max(0, Math.min(1000 - size, v - size / 2));
  const left = start(town?.x),
    top = start(town?.y);
  const viewBox = zoom === 1 ? MAP_VIEWBOX : [left, top, size, size].join(" ");
  // Avoid enormous icons, truncated labels and tab stops outside the zoomed area.
  const scale = zoom === 1 ? 1 : 1.35 / zoom;
  const markers = nandedTalukas.flatMap((tk) => {
    const { x, y } = tk;
    if (
      x < left + 24 * scale ||
      x > left + size - 24 * scale ||
      y < top + 57 * scale ||
      y > top + size - 5 * scale
    )
      return [];
    const margin = (tk.zone.length * 8 + 12) * scale;
    const ax = Math.max(left + margin, Math.min(left + size - margin, x));
    const ay = y + 36 * scale > top + size ? y - 68 * scale : y + 30 * scale;
    const label =
      zoom === 1 ? tk.label : [x + (ax - x) / scale, y + (ay - y) / scale];
    const transform = `translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`;
    return [{ ...tk, label, transform }];
  });
  return { viewBox, markers };
}
