// node tools/viewer-subtitles-test.mjs: each viewer keeps how their subtitles look
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
const start = source.indexOf("  const subtitleLook = {");
const end = source.indexOf("\n  };\n", start) + 5;
assert.ok(start > 0 && end > start, "code found");

const data = new Map();
const saved = {};
const settings = { subtitleStyle: "stremio", subtitleFont: "default", subtitleCustomFont: "", accent: "red" };
let stremio = { subtitlesSize: 100, subtitlesTextColor: "#FFFFFFFF", subtitlesLanguage: "eng", bingeWatching: true };
let list = ["mum", "dad"], current = "mum", applied = 0, coreReady = true;
const ctx = {
  Object, Promise, setTimeout: (f) => setTimeout(f, 0), log(...a) { throw new Error(a.join(" ")); }, settings, persistSettings() {}, applySubtitleStyle() { applied++; },
  API: { saveSetting: async (k, v) => { saved[k] = v; } },
  store: { ready: Promise.resolve(), get: (k, f) => (data.has(k) ? data.get(k) : f), set: (k, v) => data.set(k, JSON.parse(JSON.stringify(v))) },
  viewers: { list: () => ({ list: list.map((id) => ({ id })) }), current: () => ({ id: current }) },
  core: () => (coreReady ? {
    getState: async () => ({ profile: { settings: stremio } }),
    dispatch: async (a) => { stremio = a.args.args; },
  } : {}),
};
const look = vm.runInNewContext(`${source.slice(start, end)}\nsubtitleLook`, ctx);
const pick = (id) => { current = id; return look.follow(); };

// Whoever is watching when this first runs has the look that's there
await look.follow();
assert.equal(data.get("subtitleLookOf"), "mum");

// Dad has none yet: he starts with what's there, then makes his own
await pick("dad");
assert.equal(stremio.subtitlesSize, 100);
stremio = { ...stremio, subtitlesSize: 150, subtitlesTextColor: "#FFFF00FF", subtitlesLanguage: "fre" };
settings.subtitleStyle = "yellow";

// Mum gets hers back; what isn't about the look stays as it was last set
await pick("mum");
assert.deepEqual([stremio.subtitlesSize, stremio.subtitlesTextColor, settings.subtitleStyle, saved.subtitleStyle], [100, "#FFFFFFFF", "stremio", "stremio"]);
assert.deepEqual([stremio.subtitlesLanguage, stremio.bingeWatching, settings.accent], ["fre", true, "red"]);
assert.ok(applied > 0, "drawn again");

// Two quick switches end on the last one, and nobody's look is lost
pick("dad"); await pick("mum"); await pick("dad");
assert.deepEqual([stremio.subtitlesSize, settings.subtitleStyle], [150, "yellow"]);
assert.equal(data.get("subtitleLook:mum").stremio.subtitlesSize, 100);

// Stremio not ready: nothing moves, and the next start puts it right
coreReady = false;
await pick("mum");
assert.equal(data.get("subtitleLookOf"), "dad");
coreReady = true;
await look.follow();
assert.deepEqual([stremio.subtitlesSize, data.get("subtitleLookOf")], [100, "mum"]);

// A removed viewer's look isn't kept
list = ["dad"]; data.delete("subtitleLook:mum");
await pick("dad");
assert.equal(data.has("subtitleLook:mum"), false);
assert.equal(stremio.subtitlesSize, 150);
console.log("PASS each viewer's subtitle style, font, size and colours follow them");
