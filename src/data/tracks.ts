import raw from "./tracks.json";

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  year?: number;
  duration?: number; // seconds
  src: string; // path under /public, e.g. /audio/song.mp3
  cover?: string; // optional image path, e.g. /covers/song.jpg
}

export const tracks = raw as Track[];

// Without cover art, each track gets a gradient chosen from its id, so the same track always looks the same.
const PALETTES: [string, string][] = [
  ["#f2b93b", "#b4540f"],
  ["#e5484d", "#5c1021"],
  ["#2aa198", "#0b3340"],
  ["#6c7bff", "#1b1a57"],
  ["#a3b84a", "#26421a"],
  ["#c06ad1", "#3a1248"],
];

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.codePointAt(0)!;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function coverBg(t: Pick<Track, "id" | "cover">): string {
  if (t.cover) return `url("${t.cover}") center / cover`;
  const [a, b] = PALETTES[hash(t.id) % PALETTES.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

/** First letter (or Khmer syllable cluster) of the title, shown on gradient covers. */
export function initialOf(t: Pick<Track, "title" | "cover">): string {
  if (t.cover) return "";
  const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const first = [...seg.segment(t.title.trim())][0]?.segment ?? "♪";
  return first.toUpperCase();
}

export function formatTime(sec?: number): string {
  if (!sec || !isFinite(sec)) return "–:––";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function totalLabel(list: Track[]): string {
  const secs = list.reduce((n, t) => n + (t.duration ?? 0), 0);
  const h = Math.floor(secs / 3600);
  const m = Math.round((secs % 3600) / 60);
  return h ? `${h} hr ${m} min` : `${m} min`;
}
