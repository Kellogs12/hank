// node tools/kids-pin-test.mjs: kids profiles keep their PIN on every screen (web, TV, phone)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
// Hank's t() (English here: no saved Stremio profile), which the sliced code calls
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const section = (name) => {
  const start = source.indexOf(`  const ${name} = {`);
  const end = source.indexOf("\n  };\n", start);
  assert.ok(start > 0 && end > start, `${name} found`);
  return source.slice(start, end + 5);
};

const data = new Map();
const store = { get: (k, f) => (data.has(k) ? data.get(k) : f), set: (k, v) => data.set(k, v) };
const prompts = [];
let answer = null; // what the "person" types into a PIN prompt
const location = { hash: "#/" };
const ctx = {
  store, location, crypto: globalThis.crypto, TextEncoder,
  window: { StremioEnhancedAPI: { showAlert: async () => {} } },
  document: { querySelector: () => null, querySelectorAll: () => [], body: { dataset: {} } }, scheduleSync() {},
  localStorage: { getItem: () => null, setItem() {} },
  VIEWER_COLOURS: ["#e50914"], stats: { flush() {}, load() {} }, playback: {}, hero: { reset() {} },
  viewerLibrary: { switched() {}, forget() {} },
  subtitleLook: { follow() {} },
  navigate: (path) => { location.hash = "#" + path; },
  currentRoute: () => location.hash.replace(/^#\/?/, "").split(/[/?]/)[0] || "board",
};
const { viewers, parentPin, restrict } = vm.runInNewContext(
  `${i18n}\n${section("viewers")}\n${section("parentPin")}\n${section("restrict")}\n({ viewers, parentPin, restrict })`, ctx);

parentPin.ask = async (title, note) => { prompts.push(note); return answer; }; // (the pad itself needs a page)

store.set("viewers", { list: [{ id: "mum" }, { id: "kid", name: "Kid", kids: 7 }], current: "kid" });
store.set("parentPin", await parentPin.hash("1234"));

// Leaving the kids profile: the phone passes the PIN it asked for; the web asks itself
assert.equal(await viewers.select("mum", "0000"), false, "a wrong PIN keeps the kids profile");
assert.equal(await viewers.select("mum"), false, "no PIN given and none typed keeps it too");
assert.equal(prompts.length, 1, "the web asked for it");
assert.equal(await viewers.remove("kid", "9999"), false, "removing the kids profile you're on needs the PIN");
assert.equal(viewers.current().id, "kid");
assert.equal(await viewers.remove("mum", "9999"), false, "…and so does removing anyone else from it");
assert.equal(viewers.list().list.length, 2);
assert.equal(await viewers.select("mum", "1234"), true, "the right PIN switches");
assert.equal(viewers.current().id, "mum");
assert.equal(await viewers.select("kid"), true, "a grown-up switches to the kids profile freely");
console.log("PASS leaving a kids profile needs the parental PIN, however it's asked");

// The PIN opens Settings and Addons only
answer = "1234";
location.hash = "#/settings";
await restrict.guard();
assert.equal(restrict.unlocked, true);
assert.equal(location.hash, "#/settings", "the parent is let into Settings");
location.hash = "#/addons";
await restrict.guard();
assert.equal(restrict.unlocked, true, "Settings to Addons doesn't ask again");
location.hash = "#/board";
await restrict.guard();
assert.equal(restrict.unlocked, false, "leaving them locks them again");
answer = null;
location.hash = "#/settings";
await restrict.guard();
assert.equal(location.hash, "#/", "the next visit asks again");
console.log("PASS the PIN opens Settings and Addons, and nothing else");

// Guessing: after 5 wrong PINs even the right one waits, and the wait survives a reload (it's in the store)
data.delete("parentPinFails");
for (let i = 0; i < 5; i++) assert.equal(await parentPin.check("", "000" + i), false);
assert.equal(await parentPin.check("", "1234"), false, "locked: the right PIN waits too");
assert.ok(parentPin.lockedFor() > 25000 && parentPin.lockedFor() <= 30000, "the first wait is 30 s");
const fails = data.get("parentPinFails");
data.set("parentPinFails", { ...fails, at: Date.now() - 31000 });
assert.equal(await parentPin.check("", "1234"), true, "after the wait the right PIN works");
assert.equal(data.get("parentPinFails"), null, "and the count starts again");
data.set("parentPinFails", { n: 8, at: Date.now() });
assert.ok(parentPin.lockedFor() > 230000, "each miss after that doubles the wait");
data.set("parentPinFails", { n: 40, at: Date.now() });
assert.ok(parentPin.lockedFor() <= 3600000, "never more than an hour");
data.delete("parentPinFails");
console.log("PASS the parental PIN can't be guessed quickly");

// Two viewers with one name would be merged by sync: one device never has two
store.set("viewers", { list: [{ id: "mum", name: "Mum" }, { id: "dad", name: "Dad" }], current: "mum" });
assert.equal(viewers.add(" dad "), null, "a second Dad isn't added");
assert.equal(viewers.rename("mum", "DAD"), false, "or made by a rename");
assert.equal(viewers.list().list.find((v) => v.id === "mum").name, "Mum");
assert.equal(viewers.rename("dad", "Dad "), true, "a viewer keeps their own name");
assert.ok(viewers.add("Gran"), "a new name is fine");
console.log("PASS no two viewers share a name");

// The PIN is kept as a slow hash; one saved the old way still works, and is saved the new way once given
{
  const slow = await parentPin.hash("1234");
  assert.match(slow, /^p2:[0-9a-f]{64}$/);
  assert.notEqual(slow, await parentPin.legacyHash("1234"));
  data.set("parentPinFails", null);
  data.set("parentPin", await parentPin.legacyHash("2468"));
  assert.equal(await parentPin.check("x", "1111"), false, "a wrong PIN is still wrong");
  assert.equal(await parentPin.check("x", "2468"), true, "a PIN from before 3.0 still works");
  assert.equal(data.get("parentPin"), await parentPin.hash("2468"), "…and is kept the new way from now on");
  assert.equal(await parentPin.check("x", "2468"), true);
  data.set("parentPinFails", null);
  console.log("PASS the PIN is kept as a slow hash, and an older one still works");
}

// Storage full (a browser, with no disk copy): the per-title caches make room, so the PIN is still there after a reload
{
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
  const body = /\n    saveLocal\(\) \{\n([\s\S]*?)\n    \},\n/.exec(src)[1];
  const kept = new Map([["dxbi.meta.tt1", "x".repeat(10)]]);
  let room = false;
  const localStorage = { setItem(k, v) { if (!room) throw new Error("QuotaExceededError"); kept.set(k, v); } };
  const pruneCache = () => { kept.delete("dxbi.meta.tt1"); room = true; };
  const logged = [];
  const saveLocal = new Function("localStorage", "pruneCache", "log", "DATA_LOCAL", body);
  saveLocal.call({ data: { parentPin: { t: 1, v: "hash" } } }, localStorage, pruneCache, (...a) => logged.push(a), "dxbi.data");
  assert.equal(JSON.parse(kept.get("dxbi.data")).parentPin.v, "hash", "saved after making room");
  room = false;
  const stuck = { setItem() { throw new Error("QuotaExceededError"); } };
  saveLocal.call({ data: {} }, stuck, () => {}, (...a) => logged.push(a), "dxbi.data");
  assert.equal(logged.length, 1, "a save that still fails is noted, not lost silently");
  console.log("PASS a full storage makes room for the viewers and the PIN");
}

// Kids profiles beyond the title page: a watch party, Downloads and the profile menu's grown-up tools
{
  // A method of one of the plugin's objects, by its first line, run with stand-ins for what it calls
  const method = (head, indent, scope) => {
    const start = source.indexOf(`\n${indent}${head}`);
    const end = source.indexOf(`\n${indent}},\n`, start);
    assert.ok(start > 0 && end > start, `${head} found`);
    return vm.runInNewContext(`({${source.slice(start, end)}\n${indent}}})`, { t: (s) => s, setTimeout() {}, ...scope });
  };
  store.set("viewers", { list: [{ id: "mum" }, { id: "kid", name: "Kid", kids: 7 }], current: "kid" });
  store.set("kidsAllow", ["movie:tt1"]); // let through by a parent
  store.set(viewers.key("hidden"), [{ key: "movie:tt2", type: "movie", id: "tt2" }]); // kept out
  data.set("parentPinFails", null);

  // A party: the host's pick is followed only into a title this profile may watch
  const toasts = [];
  let found = 0;
  const ui = { showJoining() {}, hideJoining() {}, toast: (text) => toasts.push(text) };
  const { follow } = method("async follow(media) {", "      ", { restrict, ui, log() {}, navigate() {}, local: { videoId: () => null }, findStream: async () => { found++; return null; } });
  const party = { active: true, following: null };
  await follow.call(party, { type: "movie", metaId: "tt2", videoId: "tt2" });
  assert.equal(found, 0, "a kept-out title isn't looked for, let alone opened");
  assert.deepEqual(toasts, ["The party is watching something this profile can't"]);
  await follow.call(party, { type: "movie", metaId: "tt1", videoId: "tt1" });
  assert.equal(found, 1, "an allowed one is followed");

  // …and under the block, the party's play doesn't start the video
  let paused = 0, played = 0;
  const video = { paused: false, pause() { paused++; }, play() { played++; return Promise.resolve(); } };
  const { steer } = method("steer(now) {", "      ", { local: { video }, document: { querySelector: (s) => (s === ".dxe-kids-block" ? {} : null) } });
  steer.call({ inMedia: () => true, resetRate() {}, state: { playing: true } }, Date.now());
  assert.equal(paused, 1, "the video is paused");
  assert.equal(played, 0, "and not played");
  console.log("PASS a party can't play a title a kids profile is kept from");

  // Downloads: a kids profile sees and plays only what it may watch
  const list = [{ id: "a", type: "movie", metaId: "tt1", play: { url: "x" } }, { id: "b", type: "movie", metaId: "tt2", play: { url: "y" } }];
  let played2 = [];
  const downloadsSrc = { restrict, t: (s) => s };
  const { visible } = method("visible() {", "    ", downloadsSrc);
  const dl = { list, refreshPage() {} };
  assert.deepEqual(visible.call(dl).map((x) => x.id), ["a"], "the kept-out download isn't listed");
  const { play } = method("async play(x) {\n      if (!x || !x.play) return;", "    ", { ...downloadsSrc, navigate: (h) => played2.push(h) });
  const self = { encode: async () => "s", close() {}, watchPlaying() {} };
  await play.call(self, list[1]);
  assert.deepEqual(played2, [], "nor played");
  await play.call(self, list[0]);
  assert.equal(played2.length, 1, "an allowed one plays");
  store.set("viewers", { list: [{ id: "mum" }, { id: "kid", name: "Kid", kids: 7 }], current: "mum" });
  assert.equal(visible.call(dl).length, 2, "a grown-up sees them all");
  console.log("PASS Downloads keep to a kids profile's rules");

  // The profile menu: on a kids profile the grown-up tools ask for the PIN
  store.set("viewers", { list: [{ id: "mum" }, { id: "kid", name: "Kid", kids: 7 }], current: "kid" });
  const line = source.slice(source.indexOf("      const grown = "), source.indexOf("\n", source.indexOf("      const grown = ")));
  const grown = vm.runInNewContext(`${line}; grown`, { restrict, parentPin, t: (s) => s });
  let opened = 0;
  prompts.length = 0;
  answer = null;
  await grown(() => opened++)();
  assert.equal(opened, 0, "no PIN, no Debrid accounts or Guided setup");
  assert.equal(prompts.length, 1, "the PIN was asked for");
  answer = "2468"; // (the PIN the slow-hash test above left)
  await grown(() => opened++)();
  assert.equal(opened, 1, "the right PIN opens it");
  store.set("viewers", { list: [{ id: "mum" }, { id: "kid", name: "Kid", kids: 7 }], current: "mum" });
  prompts.length = 0;
  await grown(() => opened++)();
  assert.equal(opened, 2, "a grown-up opens it straight away");
  assert.equal(prompts.length, 0);
  for (const name of ["Tracking", "Debrid accounts", "Customise Home", "Guided setup"]) {
    assert.match(source, new RegExp(`make\\("${name}", [\\w.]+, grown\\(`), `${name} is behind the PIN`);
  }
  console.log("PASS a kids profile needs the PIN for the grown-up tools");

  // The TV's and iPhone's own player opens over the page, so the hand-off checks too
  const tv = readFileSync(join(root, "tv/app/src/main/assets/dxbi-tv.js"), "utf8");
  const kidsCheck = tv.indexOf("restrict.decide(kidsPath.type, kidsPath.id)");
  assert.ok(kidsCheck > 0 && kidsCheck < tv.indexOf("native.play(JSON.stringify({\n      hash,"), "the app's player checks kids rules before it starts");
  console.log("PASS the TV and phone players check kids rules before playing");
}

// The block keeps the page under it out of reach (Tab, the remote, the row keys): #app is inert while it shows
{
  const app = { inert: false, contains: (n) => n === "card" };
  let block = null, focused = 0, listener = null;
  ctx.document.querySelector = (s) => (s === "#app" ? app : s === ".dxe-kids-block" ? block : null);
  ctx.document.addEventListener = (type, fn) => { if (type === "focusin") listener = fn; };
  block = { remove() { block = null; }, querySelector: () => ({ focus() { focused++; } }) };
  restrict.trap();
  assert.equal(app.inert, true, "the page goes inert");
  listener({ target: "card" });
  assert.equal(focused, 1, "focus that lands behind the block comes back to it");
  restrict.unblock(block);
  assert.equal(app.inert, false, "and comes back when the block goes");
  ctx.document.querySelector = () => null;
  console.log("PASS the kids block traps focus");
}
