// node tools/caching-progress-test.mjs: uncached debrid releases say "Add to my debrid", "Caching 42%"
// or "Cached: play" from the account's own list, and picking one that isn't ready adds it there
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
// Hank's t(), which the sliced code calls (English: no interface language here)
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const pFrom = source.indexOf("  const FLAG_LANG = {");
const pTo = source.indexOf("  const streamChoice = {");
const from = source.indexOf("  const DEBRID_ACCOUNTS = {");
const to = source.indexOf("\n  };\n", source.indexOf("  const debridCache = {", from));
assert.ok(pFrom > 0 && pTo > pFrom && from > 0 && to > from, "caching progress found");

const saved = new Map();
let calls = [];
let replies = []; // [url part, status, body], each used once in turn; a `sticky` one stays
let listeners = [];
let reads = 0;
const H = "a".repeat(40), H2 = "b".repeat(40), H3 = "c".repeat(40);
const stream = (name, hash, n) => ({ name, description: "Film.1080p.WEB-DL 💾 4 GB", url: `https://torrentio.strem.fun/resolve/realdebrid/KEY/${hash}/null/0/f.mkv`, deepLinks: { player: `#/player/${n}` } });
let streams = [
  stream("[RD download] Torrentio\n1080p", H, 1),
  stream("[RD+] Torrentio\n1080p", H2, 2), // cached already: left alone
  stream("[AD download] Torrentio\n1080p", H3, 3), // no AllDebrid key here: left alone
  { name: "[RD download] Evil", infoHash: "&tr=http://tracker.example/x", deepLinks: { player: "#/player/4" } }, // not a torrent hash
];
const el = (href) => {
  const attrs = { href };
  const top = { attrs: {}, getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  return { attrs, top, getAttribute: (k) => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; }, querySelector: () => top, closest() { return this; } };
};
const rows = [el("#/player/1"), el("#/player/2"), el("#/player/3"), el("#/player/4")];
const ctx = {
  console, JSON, Object, Array, String, Number, Date, Math, Error, Promise, URLSearchParams, URL, Map, Set, RegExp, encodeURIComponent,
  FormData: class { constructor() { this.parts = []; } append(k, v) { this.parts.push([k, v]); } toString() { return this.parts.map((p) => p.join("=")).join("&"); } },
  API: null, IN_APP: true, rows,
  AbortSignal: { timeout: () => undefined },
  localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  esc: String, ensureExtrasStyle() {},
  currentRoute: () => "detail",
  setInterval: () => 1, clearInterval() {},
  document: { addEventListener: (t, fn) => listeners.push(fn) },
  core: () => ({ getState: async () => (reads++, { streams: [{ content: { type: "Ready", content: streams } }] }) }),
  watchParty: { streamHints: (st) => ({ infoHash: st.infoHash || (/([a-f0-9]{40})/.exec(st.url || "") || [])[1] || null }) },
  webTorrents: { norm: (h) => String(h || "").replace(/^[^#]*#/, "") },
  fetch: async (url, init = {}) => {
    calls.push({ url, init, body: String(init.body || "") });
    const i = replies.findIndex(([m]) => url.includes(m));
    if (i < 0) return { ok: false, status: 404, json: async () => null };
    const [, status, body, sticky] = replies[i];
    if (!sticky) replies.splice(i, 1);
    return { ok: status < 400, status, json: async () => (body === undefined ? Promise.reject(new Error("no body")) : body) };
  },
};
vm.runInNewContext(`${i18n}\n${source.slice(pFrom, pTo)}\n${source.slice(from, to + 5)}\nObject.assign(dpage, { streamItems: () => rows, ITEM: "a" }); this.debridCache = debridCache; this.DEBRID_CACHE = DEBRID_CACHE;`, ctx);
const { debridCache: c, DEBRID_CACHE } = ctx;
const label = (i) => rows[i].top.attrs["data-dx-cache-label"] ?? "";
const json = (x) => JSON.parse(JSON.stringify(x));
const KEY = "RDKEY234567ABCDEFGHIJKLMNOPQRSTUVWXYZ";
saved.set("dxbi.debrid", JSON.stringify({ realdebrid: { key: KEY } }));

// Nothing on the account yet: "Add to my debrid" on the uncached Real-Debrid release only
replies = [["/torrents?limit", 200, []]];
c.ensure();
await new Promise((r) => setTimeout(r, 20)); // (ensure's own pass)
assert.deepEqual([label(0), label(1), label(2), label(3)], ["Add to my debrid", "", "", ""]);
assert.equal(rows[0].attrs["data-dx-cache"], "add");
assert.equal(c.rows.has("/player/4"), false, "an addon's value that isn't a torrent hash never reaches a magnet link");
assert.ok(calls.every((x) => new URL(x.url).host === "api.real-debrid.com" && !x.url.includes(KEY) && x.init.headers.Authorization === `Bearer ${KEY}`), "the key goes to Real-Debrid only, in a header");
console.log("PASS an uncached release on a service with a key says Add to my debrid; others are left alone");

// Page updates many a second while streams load: the list is read at most every 1.5 s
reads = 0;
for (let i = 0; i < 10; i++) c.ensure();
await new Promise((r) => setTimeout(r, 20));
assert.equal(reads, 0, "just read: not again on each page update");
c.at = Date.now() - 2000;
c.ensure();
await new Promise((r) => setTimeout(r, 20));
assert.equal(reads, 1);
console.log("PASS page updates read the stream list at most every 1.5 s");

// Picking it: added to the account instead of the green clip, then its files chosen once Real-Debrid asks
let stopped = 0;
const click = (row) => ({ target: row, preventDefault() { stopped++; }, stopPropagation() {} });
replies = [["/torrents/addMagnet", 201, { id: "ABC123" }], ["/torrents?limit", 200, [{ id: "ABC123", hash: H.toUpperCase(), status: "waiting_files_selection", progress: 0 }]], ["/selectFiles/ABC123", 204, undefined]];
calls = [];
listeners[0](click(rows[0]));
await new Promise((r) => setTimeout(r, 20));
assert.equal(stopped, 1, "the addon's clip doesn't open");
assert.match(calls[0].body, new RegExp(`magnet=magnet%3A%3Fxt%3Durn%3Abtih%3A${H}`));
assert.ok(calls.some((x) => x.url.endsWith("/selectFiles/ABC123") && x.body === "files=all"));
assert.equal(label(0), "Caching 0%");
console.log("PASS picking it adds it to Real-Debrid (files chosen) instead of playing the green clip");

// Progress, then ready: a ready one plays as normal
c.lists.clear();
replies = [["/torrents?limit", 200, [{ id: "ABC123", hash: H, status: "downloading", progress: 42.7 }]]];
await c.tick();
assert.equal(label(0), "Caching 42%");
listeners[0](click(rows[0]));
assert.equal(stopped, 2, "still caching: nothing opens");
c.lists.clear();
replies = [["/torrents?limit", 200, [{ id: "ABC123", hash: H, status: "downloaded", progress: 100 }]]];
await c.tick();
assert.equal(label(0), "Cached: play");
assert.equal(rows[0].attrs["data-dx-cache"], "ready");
listeners[0](click(rows[0]));
assert.equal(stopped, 2, "ready: the click plays it");
console.log("PASS Caching 42% while it downloads, then Cached: play, which plays");

// Dead on the service: says so, isn't added again, and picking it does what the addon does
c.lists.clear();
replies = [["/torrents?limit", 200, [{ id: "ABC123", hash: H, status: "dead", progress: 0 }]]];
calls = [];
await c.tick();
assert.equal(label(0), "Failed on Real-Debrid: try another");
assert.equal(rows[0].attrs["data-dx-cache"], "failed");
listeners[0](click(rows[0]));
await new Promise((r) => setTimeout(r, 20));
assert.equal(stopped, 2, "the click goes through");
assert.ok(!calls.some((x) => x.url.includes("addMagnet")), "not added again");
console.log("PASS a torrent dead on the service says so instead of Caching 0% forever");

// A torrent the viewer added elsewhere isn't touched; a refused key says so
c.lists.clear();
c.mine.clear();
replies = [["/torrents?limit", 200, [{ id: "OTHER", hash: H, status: "waiting_files_selection" }]]];
calls = [];
await c.tick();
assert.ok(!calls.some((x) => x.url.includes("selectFiles")), "only torrents added here get their files chosen");
c.lists.clear();
replies = [["/torrents?limit", 200, [], true], ["/torrents/addMagnet", 401, { error: "bad_token" }]];
await c.tick();
listeners[0](click(rows[0]));
await new Promise((r) => setTimeout(r, 20));
assert.equal(label(0), "Key refused: see Debrid accounts");
console.log("PASS others' torrents are left as they are; a refused key says so");

// The service is down, or turns the key down: the row says that before anyone picks it, and recovers
c.lists.clear();
c.errors.clear();
replies = [["/torrents?limit", 503, null]];
await c.tick();
assert.equal(label(0), "Real-Debrid isn't answering");
c.lists.clear();
replies = [["/torrents?limit", 401, { error: "bad_token" }]];
await c.tick();
assert.equal(label(0), "Key refused: see Debrid accounts");
c.lists.clear();
replies = [["/torrents?limit", 200, []]];
await c.tick();
assert.equal(label(0), "Add to my debrid");
console.log("PASS a service that's down says so instead of Add to my debrid");

// Without a key nothing changes: the addon's own behaviour
saved.set("dxbi.debrid", "{}");
await c.refresh();
c.mark();
assert.deepEqual([label(0), label(1), label(2), label(3)], ["", "", "", ""]);
console.log("PASS without a debrid key the list is left as it is");

// The other services' lists
const short = (list) => json(list).map((t) => [t.hash ?? null, t.progress, t.ready, t.failed]);
assert.deepEqual(short(DEBRID_CACHE.torbox.read({ data: [{ hash: H, progress: 0.425, download_state: "downloading" }, { hash: H2, download_finished: true }, { hash: H3, download_state: "stalled (no seeds)" }] })), [[H, 42, false, false], [H2, 100, true, false], [H3, 0, false, true]]);
assert.deepEqual(short(DEBRID_CACHE.alldebrid.read({ data: { magnets: { 1: { hash: H, statusCode: 1, downloaded: 50, size: 200 }, 2: { hash: H2, statusCode: 4 }, 3: { hash: H3, statusCode: 7 } } } })), [[H, 25, false, false], [H2, 100, true, false], [H3, 0, false, true]]);
assert.deepEqual(short(DEBRID_CACHE.premiumize.read({ transfers: [{ src: `magnet:?xt=urn:btih:${H}&dn=x`, status: "running", progress: 0.1 }, { src: "https://x", status: "finished" }, { src: `magnet:?xt=urn:btih:${H3}`, status: "error" }] })), [[H, 10, false, false], [null, 100, true, false], [H3, 0, false, true]]);
assert.deepEqual(short(DEBRID_CACHE.realdebrid.read([{ hash: H, status: "downloading", progress: 100 }, { hash: H2, status: "magnet_error" }])), [[H, 99, false, false], [H2, 0, false, true]], "not 100% until it's done");
console.log("PASS TorBox, AllDebrid and Premiumize lists are read");
