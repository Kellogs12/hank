// node tools/remembered-tracks-test.mjs: a series' picked languages carry to its next episodes
// (Hank's own players), and the scrobble hooks report start / pause / stop
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const slice = (file, name) => {
  const source = readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
  const start = source.indexOf(`  const ${name} = {`);
  const end = source.indexOf("\n  };\n", start);
  assert.ok(start > 0 && end > start, `${name} found in ${file}`);
  return source.slice(start, end + 5) + `\nthis.${name} = ${name};`;
};

// --- tracksMemory (dxbi-tv.js)
const saved = new Map();
let now = 1000;
let viewer = "anna";
const tv = { localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) }, Date: { now: () => now }, JSON, Object,
  window: { __dxbi: { viewers: { key: (section) => `${section}:${viewer}` } } } };
vm.runInNewContext(slice("tv/app/src/main/assets/dxbi-tv.js", "tracksMemory"), tv);
const m = tv.tracksMemory;

m.keep("tt1", "jpn", "eng");
assert.equal(m.get("tt1").audio, "jpn");
assert.equal(m.get("tt1").sub, "eng");
m.keep("tt1", null, "");
assert.equal(m.get("tt1").audio, "jpn", "a pick of subtitles alone keeps the audio");
assert.equal(m.get("tt1").sub, "", "subtitles turned off is kept as off");
m.keep("tt1", null, null);
assert.equal(m.get("tt1").sub, "", "nothing picked changes nothing");
assert.equal(m.get(null), null);
assert.equal(m.get("tt2"), null);
for (let i = 0; i < 305; i++) { now++; m.keep(`s${i}`, "eng", null); }
assert.equal(Object.keys(m.all()).length, 300, "only the newest 300 series");
assert.equal(m.get("tt1"), null, "the oldest goes first");
assert.ok(m.get("s304"));
saved.set("dxbi.tracks:anna", "{broken");
assert.equal(m.get("s304"), null, "unreadable storage is just empty");
console.log("PASS picked languages are kept per series, and off stays off");

m.keep("tt5", "jpn", "eng");
viewer = "kid";
assert.equal(m.get("tt5"), null, "another viewer starts with nothing");
m.keep("tt5", "eng", "");
assert.equal(m.get("tt5").audio, "eng");
viewer = "anna";
assert.equal(m.get("tt5").audio, "jpn", "each viewer keeps their own");
console.log("PASS each viewer on the device has their own remembered languages");

// --- Hank's own players (dxbi-tv.js): progress reports and the close become start / pause / stop
{
  const source = readFileSync(join(root, "tv/app/src/main/assets/dxbi-tv.js"), "utf8").replace(/\r\n/g, "\n");
  const part = (from, to) => {
    const a = source.indexOf(from);
    const b = source.indexOf(to, a);
    assert.ok(a > 0 && b > a, `${from} found`);
    return source.slice(a, b + to.length);
  };
  const code = part("  let playingSince = 0;", "\n  };\n") + part("  async function closeHandoff(", "\n  }\n");
  const sent = [];
  const kept = [];
  const n = {
    window: {}, Date, Math, setTimeout, console,
    location: { hash: "#/player/x" }, history: { back() {} },
    tv: {}, handoff: null,
    silenceWebPlayer() {}, dispatch() {}, note() {}, toast() {}, markFinished: async () => {},
    t: (text) => text, // dx.bi TV's t() without the plugin: English
    nextLinkFor: async () => null, playerState: async () => null,
    tracksMemory: { keep: (...a) => kept.push(a) },
    scrobbleEmit: (action, media, progress) => sent.push(`${action} ${media.videoId} ${Math.round(progress)}`),
    percent: (t, d) => (d > 0 ? (t / d) * 100 : 0),
  };
  vm.runInNewContext(code + "\nthis.closeHandoff = closeHandoff;", n);
  n.handoff = { hash: "#/player/x", videoId: "tt9:1:2", seriesId: "tt9", media: { type: "series", metaId: "tt9", videoId: "tt9:1:2" }, paused: true, scrobbled: false };
  n.tv.onProgress(0, 1000, true); // still loading: nothing yet
  n.tv.onProgress(100, 1000, false);
  n.tv.onProgress(300, 1000, false);
  n.tv.onProgress(400, 1000, true);
  n.tv.onProgress(400, 1000, false);
  await n.closeHandoff(950, 1000, false, null, false, { audioLang: "jpn", subLang: "" });
  assert.deepEqual(sent, ["start tt9:1:2 10", "pause tt9:1:2 40", "start tt9:1:2 40", "stop tt9:1:2 95"], "no pause after the stop");
  assert.equal(JSON.stringify(kept), JSON.stringify([["tt9", "jpn", ""]]), "the picks are kept for the series");

  // closed before it ever played (a stream that failed): no scrobble, picks still kept
  sent.length = 0;
  n.location.hash = "#/player/y";
  n.handoff = { hash: "#/player/y", videoId: "tt9:1:3", seriesId: "tt9", media: { type: "series", metaId: "tt9", videoId: "tt9:1:3" }, paused: true, scrobbled: false };
  await n.closeHandoff(0, 0, false, "failed", false, {});
  assert.deepEqual(sent, [], "nothing to stop");
  console.log("PASS Hank's own players scrobble start, pause, start, stop, and keep the picks on close");
}

// --- scrobble (dxbi.plugin.js)
const events = [];
const video = { paused: true, ended: false, currentTime: 0, duration: 100, addEventListener() {}, removeEventListener() {} };
const ctx = { console, Math, Set, setTimeout, window: {}, location: { hash: "#/player/a" }, currentRoute: () => "player",
  document: { querySelector: () => video },
  core: () => ({ getState: async () => ({ selected: { metaRequest: { path: { type: "series", id: "tt9" } }, streamRequest: { path: { id: "tt9:1:2" } } } }) }) };
vm.runInNewContext(slice("dxbi.plugin.js", "scrobble"), ctx);
const s = ctx.scrobble;
s.on((e) => events.push(`${e.action} ${e.videoId} ${e.progress}`));
s.ensure();
await new Promise((r) => setTimeout(r, 10));
const fire = (type, at) => { video.currentTime = at; video.paused = type === "pause"; s.onEvent({ type }); };
fire("playing", 10);
fire("pause", 30);
fire("playing", 30);
ctx.location.hash = "#/player/b";
video.currentTime = 55;
s.onEvent({ type: "timeupdate" });
s.ensure();
assert.deepEqual(events, ["start tt9:1:2 10", "pause tt9:1:2 30", "start tt9:1:2 30", "stop tt9:1:2 55"]);
console.log("PASS the web player scrobbles start, pause, start, then stop as the next stream opens");
