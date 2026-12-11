// node tools/tracking-test.mjs: Trakt and Simkl sign in with a code, get Hank's scrobbles, and mark
// here what's watched there (adding only)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n")
  .replace(/const TRAKT_CLIENT_ID = "[^"]*";/, 'const TRAKT_CLIENT_ID = "tid";')
  .replace(/const SIMKL_CLIENT_ID = "[^"]*";/, 'const SIMKL_CLIENT_ID = "sid";');
// Hank's t(), which the sliced code calls (English: no interface language here)
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const from = source.indexOf("  const TRAKT_CLIENT_ID = ");
const to = source.indexOf("\n  };\n", source.indexOf("  const tracking = {", from));
assert.ok(from > 0 && to > from, "tracking found");

const saved = new Map();
let calls = [];
let replies = []; // [match, status, body] answered in turn; the first that matches is used once
let now = 1_000_000;
let viewer = "v1";
let dispatched = [];
let metaState = null;
const answer = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const ctx = {
  console, JSON, Number, String, Object, Array, Math, Map, Set, URLSearchParams, encodeURIComponent, decodeURIComponent, parseInt, Promise, Error,
  setTimeout: (f) => setImmediate(f),
  Date: { now: () => now },
  AbortSignal: { timeout: () => undefined },
  PLUGIN_VERSION: "2.47.0",
  localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  viewers: { current: () => ({ id: viewer, name: viewer }) },
  scrobble: { on: () => () => {} },
  animeSync: { render() {} },
  importHistory: { seen: () => null },
  log() {},
  location: { hash: "" },
  core: () => ({ getState: async () => metaState, dispatch: async (a, field) => { dispatched.push({ ...a.args, field }); } }),
  fetch: async (url, init) => {
    const body = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : init.body ? JSON.parse(init.body) : null;
    calls.push({ url, method: init.method, body, headers: init.headers });
    const i = replies.findIndex(([m]) => url.includes(m));
    if (i < 0) return answer({}, 404);
    const [, status, reply] = replies.splice(i, 1)[0];
    return answer(reply, status);
  },
};
vm.runInNewContext(i18n + "\n" + source.slice(from, to + 5) + "\nthis.tracking = tracking; this.trackedItem = trackedItem;", ctx);
const { tracking, trackedItem } = ctx;
const settle = async () => { for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r)); };
const json = (x) => JSON.parse(JSON.stringify(x));

// What a Stremio video is to Trakt and Simkl
assert.deepEqual(json(trackedItem({ type: "movie", metaId: "tt1375666" })), { movie: { ids: { imdb: "tt1375666" } } });
assert.deepEqual(json(trackedItem({ type: "series", metaId: "tt0903747", videoId: "tt0903747:2:5" })), { show: { ids: { imdb: "tt0903747" } }, episode: { season: 2, number: 5 } });
assert.deepEqual(json(trackedItem({ type: "series", metaId: "tmdb:1396", videoId: "tmdb:1396:1:3" })), { show: { ids: { tmdb: 1396 } }, episode: { season: 1, number: 3 } });
assert.equal(trackedItem({ type: "series", metaId: "kitsu:7442", videoId: "kitsu:7442:3" }), null);
assert.equal(trackedItem({ type: "series", metaId: "tt0903747", videoId: "tt0903747" }), null);
console.log("PASS IMDb and TMDB titles are matched, episodes by season and number");

// Signing in: a code, then the tokens once the viewer has typed it (Trakt waits with 400s, Simkl says so)
replies = [
  ["auth.trakt.tv/oauth/device/code", 200, { device_code: "dev", user_code: "ABCD1234", verification_url: "https://trakt.tv/activate", expires_in: 600, interval: 5 }],
  ["auth.trakt.tv/oauth/device/token", 400, {}],
  ["auth.trakt.tv/oauth/device/token", 200, { access_token: "ta", refresh_token: "tr", expires_in: 7 * 86400 }],
  ["api.trakt.tv/users/settings", 200, { user: { username: "kee" } }],
];
let link = await tracking.connect("trakt");
assert.equal(link, "https://trakt.tv/activate");
assert.equal(tracking.connecting.code, "ABCD1234");
viewer = "v2"; // picked meanwhile: the sign-in stays with whoever started it
await settle();
viewer = "v1";
assert.equal(saved.get("dxbi.tracking:v2"), undefined);
let a = JSON.parse(saved.get("dxbi.tracking:v1"));
assert.deepEqual({ access: a.trakt.access, refresh: a.trakt.refresh, name: a.trakt.name }, { access: "ta", refresh: "tr", name: "kee" });
assert.equal(calls.find((c) => c.url.endsWith("/oauth/device/token")).body.code, "dev");
assert.ok(!calls.some((c) => c.body && "client_secret" in c.body), "no client secret anywhere");
assert.equal(calls.find((c) => c.url.includes("users/settings")).headers["trakt-api-key"], "tid");
replies = [
  ["api.simkl.com/oauth2/device", 200, { device_code: "sdev", user_code: "XY12", verification_uri: "https://simkl.com/pin", expires_in: 900, interval: 5 }],
  ["api.simkl.com/oauth2/token", 400, { error: "authorization_pending" }],
  ["api.simkl.com/oauth2/token", 200, { access_token: "sa", refresh_token: "sr", expires_in: 7 * 86400 }],
  ["api.simkl.com/users/settings", 200, { user: { name: "Kee" } }],
];
calls = [];
await tracking.connect("simkl");
await settle();
a = JSON.parse(saved.get("dxbi.tracking:v1"));
assert.equal(a.simkl.name, "Kee");
assert.equal(calls[0].body.scope, "media:read media:write");
assert.match(calls.find((c) => c.url.includes("users/settings")).url, /client_id=sid&app-name=hank&app-version=2\.47\.0/);
assert.ok(a.trakt, "Trakt stays connected");
// a code the viewer turned down ends it
replies = [["auth.trakt.tv/oauth/device/code", 200, { device_code: "d2", user_code: "Q", verification_url: "u", expires_in: 600, interval: 5 }], ["auth.trakt.tv/oauth/device/token", 418, {}]];
await tracking.connect("trakt");
await settle();
assert.equal(tracking.connecting, null);
assert.equal(JSON.parse(saved.get("dxbi.tracking:v1")).trakt.access, "ta", "the old sign-in stays");
console.log("PASS signing in with a code, no client secret");

// Scrobbling to both
calls = [];
replies = [["api.trakt.tv/scrobble/stop", 201, { action: "scrobble" }], ["api.simkl.com/scrobble/stop", 201, { action: "scrobble" }]];
tracking.onScrobble({ action: "stop", type: "series", metaId: "tt0903747", videoId: "tt0903747:2:5", progress: 95 });
await settle();
assert.deepEqual(json(calls.map((c) => c.body)), [{ show: { ids: { imdb: "tt0903747" } }, episode: { season: 2, number: 5 }, progress: 95 }, { show: { ids: { imdb: "tt0903747" } }, episode: { season: 2, number: 5 }, progress: 95 }]);
assert.equal(calls[0].headers.Authorization, "Bearer ta");
assert.equal(JSON.parse(saved.get("dxbi.tracking:v1")).last.text, "S2 E5 marked watched on Trakt and Simkl");
calls = [];
tracking.onScrobble({ action: "start", type: "series", metaId: "kitsu:1", videoId: "kitsu:1:1", progress: 0 });
tracking.onScrobble({ action: "stop", type: "movie", metaId: "tt1", progress: 0.5 });
await settle();
assert.equal(calls.length, 0, "anime by Kitsu id and a stop under 1% aren't sent");
console.log("PASS scrobbles go to both, and a finished one is noted");

// A token nearly up: one refresh for calls at the same time (a refresh token works once)
a = JSON.parse(saved.get("dxbi.tracking:v1"));
a.trakt.until = now + 1000;
saved.set("dxbi.tracking:v1", JSON.stringify(a));
delete a.simkl;
saved.set("dxbi.tracking:v1", JSON.stringify(a));
calls = [];
replies = [["auth.trakt.tv/oauth/token", 200, { access_token: "ta2", refresh_token: "tr2", expires_in: 7 * 86400 }], ["scrobble/start", 201, {}], ["scrobble/pause", 201, {}]];
tracking.onScrobble({ action: "start", type: "movie", metaId: "tt1", progress: 10 });
tracking.onScrobble({ action: "pause", type: "movie", metaId: "tt1", progress: 11 });
await settle();
assert.equal(calls.filter((c) => c.url.endsWith("/oauth/token")).length, 1);
assert.deepEqual(json(calls.filter((c) => c.url.includes("scrobble")).map((c) => c.headers.Authorization)), ["Bearer ta2", "Bearer ta2"]);
assert.equal(JSON.parse(saved.get("dxbi.tracking:v1")).trakt.refresh, "tr2");
// turned down: signed out
a = JSON.parse(saved.get("dxbi.tracking:v1"));
a.trakt.until = now + 1000;
saved.set("dxbi.tracking:v1", JSON.stringify(a));
replies = [["auth.trakt.tv/oauth/token", 401, { error: "invalid_grant" }]];
tracking.onScrobble({ action: "start", type: "movie", metaId: "tt1", progress: 10 });
await settle();
assert.equal(JSON.parse(saved.get("dxbi.tracking:v1")).trakt.signedOut, true);
console.log("PASS one refresh at a time, and a refused one signs out");

// Watched there → watched here, adding only, once per title
a = JSON.parse(saved.get("dxbi.tracking:v1"));
a.trakt = { access: "ta", refresh: "tr", until: now + 7 * 86400e3, name: "kee" };
a.simkl = { access: "sa", refresh: "sr", until: now + 7 * 86400e3, name: "Kee" };
saved.set("dxbi.tracking:v1", JSON.stringify(a));
const ep = (n, watched = false) => ({ id: `tt0903747:1:${n}`, season: 1, episode: n, watched });
metaState = { metaItem: { content: { type: "Ready", content: { id: "tt0903747", type: "series", videos: [ep(1, true), ep(2), ep(3), ep(4)] } } }, libraryItem: null };
ctx.location.hash = "#/detail/series/tt0903747/tt0903747%3A1%3A1";
replies = [
  ["api.trakt.tv/shows/tt0903747/progress/watched", 200, { seasons: [{ number: 1, episodes: [{ number: 1, completed: true }, { number: 2, completed: true }, { number: 4, completed: false }] }] }],
  ["api.simkl.com/sync/watched", 200, [{ result: true, seasons: [{ number: 1, episodes: [{ number: 3, watched: true }] }] }]],
];
dispatched = [];
await tracking.ensure();
assert.deepEqual(json(dispatched.map((d) => d.args[0].episode)), [2, 3]);
assert.equal(dispatched[0].action, "MarkVideoAsWatched");
assert.equal(dispatched[0].field, "meta_details");
calls = [];
await tracking.ensure();
assert.equal(calls.length, 0, "once per title");
metaState = { metaItem: { content: { type: "Ready", content: { id: "tt1375666", type: "movie", videos: [] } } }, libraryItem: { state: { timesWatched: 0 } } };
ctx.location.hash = "#/detail/movie/tt1375666/tt1375666";
replies = [["api.trakt.tv/sync/watched/movies", 200, [{ movie: { ids: { imdb: "tt1375666" } } }]], ["api.simkl.com/sync/watched", 200, [{ result: false, list: null }]]];
dispatched = [];
await tracking.ensure();
assert.deepEqual(json(dispatched), [{ action: "MarkAsWatched", args: true, field: "meta_details" }]);
metaState = { metaItem: { content: { type: "Ready", content: { id: "tt0816692", type: "movie", videos: [] } } }, libraryItem: { state: { timesWatched: 2 } } };
ctx.location.hash = "#/detail/movie/tt0816692/tt0816692";
replies = [["api.simkl.com/sync/watched", 200, [{ result: true, list: "completed" }]]];
dispatched = [];
await tracking.ensure();
assert.equal(dispatched.length, 0, "already watched here: left alone");
assert.equal(calls.filter((c) => c.url.includes("sync/watched/movies")).length, 1, "Trakt's watched films are asked once in a while");
console.log("PASS what's watched on Trakt and Simkl is marked here, adding only");
