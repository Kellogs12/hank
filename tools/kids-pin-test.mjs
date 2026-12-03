// node tools/kids-pin-test.mjs: kids profiles keep their PIN on every screen (web, TV, phone)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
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
  window: { StremioEnhancedAPI: { showPrompt: async (...a) => { prompts.push(a[2]); return answer; }, showAlert: async () => {} } },
  document: { querySelector: () => null, querySelectorAll: () => [], body: { dataset: {} } }, scheduleSync() {},
  localStorage: { getItem: () => null, setItem() {} },
  VIEWER_COLOURS: ["#e50914"], stats: { flush() {}, load() {} }, playback: {}, hero: { reset() {} },
  viewerLibrary: { switched() {}, forget() {} },
  navigate: (path) => { location.hash = "#" + path; },
  currentRoute: () => location.hash.replace(/^#\/?/, "").split(/[/?]/)[0] || "board",
};
const { viewers, parentPin, restrict } = vm.runInNewContext(
  `${section("viewers")}\n${section("parentPin")}\n${section("restrict")}\n({ viewers, parentPin, restrict })`, ctx);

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
