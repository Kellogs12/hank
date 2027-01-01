// node tools/next-step-test.mjs: an empty or failed screen says why and offers a way on, once
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../dxbi.plugin.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const a = source.indexOf("  const nextStep = {"), b = source.indexOf("\n  };\n", a);
assert.ok(a > 0 && b > a, "nextStep found");

// Just enough of a page: one Stremio message that the theme hides once a .dx-next follows it
let blocks = [], message = null, state = { catalogs: [] };
const parent = { prepend: (el) => { el.parentElement = parent; blocks.push(el); }, querySelectorAll: () => [], checkVisibility: () => true };
const make = () => ({ dataset: {}, parentElement: null, checkVisibility: () => true, matches: (q) => q === ".dx-next", setAttribute() {}, addEventListener() {}, remove() { blocks = blocks.filter((x) => x !== this); if (message) message.nextElementSibling = null; } });
const msg = (text) => (message = { textContent: text, parentElement: parent, nextElementSibling: null, querySelector: () => null, checkVisibility() { return !this.nextElementSibling; }, after(el) { el.parentElement = parent; this.nextElementSibling = el; blocks.push(el); } });
let match = () => [];
const ctx = {
  URLSearchParams, location: { hash: "" }, settings: {}, esc: String, ensureExtrasStyle() {},
  t: (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]),
  currentRoute: () => ctx.location.hash.split(/[/?]/)[1] || "board",
  search: { query: () => new URLSearchParams(ctx.location.hash.split("?")[1] || "").get("search") || "" },
  core: () => ({ getState: async () => state }),
  document: { createElement: make, querySelectorAll: (q) => (q === ".dx-next" ? blocks : match(q)) },
};
const nextStep = vm.runInNewContext(`${source.slice(a, b + 5)}\nnextStep`, ctx);

const row = (content) => ({ content });
const full = row({ type: "Ready", content: [1] }), none = row({ type: "Err", content: "EmptyContent" }), dead = row({ type: "Err", content: "Env: Failed to fetch" });
assert.equal(nextStep.rowsSay({ catalogs: [none, full, dead] }), "full");
assert.equal(nextStep.rowsSay({ catalogs: [none, row(null)] }), "loading", "an addon still to answer isn't an empty screen");
assert.equal(nextStep.rowsSay({ catalogs: [dead, dead] }), "failed");
assert.equal(nextStep.rowsSay({ catalogs: [none, dead] }), "empty", "one that answered counts");
assert.equal(nextStep.rowsSay(null), "empty");

const show = async (hash, m) => { ctx.location.hash = hash; match = m; await nextStep.ensure(); return blocks.map((x) => x.innerHTML).join(); };

const search = (q) => (q.includes("search-content") ? [parent] : []);
state = { catalogs: [none] };
assert.match(await show("#/search?search=zzz", search), /Nothing found for "zzz".*data-next="search".*data-next="discover"/s);
state = { catalogs: [dead] };
assert.match(await show("#/search?search=zzz", search), /didn't answer.*data-next="again"/s);
state = { catalogs: [row({ type: "Loading" })] };
assert.equal(await show("#/search?search=zzz", search), "", "nothing is said while it loads");

const discover = (q) => (q.includes("discover-content") && message ? [message] : []);
msg("EmptyContent");
assert.match(await show("#/discover/x/movie/top?genre=a", discover), /nothing for that choice.*data-next="whole"/s);
const block = blocks[0];
await nextStep.ensure();
await nextStep.ensure();
assert.deepEqual(blocks, [block], "it stays put once Stremio's own message is hidden behind it");
blocks = [];
msg("Env: Failed to fetch: Failed to fetch");
assert.match(await show("#/discover/x/movie/top", discover), /isn't answering.*data-next="again"/s);
message = null;
assert.equal(await show("#/discover/x/movie/top", discover), "", "and goes when titles arrive");
console.log("PASS empty and failed screens offer a next step");
