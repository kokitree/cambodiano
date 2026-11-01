// Builds src/data/tracks.json from the audio files in public/audio.
//
//   npm run tracks
//
// Titles, artists, albums, years and durations are read from each file's tags.
// If a file has no tags, "Artist - Title.mp3" in the file name is used instead.
// Run it again whenever you add or remove files: anything you edited by hand in
// tracks.json (a fixed-up title, a cover image) is kept.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseFile } from "music-metadata";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const audioDir = path.join(root, "public", "audio");
const out = path.join(root, "src", "data", "tracks.json");
const EXT = new Set([".mp3", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".wav", ".webm"]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : EXT.has(path.extname(e.name).toLowerCase()) ? [p] : [];
  });
}
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "track";

if (!fs.existsSync(audioDir)) {
  console.error("No public/audio folder. Create it and add your audio files.");
  process.exit(1);
}
const files = walk(audioDir).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const existing = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : [];
const bySrc = new Map(existing.map((t) => [t.src, t]));
const used = new Set(existing.map((t) => t.id));

const scanned = new Map();
for (const file of files) {
  const rel = path.relative(path.join(root, "public"), file).split(path.sep);
  const src = "/" + rel.map(encodeURIComponent).join("/");
  const base = path.basename(file, path.extname(file));
  let meta = {};
  try { meta = await parseFile(file, { duration: true }); } catch (e) { console.warn(`Could not read ${rel.join("/")}: ${e.message}`); }
  const [maybeArtist, ...rest] = base.split(" - ");
  const fromName = rest.length ? { artist: maybeArtist.trim(), title: rest.join(" - ").trim() } : { title: base.trim() };
  scanned.set(src, {
    title: meta.common?.title || fromName.title,
    artist: meta.common?.artist || fromName.artist || "Unknown artist",
    ...(meta.common?.album ? { album: meta.common.album } : {}),
    ...(meta.common?.year ? { year: meta.common.year } : {}),
    ...(meta.format?.duration ? { duration: Math.round(meta.format.duration) } : {}),
  });
}

const kept = existing.filter((t) => scanned.has(t.src)).map((t) => ({ ...t, ...(scanned.get(t.src).duration ? { duration: scanned.get(t.src).duration } : {}) }));
const added = [];
for (const [src, info] of scanned) {
  if (bySrc.has(src)) continue;
  let id = slug(info.artist === "Unknown artist" ? info.title : `${info.artist} ${info.title}`);
  for (let n = 2; used.has(id); n++) id = `${id.replace(/-\d+$/, "")}-${n}`;
  used.add(id);
  added.push({ id, ...info, src });
}
const tracks = [...kept, ...added];
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(tracks, null, 2) + "\n");
console.log(`${tracks.length} tracks (${added.length} new, ${existing.length - kept.length} removed) -> src/data/tracks.json`);
