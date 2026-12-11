// node tools/stream-health-test.mjs: releases that played or failed on this device are noted, marked
// ✓ or ✗ in the list, and Just press Play and its spares skip the failed ones while others are left
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
// Hank's t(), which the sliced code calls (English: no interface language here)
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const start = source.indexOf("  const FLAG_LANG = {");
const end = source.indexOf("  const streamTools = {");
assert.ok(start > 0 && end > start && source.slice(start, end).includes("const streamHealth = {"), "stream health found");

const saved = new Map();
let route = "player";
let playerStream = null;
let video = null;
let errorShown = false;
let ticks = [];
let listeners = [];
const row = (href) => {
  const attrs = { href };
  return { getAttribute: (k) => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; }, attrs };
};
const rows = [row("#/player/a"), row("#/player/b"), row("#/player/c")];
const ctx = {
  console, JSON, Object, Array, Math, Map, Set, Number, String, Promise, RegExp, Error,
  Date,
  IN_TV: false,
  localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  location: { hash: "#/player/a" },
  currentRoute: () => route,
  setInterval: (f) => { ticks.push(f); return ticks.length; },
  clearInterval: () => {},
  document: {
    querySelector: (sel) => (sel.includes("error-layer") ? (errorShown ? {} : null) : sel.includes("video") ? video : null),
    querySelectorAll: () => [],
  },
  core: () => ({
    getState: async (model) => model === "player"
      ? { selected: { stream: playerStream } }
      : { streams: [{ content: { type: "Ready", content: [
          { infoHash: "AAAA", deepLinks: { player: "#/player/a" } },
          { url: "https://rd.example/dl/bbbb/file.mkv", behaviorHints: { filename: "Film.1080p.mkv" }, deepLinks: { player: "#/player/b" } },
          { infoHash: "cccc", deepLinks: { player: "#/player/c" } },
        ] } }] },
  }),
  watchParty: { streamHints: (st) => ({ infoHash: st.infoHash ? st.infoHash.toLowerCase() : null, filename: st.behaviorHints?.filename || null }) },
  webTorrents: { norm: (h) => String(h || "").replace(/^[^#]*#/, "") },
  rows,
  scrobble: { on: (fn) => { listeners.push(fn); return () => {}; } },
};
vm.runInNewContext(`${i18n}\n${source.slice(start, end)}\nObject.assign(dpage, { streamPanel: () => ({}), streamList: () => ({}), streamItems: () => rows }); this.streamHealth = streamHealth; this.streamChoice = streamChoice; this.describeStream = describeStream;`, ctx);
const { streamHealth, streamChoice, describeStream } = ctx;
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
// A season pack: each file of the torrent is its own release, so one bad episode doesn't mark the rest
assert.equal(streamHealth.keyOf({ infoHash: "dddd", fileIdx: 2 }), "dddd:2");
assert.notEqual(streamHealth.keyOf({ infoHash: "dddd", fileIdx: 3 }), streamHealth.keyOf({ infoHash: "dddd", fileIdx: 2 }));
assert.equal(streamHealth.keyOf({ infoHash: "eeee", fileIdx: null }), "eeee", "a torrent of one file keeps its old key");
assert.equal(streamHealth.keyOf({ filename: "Film.mkv" }), "Film.mkv");
console.log("PASS each file of a season pack is marked on its own");
const fresh = () => { saved.clear(); streamHealth.data = null; streamHealth.current = null; ticks = []; };

// The web and desktop player: playing two seconds is a ✓, five seconds of Stremio's error a ✗
playerStream = { infoHash: "AAAA" };
await streamHealth.ensure();
assert.equal(streamHealth.current.key, "aaaa");
video = { currentTime: 3 };
ticks.at(-1)();
assert.equal(streamHealth.get("aaaa"), "ok");
ctx.location.hash = "#/player/c";
playerStream = { infoHash: "cccc" };
video = { currentTime: 0 };
errorShown = true;
await streamHealth.ensure();
const realNow = Date.now;
ticks.at(-1)();
Date.now = () => realNow() + 6000;
ticks.at(-1)();
Date.now = realNow;
assert.equal(streamHealth.get("cccc"), "fail");
assert.deepEqual(JSON.parse(saved.get("dxbi.streamHealth")).cccc[0], 0, "kept on this device");
console.log("PASS a release that played is noted ✓, one that showed Stremio's error for 5 s ✗");

// A later play wins: a release that failed once and then played is ✓
streamHealth.set("cccc", true);
assert.equal(streamHealth.get("cccc"), "ok");
streamHealth.set("cccc", false);

// The TV: its own player says when it plays or fails, for the release the page is on
ctx.IN_TV = true;
streamHealth.current = null;
ctx.location.hash = "#/player/b";
playerStream = { url: "https://rd.example/dl/bbbb/file.mkv", behaviorHints: { filename: "Film.1080p.mkv" } };
await streamHealth.ensure();
streamHealth.failed();
assert.equal(streamHealth.get("Film.1080p.mkv"), "fail");
listeners.at(-1)({ action: "start" });
assert.equal(streamHealth.get("Film.1080p.mkv"), "ok");
ctx.location.hash = "#/detail/movie/tt1";
streamHealth.failed();
assert.equal(streamHealth.get("Film.1080p.mkv"), "ok", "nothing noted once the page has left the player");
ctx.IN_TV = false;
console.log("PASS the TV's player notes ✓ and ✗ for the release it played");

// The list: each row is matched to its release by its player address, and marked
route = "detail";
await streamHealth.ensure();
await streamHealth.refresh();
streamHealth.mark();
assert.deepEqual(rows.map((r) => r.attrs["data-dx-health"] ?? ""), ["ok", "ok", "fail"]);
streamHealth.set("cccc", true);
streamHealth.mark();
assert.equal(rows[2].attrs["data-dx-health"], "ok");
streamHealth.set("cccc", false);
streamHealth.mark();
console.log("PASS rows are marked ✓ or ✗, and change when the note does");

// Just press Play and its spares: failed releases only when nothing else is left
const item = (name, desc, infoHash) => ({ d: describeStream(name, `${name}\n${desc}`), hint: { infoHash }, torrent: false, label: desc });
const best4k = item("[RD+] Torrentio\n4k", "Film.2160p.WEB-DL 👤 40 💾 18 GB", "cccc");
const good1080 = item("[RD+] Torrentio\n1080p", "Film.1080p.WEB-DL 👤 12 💾 4 GB", "dddd");
const ok720 = item("[RD+] Torrentio\n720p", "Film.720p.WEB-DL 👤 12 💾 2 GB", "eeee");
assert.equal(streamChoice.choose([best4k, good1080, ok720]).item, good1080, "the 4K one failed here");
assert.equal(streamChoice.choose([best4k, good1080], { infoHash: "cccc" }).item, good1080, "not even when chosen last time");
assert.equal(streamChoice.choose([best4k]).item, best4k, "all that's left");
const spares = streamChoice.spares([best4k, good1080, ok720], ok720);
assert.deepEqual([...spares].map((x) => x.hint.infoHash), ["dddd"]);
console.log("PASS Just press Play and its spares skip releases that failed here");

// Kept small: the oldest notes go first
fresh();
streamHealth.MAX = 3;
for (const k of ["k1", "k2", "k3", "k4"]) streamHealth.set(k, true);
assert.deepEqual(Object.keys(JSON.parse(saved.get("dxbi.streamHealth"))).sort(), ["k2", "k3", "k4"]);
console.log("PASS only the newest notes are kept");
