// Cambodiano's player, playlists and small UI behaviours.
// This file loads once. The player bar is kept alive between pages (transition:persist),
// so the music keeps playing while you browse. Page-specific work happens on "astro:page-load".
import { navigate } from "astro:transitions/client";

type Track = { id: string; title: string; artist: string; album?: string; year?: number; duration?: number; src: string; bg: string; ch: string };
type Playlist = { id: string; name: string; tracks: string[] };

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];
const audio = () => document.getElementById("audio") as HTMLAudioElement;

// ---------------------------------------------------------------- data
let TRACKS: Track[] = [];
try {
  TRACKS = JSON.parse(document.getElementById("cb-tracks")?.textContent || "[]");
} catch {}
const byId = new Map(TRACKS.map((t) => [t.id, t]));

function fmt(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}
function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
const iconSvg = (name: string, cls = "") => `<svg class="icon ${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

// ---------------------------------------------------------------- playlists (saved in this browser)
const PL_KEY = "cambodiano:playlists";
let playlists: Playlist[] = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(PL_KEY) || "[]");
    return Array.isArray(v)
      ? v
          .filter((p) => p && typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.tracks))
          .map((p) => ({ id: p.id, name: p.name, tracks: p.tracks.filter((id: unknown) => typeof id === "string") }))
      : [];
  } catch {
    return [];
  }
})();
function savePlaylists() {
  try {
    localStorage.setItem(PL_KEY, JSON.stringify(playlists));
  } catch {}
  renderSidebar();
  renderPlaylistView();
}
const newId = () => Math.random().toString(36).slice(2, 8);
const playlistTracks = (p: Playlist) => p.tracks.map((id) => byId.get(id)).filter(Boolean) as Track[];

function showToast(message: string) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  window.clearTimeout((showToast as any).t);
  (showToast as any).t = window.setTimeout(() => el.classList.remove("show"), 2200);
}

function askName(title: string, value = "", cta = "Create"): Promise<string | null> {
  const dlg = document.getElementById("dlg-name") as HTMLDialogElement;
  const input = document.getElementById("dlg-name-input") as HTMLInputElement;
  document.getElementById("dlg-name-title")!.textContent = title;
  document.getElementById("dlg-name-ok")!.textContent = cta;
  input.value = value;
  dlg.returnValue = "";
  dlg.showModal();
  input.focus();
  input.select();
  return new Promise((resolve) => {
    dlg.addEventListener(
      "close",
      () => {
        const name = input.value.trim().slice(0, 60);
        resolve(dlg.returnValue === "ok" && name ? name : null);
      },
      { once: true },
    );
  });
}

async function createPlaylist(initialTrack?: string): Promise<Playlist | null> {
  const name = await askName("New playlist", `My playlist ${playlists.length + 1}`);
  if (!name) return null;
  const p: Playlist = { id: newId(), name, tracks: initialTrack ? [initialTrack] : [] };
  playlists.push(p);
  savePlaylists();
  return p;
}

function openAdd(trackId: string) {
  const dlg = document.getElementById("dlg-add") as HTMLDialogElement;
  const list = document.getElementById("add-list")!;
  const render = () => {
    list.replaceChildren();
    if (!playlists.length) {
      list.innerHTML = `<li class="muted small">No playlists yet.</li>`;
      return;
    }
    for (const p of playlists) {
      const has = p.tracks.includes(trackId);
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "add-item";
      btn.disabled = has;
      btn.innerHTML = `<span class="add-name">${esc(p.name)}</span><span class="muted small">${has ? "Already added" : `${p.tracks.length} ${p.tracks.length === 1 ? "track" : "tracks"}`}</span>`;
      btn.addEventListener("click", () => {
        p.tracks.push(trackId);
        savePlaylists();
        dlg.close();
        showToast(`Added to ${p.name}`);
      });
      li.append(btn);
      list.append(li);
    }
  };
  render();
  const newBtn = document.getElementById("add-new")!;
  newBtn.onclick = async () => {
    dlg.close();
    const p = await createPlaylist(trackId);
    if (p) showToast(`Added to ${p.name}`);
  };
  dlg.showModal();
}

// ---------------------------------------------------------------- playback
let queue: string[] = [];
let qi = -1;
let currentId: string | null = null;

function queueFor(name: string | undefined): string[] {
  if (name?.startsWith("playlist:")) {
    const p = playlists.find((x) => x.id === name.slice(9));
    return p ? playlistTracks(p).map((t) => t.id) : [];
  }
  return TRACKS.map((t) => t.id);
}

function playFrom(ids: string[], startId: string) {
  queue = ids.filter((id) => byId.has(id));
  qi = Math.max(0, queue.indexOf(startId));
  load(queue[qi]);
}

function load(id: string | undefined) {
  const t = id ? byId.get(id) : undefined;
  if (!t) return;
  currentId = t.id;
  const a = audio();
  a.src = t.src;
  a.play().catch(() => syncState());
  showNowPlaying(t);
  markCurrent();
}

function toggle() {
  const a = audio();
  if (!currentId) {
    if (TRACKS.length) playFrom(TRACKS.map((t) => t.id), TRACKS[0].id);
    return;
  }
  if (a.paused) a.play().catch(() => syncState());
  else a.pause();
}
function next() {
  if (qi < queue.length - 1) {
    qi++;
    load(queue[qi]);
  } else if (!audio().paused) {
    audio().pause();
  }
}
function prev() {
  const a = audio();
  if (a.currentTime > 3 || qi <= 0) a.currentTime = 0;
  else {
    qi--;
    load(queue[qi]);
  }
}

function showNowPlaying(t: Track) {
  const cover = document.getElementById("np-cover")!;
  cover.hidden = false;
  cover.style.background = t.bg;
  cover.innerHTML = t.ch ? `<span class="cover-ch">${esc(t.ch)}</span>` : "";
  document.getElementById("np-title")!.textContent = t.title;
  document.getElementById("np-artist")!.textContent = t.artist;
  document.getElementById("live")!.textContent = `Now playing: ${t.title} by ${t.artist}`;
  document.getElementById("seek")!.removeAttribute("disabled");
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album ?? "Cambodiano" });
  }
  updateProgress();
}

function syncState() {
  const a = audio();
  const playing = !a.paused && !a.ended;
  document.documentElement.dataset.playing = playing ? "true" : "false";
  const btn = document.getElementById("btn-play");
  btn?.setAttribute("aria-label", playing ? "Pause" : "Play");
  markCurrent();
}

function markCurrent() {
  const playing = document.documentElement.dataset.playing === "true";
  for (const el of $$("[data-row]")) {
    const on = !!currentId && el.dataset.id === currentId;
    el.classList.toggle("is-current", on);
    el.classList.toggle("is-playing", on && playing);
  }
}

let scrubbing = false;
function setFill(el: HTMLElement, pct: number) {
  el.style.setProperty("--pct", `${Math.max(0, Math.min(100, pct))}%`);
}
function updateProgress() {
  const a = audio();
  const known = currentId ? byId.get(currentId)?.duration ?? 0 : 0;
  const dur = isFinite(a.duration) && a.duration > 0 ? a.duration : known;
  const pct = dur ? (a.currentTime / dur) * 100 : 0;
  const seek = document.getElementById("seek") as HTMLInputElement;
  if (!scrubbing) seek.value = String(Math.round(pct * 10));
  setFill(seek, pct);
  document.getElementById("t-cur")!.textContent = fmt(a.currentTime);
  document.getElementById("t-dur")!.textContent = dur ? fmt(dur) : "0:00";
}

function initPlayer() {
  const a = audio();
  const vol = document.getElementById("vol") as HTMLInputElement;
  const seek = document.getElementById("seek") as HTMLInputElement;

  let saved = 0.8;
  try {
    const v = parseFloat(localStorage.getItem("cambodiano:volume") ?? "");
    if (isFinite(v)) saved = Math.max(0, Math.min(1, v));
  } catch {}
  a.volume = saved;
  vol.value = String(Math.round(saved * 100));
  setFill(vol, saved * 100);

  a.addEventListener("play", syncState);
  a.addEventListener("pause", syncState);
  a.addEventListener("ended", () => {
    syncState();
    next();
  });
  a.addEventListener("timeupdate", updateProgress);
  a.addEventListener("loadedmetadata", () => {
    updateProgress();
    if (currentId && isFinite(a.duration)) {
      for (const cell of $$(`[data-dur-for="${currentId}"]`)) cell.textContent = fmt(a.duration);
    }
  });
  a.addEventListener("error", () => {
    if (!currentId) return;
    document.getElementById("np-artist")!.textContent = "Couldn't play this track";
    syncState();
  });

  seek.addEventListener("pointerdown", () => (scrubbing = true));
  seek.addEventListener("pointerup", () => (scrubbing = false));
  seek.addEventListener("blur", () => (scrubbing = false));
  seek.addEventListener("input", () => {
    const known = currentId ? byId.get(currentId)?.duration ?? 0 : 0;
    const dur = isFinite(a.duration) && a.duration > 0 ? a.duration : known;
    if (dur) a.currentTime = (Number(seek.value) / 1000) * dur;
    setFill(seek, Number(seek.value) / 10);
  });

  vol.addEventListener("input", () => {
    a.volume = Number(vol.value) / 100;
    a.muted = false;
    setFill(vol, Number(vol.value));
    try {
      localStorage.setItem("cambodiano:volume", String(a.volume));
    } catch {}
    syncMute();
  });
  const syncMute = () => document.getElementById("btn-mute")?.classList.toggle("is-muted", a.muted || a.volume === 0);
  document.getElementById("btn-mute")!.addEventListener("click", () => {
    a.muted = !a.muted;
    syncMute();
  });

  document.getElementById("btn-play")!.addEventListener("click", toggle);
  document.getElementById("btn-next")!.addEventListener("click", next);
  document.getElementById("btn-prev")!.addEventListener("click", prev);

  if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", () => a.play());
    navigator.mediaSession.setActionHandler("pause", () => a.pause());
    navigator.mediaSession.setActionHandler("previoustrack", prev);
    navigator.mediaSession.setActionHandler("nexttrack", next);
  }
}

// ---------------------------------------------------------------- page rendering
function renderSidebar() {
  const list = document.getElementById("playlist-list");
  if (!list) return;
  list.replaceChildren();
  const activeId = location.pathname.startsWith("/playlist") ? decodeURIComponent(location.hash.slice(1)) : "";
  for (const p of playlists) {
    const first = playlistTracks(p)[0];
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = `/playlist/#${p.id}`;
    a.dataset.plLink = p.id;
    if (p.id === activeId) a.setAttribute("aria-current", "page");
    a.innerHTML = `<span class="cover cover-sm" style="background:${first ? esc(first.bg) : "var(--panel-2)"}">${first ? "" : iconSvg("list")}</span>
      <span class="pl-text"><span class="pl-name">${esc(p.name)}</span><span class="muted small">${p.tracks.length} ${p.tracks.length === 1 ? "track" : "tracks"}</span></span>`;
    li.append(a);
    list.append(li);
  }
  const empty = document.getElementById("playlist-empty");
  if (empty) empty.hidden = playlists.length > 0;
}

function trackRow(t: Track, i: number, removable: boolean): HTMLTableRowElement {
  const tr = document.createElement("tr");
  tr.dataset.row = "";
  tr.dataset.id = t.id;
  tr.innerHTML = `
    <td class="c-num"><button type="button" class="rowplay" data-play data-id="${esc(t.id)}" aria-label="Play ${esc(t.title)}">
      <span class="n">${i + 1}</span>${iconSvg("play", "i-play")}${iconSvg("pause", "i-pause")}
      <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span></button></td>
    <td class="c-title"><span class="cover" style="background:${esc(t.bg)}"><span class="cover-ch">${esc(t.ch)}</span></span>
      <span class="t-text"><span class="t-title">${esc(t.title)}</span><span class="t-artist">${esc(t.artist)}</span></span></td>
    <td class="c-album">${esc(t.album ?? "")}</td>
    <td class="c-time" data-dur-for="${esc(t.id)}">${t.duration ? fmt(t.duration) : "–:––"}</td>
    <td class="c-act"><button type="button" class="icon-btn" ${removable ? "data-remove" : "data-add"} data-id="${esc(t.id)}"
      aria-label="${removable ? "Remove" : "Add"} ${esc(t.title)}">${iconSvg(removable ? "x" : "plus")}</button></td>`;
  return tr;
}

function renderPlaylistView() {
  const root = document.getElementById("playlist-view");
  if (!root) return;
  const id = decodeURIComponent(location.hash.slice(1));
  const pl = playlists.find((p) => p.id === id);
  root.replaceChildren();

  if (!pl) {
    const head = document.createElement("div");
    head.className = "pl-head";
    head.innerHTML = `<h1>${id ? "Playlist not found" : "Playlists"}</h1>`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-solid";
    btn.dataset.newPlaylist = "";
    btn.innerHTML = `${iconSvg("plus")}<span>New playlist</span>`;
    head.append(btn);
    root.append(head);
    if (!playlists.length) {
      root.insertAdjacentHTML("beforeend", `<p class="muted">No playlists yet. Make one, then add songs with the plus button in the Library.</p>`);
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "pl-grid";
    for (const p of playlists) {
      const first = playlistTracks(p)[0];
      const li = document.createElement("li");
      li.innerHTML = `<a href="/playlist/#${esc(p.id)}" data-pl-link="${esc(p.id)}"><span class="cover cover-lg" style="background:${first ? esc(first.bg) : "var(--panel-2)"}">${first ? "" : iconSvg("list")}</span>
        <span class="card-title">${esc(p.name)}</span><span class="card-artist">${p.tracks.length} ${p.tracks.length === 1 ? "track" : "tracks"}</span></a>`;
      ul.append(li);
    }
    root.append(ul);
    return;
  }

  const list = playlistTracks(pl);
  const total = list.reduce((n, t) => n + (t.duration ?? 0), 0);
  const head = document.createElement("div");
  head.className = "pl-head";
  head.innerHTML = `<div><h1></h1><p class="muted small">${list.length} ${list.length === 1 ? "track" : "tracks"}${total ? `, ${Math.max(1, Math.round(total / 60))} min` : ""}</p></div>`;
  head.querySelector("h1")!.textContent = pl.name;
  const actions = document.createElement("div");
  actions.className = "pl-actions";
  actions.innerHTML = `<button type="button" class="btn-play" data-play-all data-queue="playlist:${esc(pl.id)}" ${list.length ? "" : "disabled"}>${iconSvg("play")}<span>Play</span></button>
    <button type="button" class="btn-plain" data-rename="${esc(pl.id)}">${iconSvg("pencil")}<span>Rename</span></button>
    <button type="button" class="btn-plain" data-delete="${esc(pl.id)}">${iconSvg("trash")}<span>Delete</span></button>`;
  head.append(actions);
  root.append(head);

  if (!list.length) {
    root.insertAdjacentHTML("beforeend", `<p class="muted">This playlist is empty. Add songs with the plus button in the <a href="/library/">Library</a>.</p>`);
    return;
  }
  const table = document.createElement("table");
  table.className = "tracks";
  table.dataset.queue = `playlist:${pl.id}`;
  table.innerHTML = `<thead><tr><th class="c-num" scope="col">#</th><th scope="col">Title</th><th class="c-album" scope="col">Album</th><th class="c-time" scope="col">Duration</th><th class="c-act" scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody></tbody>`;
  const body = table.querySelector("tbody")!;
  list.forEach((t, i) => body.append(trackRow(t, i, true)));
  root.append(table);
  markCurrent();
}

// ---------------------------------------------------------------- one click handler for everything
document.addEventListener("click", async (e) => {
  const t = e.target as HTMLElement;

  if (t.closest("[data-theme-toggle]")) {
    const root = document.documentElement;
    const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = nextTheme;
    try {
      localStorage.setItem("theme", nextTheme);
    } catch {}
    return;
  }

  const plLink = t.closest<HTMLAnchorElement>("[data-pl-link]");
  if (plLink && location.pathname.startsWith("/playlist") && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    e.preventDefault();
    history.pushState(null, "", plLink.getAttribute("href")!);
    renderSidebar();
    renderPlaylistView();
    return;
  }

  if (t.closest("[data-new-playlist]")) {
    const p = await createPlaylist();
    if (p) navigate(`/playlist/#${p.id}`).then(() => {
      renderSidebar();
      renderPlaylistView();
    });
    return;
  }

  const add = t.closest<HTMLElement>("[data-add]");
  if (add?.dataset.id) return openAdd(add.dataset.id);

  const rm = t.closest<HTMLElement>("[data-remove]");
  if (rm?.dataset.id) {
    const p = playlists.find((x) => x.id === decodeURIComponent(location.hash.slice(1)));
    if (p) {
      p.tracks.splice(p.tracks.indexOf(rm.dataset.id), 1);
      savePlaylists();
    }
    return;
  }

  const ren = t.closest<HTMLElement>("[data-rename]");
  if (ren) {
    const p = playlists.find((x) => x.id === ren.dataset.rename);
    if (p) {
      const name = await askName("Rename playlist", p.name, "Save");
      if (name) {
        p.name = name;
        savePlaylists();
      }
    }
    return;
  }

  const del = t.closest<HTMLElement>("[data-delete]");
  if (del) {
    const p = playlists.find((x) => x.id === del.dataset.delete);
    if (p && confirm(`Delete "${p.name}"? The songs stay in the library.`)) {
      playlists = playlists.filter((x) => x !== p);
      savePlaylists();
      history.replaceState(null, "", "/playlist/");
      renderSidebar();
      renderPlaylistView();
    }
    return;
  }

  const all = t.closest<HTMLElement>("[data-play-all]");
  if (all) {
    const ids = queueFor(all.dataset.queue);
    if (ids.length) playFrom(ids, ids[0]);
    return;
  }

  const playBtn = t.closest<HTMLElement>("[data-play]");
  const row = playBtn ?? (t.closest("[data-row]") && !t.closest("button, a") ? t.closest<HTMLElement>("[data-row]") : null);
  if (row?.dataset.id) {
    if (row.dataset.id === currentId) return toggle();
    const ids = queueFor(row.closest<HTMLElement>("[data-queue]")?.dataset.queue);
    playFrom(ids, row.dataset.id);
  }
});

document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target as HTMLElement;
  if (el.closest("input, textarea, select, button, a, dialog, [contenteditable]")) return;
  e.preventDefault();
  toggle();
});

window.addEventListener("hashchange", () => {
  renderSidebar();
  renderPlaylistView();
});
window.addEventListener("popstate", () => {
  renderSidebar();
  renderPlaylistView();
});
window.addEventListener("storage", (e) => {
  if (e.key === PL_KEY) {
    try {
      playlists = JSON.parse(e.newValue || "[]");
    } catch {}
    renderSidebar();
    renderPlaylistView();
  }
});

document.addEventListener("astro:page-load", () => {
  renderSidebar();
  renderPlaylistView();
  syncState();
});

initPlayer();
