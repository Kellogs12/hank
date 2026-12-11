// node tools/anime-sync-test.mjs: a watched anime episode moves AniList and MyAnimeList on, and
// never moves a list back
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { createHash } from "node:crypto";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
// Hank's t(), which the sliced code calls (English: no interface language here)
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const from = source.indexOf("  const ANILIST_CLIENT_ID = ");
const to = source.indexOf("\n  };\n", source.indexOf("  const tracking = {", from));
assert.ok(from > 0 && to > from, "anime tracking found");

const saved = new Map();
let calls = [];
let anilist = { episodes: 12, mediaListEntry: { progress: 2, status: "CURRENT" } };
let mal = { num_episodes: 12, my_list_status: { num_episodes_watched: 2, status: "watching" } };
let now = 1_000_000;
let viewer = "v1";
let during = null; // runs while an update waits for the ids
let handoffs = []; // what the relay answers Hank's pick-ups with, in turn
const answer = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const ctx = {
  console, JSON, Number, String, Object, Array, Math, URLSearchParams, encodeURIComponent, Uint8Array, TextEncoder, Promise, crypto: globalThis.crypto,
  setTimeout: (f) => setImmediate(f), IN_TV: false,
  Date: { now: () => now },
  AbortSignal: { timeout: () => undefined },
  localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  viewers: { current: () => ({ id: viewer, name: viewer }) },
  scrobble: { on: () => () => {} },
  skip: { malId: async (kitsu) => { if (during) { during(); during = null; } return kitsu === "7442" ? 16498 : null; } },
  reviews: {
    anilistByMal: async (m) => (String(m) === "16498" ? "16498" : null),
    load: async () => ({ ids: { mal: "52991", anilist: "154587" } }),
  },
  esc: (s) => s, ensureExtrasStyle() {}, document: {}, window: {}, PLUGIN_VERSION: "0", log() {}, location: { hash: "" }, core: () => ({}),
  fetch: async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url, body, auth: init.headers.Authorization });
    if (url === "https://graphql.anilist.co") {
      if (init.headers.Authorization === "Bearer dead") return answer({ errors: [{ status: 401 }] }, 400);
      if (body.query.startsWith("query{Viewer")) return answer({ data: { Viewer: { id: 1, name: "anna" } } });
      if (body.query.startsWith("mutation")) return answer({ data: { SaveMediaListEntry: { id: 1 } } });
      return answer({ data: { Media: anilist } });
    }
    if (url.includes("/handoff/")) { const h = handoffs.shift(); return h ? answer(h) : answer({ error: "not yet" }, 404); }
    if (url.endsWith("/mal/api/users/@me")) return answer({ name: "mo" });
    if (url.endsWith("/mal/token")) return answer({ access_token: "new", refresh_token: "ref2", expires_in: 3600 });
    if (url.includes("/my_list_status")) return answer({});
    if (url.includes("/mal/api/anime/")) return answer(mal);
    return answer({}, 404);
  },
};
vm.runInNewContext(i18n + "\n" + source.slice(from, to + 5) + "\nthis.tracking = tracking; this.animeSync = animeSync; this.animeEpisode = animeEpisode; this.qrPath = qrPath;", ctx);
const { animeSync: sync, animeEpisode, qrPath } = ctx;
const settle = async () => { for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r)); };

// The TV's QR code (this one read back by macOS's own QR reader when it was written)
assert.equal(createHash("sha256").update(qrPath("https://hank-anime.keeganlabutte77.workers.dev/m/AbCdEfGhIjKlMnOpQrStUvWx").d).digest("hex"), "cc13d72b0858fe6977b6af798cb17268dfa135f50558a0a1afc48b605e37039f");
assert.equal(qrPath("hi").size, 21);
assert.throws(() => qrPath("x".repeat(79)));
console.log("PASS the TV's QR code is drawn as before");

// Signing in: a relay link, then the tokens picked up when the relay has them (for the viewer of then)
handoffs = [null, null, { site: "mal", access_token: "acc", refresh_token: "r1", expires_in: 3600 }];
let link = sync.connect("mal");
assert.match(link, /^https:\/\/hank-anime\.keeganlabutte77\.workers\.dev\/m\/[A-Za-z0-9_-]{24}$/);
assert.equal(sync.state().services.find((x) => x.id === "mal").waiting, true);
viewer = "v9";
await settle();
viewer = "v1";
assert.equal(saved.get("dxbi.anime:v9"), undefined, "saved for the viewer who started it");
let first = JSON.parse(saved.get("dxbi.anime:v1"));
assert.deepEqual({ access: first.mal.access, refresh: first.mal.refresh, name: first.mal.name }, { access: "acc", refresh: "r1", name: "mo" });
assert.equal(sync.connecting, null);
handoffs = [{ site: "anilist", access_token: "al" }];
sync.connect("anilist");
await settle();
assert.equal(JSON.parse(saved.get("dxbi.anime:v1")).anilist.name, "anna");
assert.ok(JSON.parse(saved.get("dxbi.anime:v1")).mal, "the other account stays");
handoffs = [null, { site: "anilist", access_token: "other" }];
sync.connect("anilist");
sync.connecting = null; // cancelled
await settle();
assert.equal(JSON.parse(saved.get("dxbi.anime:v1")).anilist.token, "al", "a cancelled sign-in isn't picked up");
saved.clear();
handoffs = [];
console.log("PASS signing in through the relay, with nothing to paste");

// Which episode a video is
const ep = (type, metaId, videoId) => JSON.stringify(animeEpisode({ type, metaId, videoId }));
assert.equal(ep("series", "kitsu:7442", "kitsu:7442:3"), JSON.stringify({ site: "kitsu", id: "7442", episode: 3 }));
assert.equal(ep("series", "mal:5114", "mal:5114:64"), JSON.stringify({ site: "mal", id: "5114", episode: 64 }));
assert.equal(ep("series", "tt22248376", "tt22248376:1:5"), JSON.stringify({ site: "other", episode: 5 }));
assert.equal(ep("series", "tt22248376", "tt22248376:2:5"), "null", "season 2 of an IMDb show isn't guessed");
assert.equal(ep("movie", "tt5311514", "tt5311514"), JSON.stringify({ site: "other", episode: 1 }));
assert.equal(ep("series", "kitsu:7442", "kitsu:7442"), "null");
console.log("PASS episodes are matched only where the entry is certain");

// Signed in to both; episode 3 watched
saved.set("dxbi.anime:v1", JSON.stringify({ anilist: { token: "al", name: "anna" }, mal: { access: "old", refresh: "ref", until: now - 1 } }));
await sync.update({ action: "stop", type: "series", metaId: "kitsu:7442", videoId: "kitsu:7442:3", progress: 95 });
const save = calls.find((c) => c.body && c.body.query && c.body.query.startsWith("mutation"));
assert.deepEqual({ ...save.body.variables }, { id: 16498, p: 3, s: "CURRENT" });
assert.ok(calls.some((c) => c.url.endsWith("/mal/token") && c.body.refresh === "ref"), "an expired MyAnimeList token is refreshed first");
const patch = calls.find((c) => c.url.includes("/my_list_status"));
assert.deepEqual({ ...patch.body }, { status: "watching", num_watched_episodes: 3 });
assert.equal(patch.auth, "Bearer new");
let a = JSON.parse(saved.get("dxbi.anime:v1"));
assert.equal(a.mal.access, "new");
assert.equal(a.mal.refresh, "ref2");
assert.match(a.last.text, /Episode 3 .*AniList and MyAnimeList/);
console.log("PASS a watched episode moves both lists on (refreshing MyAnimeList's token)");

// Never back, and finished entries stay finished
calls = [];
anilist = { episodes: 12, mediaListEntry: { progress: 8, status: "CURRENT" } };
mal = { num_episodes: 12, my_list_status: { num_episodes_watched: 2, status: "completed" } };
await sync.update({ action: "stop", type: "series", metaId: "kitsu:7442", videoId: "kitsu:7442:3", progress: 95 });
assert.ok(!calls.some((c) => (c.body && c.body.query && c.body.query.startsWith("mutation")) || c.url.includes("/my_list_status")), "nothing written");
console.log("PASS a list is never moved back, and a finished one is left alone");

// The last episode finishes it
calls = [];
anilist = { episodes: 12, mediaListEntry: null };
mal = { num_episodes: 12, my_list_status: {} };
await sync.update({ action: "stop", type: "series", metaId: "kitsu:7442", videoId: "kitsu:7442:12", progress: 99 });
assert.equal(calls.find((c) => c.body && c.body.query && c.body.query.startsWith("mutation")).body.variables.s, "COMPLETED");
assert.equal(calls.find((c) => c.url.includes("/my_list_status")).body.status, "completed");
console.log("PASS the last episode marks it completed");

// A token AniList no longer takes: marked signed out, MyAnimeList still updates
calls = [];
anilist = { episodes: 12, mediaListEntry: { progress: 0, status: "CURRENT" } };
mal = { num_episodes: 12, my_list_status: { num_episodes_watched: 0, status: "watching" } };
a = JSON.parse(saved.get("dxbi.anime:v1"));
a.anilist.token = "dead";
saved.set("dxbi.anime:v1", JSON.stringify(a));
await sync.update({ action: "stop", type: "series", metaId: "tt22248376", videoId: "tt22248376:1:4", progress: 90 });
a = JSON.parse(saved.get("dxbi.anime:v1"));
assert.equal(a.anilist.signedOut, true);
assert.equal(calls.find((c) => c.url.includes("/my_list_status")).url, "https://hank-anime.keeganlabutte77.workers.dev/mal/api/anime/52991/my_list_status");
console.log("PASS a signed-out account is marked so, and the other one still updates");

// Past an entry's last episode (a season split into two entries): nothing written
calls = [];
anilist = { episodes: 12, mediaListEntry: { progress: 10, status: "CURRENT" } };
mal = { num_episodes: 12, my_list_status: { num_episodes_watched: 10, status: "watching" } };
a = JSON.parse(saved.get("dxbi.anime:v1"));
a.anilist = { token: "al", name: "anna" };
saved.set("dxbi.anime:v1", JSON.stringify(a));
await sync.update({ action: "stop", type: "series", metaId: "tt22248376", videoId: "tt22248376:1:13", progress: 95 });
assert.ok(!calls.some((c) => (c.body && c.body.query && c.body.query.startsWith("mutation")) || c.url.includes("/my_list_status")), "episode 13 of a 12-episode entry isn't written");
console.log("PASS an episode past an entry's length is left alone");

// Another viewer picked while it runs: the first viewer's sign-in stays theirs
const before = saved.get("dxbi.anime:v1");
during = () => { viewer = "v2"; };
anilist = { episodes: 12, mediaListEntry: { progress: 3, status: "CURRENT" } };
await sync.update({ action: "stop", type: "series", metaId: "kitsu:7442", videoId: "kitsu:7442:4", progress: 95 });
assert.equal(saved.get("dxbi.anime:v2"), undefined, "nothing saved for the viewer picked meanwhile");
assert.match(JSON.parse(saved.get("dxbi.anime:v1")).last.text, /Episode 4/);
viewer = "v1";

// Disconnected while it runs: stays disconnected
during = () => { const x = JSON.parse(saved.get("dxbi.anime:v1")); delete x.anilist; saved.set("dxbi.anime:v1", JSON.stringify(x)); };
anilist = { episodes: 12, mediaListEntry: { progress: 4, status: "CURRENT" } };
await sync.update({ action: "stop", type: "series", metaId: "kitsu:7442", videoId: "kitsu:7442:5", progress: 95 });
assert.equal(JSON.parse(saved.get("dxbi.anime:v1")).anilist, undefined, "the disconnect isn't undone");
assert.ok(JSON.parse(saved.get("dxbi.anime:v1")).mal, "MyAnimeList stays connected");
assert.ok(before);
console.log("PASS a viewer switch or a disconnect during an update is kept");

// Only finished watches count, once each
let updates = 0;
sync.update = async () => { updates++; };
a.anilist.signedOut = false;
saved.set("dxbi.anime:v1", JSON.stringify(a));
sync.onScrobble({ action: "pause", type: "series", metaId: "kitsu:1", videoId: "kitsu:1:1", progress: 95 });
sync.onScrobble({ action: "stop", type: "series", metaId: "kitsu:1", videoId: "kitsu:1:1", progress: 50 });
sync.onScrobble({ action: "stop", type: "series", metaId: "kitsu:1", videoId: "kitsu:1:1", progress: 85 });
sync.onScrobble({ action: "stop", type: "series", metaId: "kitsu:1", videoId: "kitsu:1:1", progress: 100 });
assert.equal(updates, 1);
saved.set("dxbi.anime:v1", "{}");
sync.onScrobble({ action: "stop", type: "series", metaId: "kitsu:2", videoId: "kitsu:2:1", progress: 100 });
assert.equal(updates, 1, "nothing connected: nothing to do");
console.log("PASS only a watch past 80% counts, once");
