// node tools/fast-start-test.mjs: a stream the connection can't keep up with is spotted, said once and
// kept in mind on this device, and each device's quality limits decide what Hank picks by itself
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../dxbi.plugin.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const cut = (from, to) => {
  const a = source.indexOf(from), b = source.indexOf(to, a);
  assert.ok(a > 0 && b > a, `${from.trim()} found`);
  return source.slice(a, b);
};

let now = 1e12;
let timers = [];
const saved = new Map();
const listeners = {};
const said = [];
let stream = null;
const ctx = {
  JSON, Object, Array, Math, Map, Set, Number, String, Promise, RegExp, Infinity, parseInt,
  Date: { now: () => now },
  setTimeout: (f, ms) => timers.push({ f, at: now + ms }) && timers.at(-1),
  clearTimeout: (t) => { timers = timers.filter((x) => x !== t); },
  localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  location: { hash: "#/player/a" },
  navigator: { onLine: true },
  window: {},
  document: { addEventListener: (name, f) => { listeners[name] = f; } },
  IN_TV: false,
  settings: { fastStart: true, quickPlay: true, quickPlayQuality: "best", mobileDataQuality: "same" },
  currentRoute: () => (ctx.location.hash.startsWith("#/player") ? "player" : "detail"),
  core: () => ({ getState: async () => ({ selected: { stream } }) }),
  quickPlay: { say: (text) => said.push(text) },
};
vm.runInNewContext(`${cut("  const UI_LANGS =", "  // Stremio Web can drop window.core")}
${cut("  const FLAG_LANG = {", "  const streamTools = {")}
${cut("  const fastStart = {", "  // ----")}
Object.assign(this, { fastStart, streamChoice, describeStream })`.split("\n  // Watch party")[0], ctx);
const { fastStart, streamChoice, describeStream } = ctx;

const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
const pass = async (ms) => { now += ms; const due = timers.filter((x) => x.at <= now); timers = timers.filter((x) => x.at > now); due.forEach((x) => x.f()); await settle(); };
const video = { currentTime: 60, seeking: false, paused: false, closest: () => ({}) };
const fire = (name) => listeners[name]({ target: video });
const stop = async (ms = 1500) => { fire("waiting"); await pass(ms); fire("playing"); await settle(); };
const open = (hash, st) => { ctx.location.hash = hash; stream = st; said.length = 0; };
const film = (res, more = {}) => ({ name: `[RD+] Torrentio\n${res}`, description: `Film.${res}.WEB-DL 💾 18 GB`, url: "https://rd.example/film.mkv", ...more });

open("#/player/a", film("2160p"));
await stop(); await pass(20000); await stop(); await pass(20000);
assert.equal(said.length, 0, "two stops are nothing yet");
await stop();
assert.match(said[0], /too big for your connection.*1080p or lower/);
await stop(); await stop();
assert.equal(said.length, 1, "said once");
assert.equal(fastStart.cap(), 1080);
console.log("PASS the third stop in five minutes is noticed, said once and noted");

saved.clear(); open("#/player/b", film("2160p"));
await stop(); await pass(200000); await stop(); await pass(200000); await stop();
assert.equal(said.length, 0, "far apart doesn't count");
fire("seeking"); await stop(); fire("seeking"); await stop(); fire("seeking"); await stop();
assert.equal(said.length, 0, "seeks don't count");
await pass(5000); fire("waiting"); await pass(12001);
assert.equal(said.length, 1, "one long stop does");
fire("playing");
open("#/player/c", film("2160p")); fire("waiting"); ctx.location.hash = "#/detail/movie/tt1"; await pass(13000);
assert.equal(said.length, 0, "nothing once the player has closed");
ctx.location.hash = "#/player/two"; open("#/player/two", film("2160p"));
await stop(8000); await pass(5000); assert.equal(said.length, 0);
fire("waiting"); await pass(4001);
assert.equal(said.length, 1, "or two that add up to it (a TV's player waits longer, less often)");
fire("playing");
console.log("PASS seeks and stops far apart are left out, one long stop counts");

for (const [st, text, cap] of [
  [film("1080p"), /720p or lower/, 720],
  [film("720p"), /loading too slowly/, Infinity],
  [{ name: "Torrentio\n4k", description: "Film.2160p 👤 2", infoHash: "aa" }, /loading too slowly/, Infinity],
  [film("2160p", { url: "http://127.0.0.1:11470/x.mkv" }), null, Infinity],
]) {
  saved.clear(); await pass(5000); open(`#/player/${Math.random()}`, st);
  await stop(); await stop(); await stop();
  if (text) assert.match(said[0], text); else assert.equal(said.length, 0);
  assert.equal(fastStart.cap(), cap);
}
console.log("PASS a step down from what was too slow; torrents and files here say nothing about the connection");

saved.clear(); fastStart.save(1080);
ctx.window.__dxbiTv = { phone: true, onMobileData: () => true };
assert.equal(fastStart.cap(), Infinity, "Wi-Fi's note isn't mobile data's");
ctx.settings.mobileDataQuality = "720";
assert.equal(fastStart.limits().hard, 720);
assert.equal(fastStart.tooBig({ quality: "1080p" }), true);
ctx.window.__dxbiTv = { phone: true, onMobileData: () => false };
assert.equal(fastStart.limits().hard, Infinity, "only on mobile data");
assert.equal(fastStart.cap(), 1080);
fastStart.chose(720); assert.equal(fastStart.cap(), 1080);
fastStart.chose(2160); assert.equal(fastStart.cap(), Infinity, "choosing 4K yourself lifts it");
fastStart.save(1080); now += 8 * 864e5; assert.equal(fastStart.cap(), Infinity, "a week at most");
fastStart.save(1080); ctx.settings.fastStart = false; assert.equal(fastStart.cap(), Infinity, "off is off");
console.log("PASS kept apart for mobile data, for a week, until a bigger one is chosen or it's switched off");

const item = (name, desc, infoHash, torrent = false) => ({ d: describeStream(name, `${name}\n${desc}`), hint: { infoHash }, torrent, label: desc });
const k4 = item("[RD+] Torrentio\n4k", "Film.2160p.WEB-DL 💾 18 GB", "a");
const hd = item("[RD+] Torrentio\n1080p", "Film.1080p.WEB-DL 💾 4 GB", "b");
const sd = item("[RD+] Torrentio\n720p", "Film.720p.WEB-DL 💾 1 GB", "c");
const p2p = item("Torrentio\n1080p", "Film.1080p.WEB-DL 👤 90 💾 4 GB", "d", true);
const pick = (items, memory, options) => streamChoice.choose(items, memory, options)?.item.label ?? null;
assert.equal(pick([k4, hd, sd], { infoHash: "a" }, { slow: 1080 }), hd.label, "not last time's 4K");
assert.equal(pick([k4, p2p], null, { slow: 1080 }), k4.label, "a torrent isn't ready to play: no gain");
assert.equal(pick([k4], null, { slow: 1080 }), k4.label, "still plays when it's all there is");
assert.equal(pick([k4, hd, sd], { infoHash: "a" }, { hard: 720 }), sd.label, "mobile data's limit beats last time's choice");
assert.equal(pick([k4, hd], null, { hard: 720 }), null, "and shows the list rather than go over it");
assert.deepEqual([...streamChoice.spares([k4, hd, sd], sd, { hard: 1080 })].map((x) => x.label), [hd.label]);
console.log("PASS picks: ready-to-play and smaller first when it was slow, never over the mobile data limit");
