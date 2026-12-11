// node tools/library-folders-test.mjs: each viewer's library folders, kept and synced as folders:<viewer>,
// filtering the library, picked by pressing posters, and marked watched or unwatched at once
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
// Hank's t(), which the sliced code calls (English: no interface language here)
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const from = source.indexOf("  const FOLDERS_MAX = ");
const to = source.indexOf("\n  };\n", source.indexOf("  const libraryFolders = {", from));
assert.ok(from > 0 && to > from, "library folders found");

const data = new Map();
let viewer = "va";
let dispatched = [];
let catalog = [{ _id: "tt1" }, { _id: "tt2" }];
const card = (id) => {
  const classes = new Set();
  return { id, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) }, closest() { return this; } };
};
const cards = [card("tt1"), card("tt2"), card("tt3")];
const bar = { innerHTML: "", firstChild: null, querySelector: () => ({ focus() {}, select() {}, value: "" }), addEventListener() {}, className: "" };
const lib = {
  classList: { toggle() {} },
  querySelector: (sel) => (sel.includes("selectable-inputs") ? { after() {} } : sel === ".dxl-folders" ? bar : null),
  querySelectorAll: () => cards,
};
let clickListener = null;
const ctx = {
  JSON, Object, Array, String, Number, Math, Date, Set, Map, Promise, setTimeout, clearTimeout,
  store: { get: (k, f) => (data.has(k) ? data.get(k) : f), set: (k, v) => data.set(k, v) },
  viewers: { key: (s) => `${s}:${viewer}` },
  core: () => ({ getState: async () => ({ catalog }), dispatch: async (a) => { dispatched.push(a.args); } }),
  scheduleSync() {}, ensureExtrasStyle() {},
  esc: (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
  cardInfo: (c) => ({ id: c.id }),
  currentRoute: () => "library",
  libraryWatched: { at: 1 },
  document: { querySelector: () => lib, addEventListener: (t, fn) => { clickListener = fn; }, createElement: () => bar },
};
vm.runInNewContext(`${i18n}\n${source.slice(from, to + 5)}\nthis.f = libraryFolders; this.cleanFolders = cleanFolders;`, ctx);
const { f, cleanFolders } = ctx;
const names = () => [...f.list()].map((x) => `${x.name}:${x.items.join(",")}`);
const off = () => cards.filter((c) => c.classList.contains("dxl-folder-off")).map((c) => c.id);

// Making one: it opens for picking titles; pressing posters puts them in and takes them out
f.ensure();
f.create("Christmas");
assert.equal(f.editing, true);
const press = (c) => { let stopped = false; clickListener({ target: { closest: () => c }, preventDefault() { stopped = true; }, stopPropagation() {} }); return stopped; };
assert.equal(press(cards[0]), true, "the poster doesn't open while picking");
press(cards[2]);
press(cards[2]);
assert.deepEqual(names(), ["Christmas:tt1"]);
assert.ok(data.has("folders:va"), "kept as folders:<viewer>, which syncs");
console.log("PASS a new folder is filled by pressing posters, kept as folders:<viewer>");

// Shown: only its titles; picking: all of them, its own ticked; All: everything
f.editing = false;
f.ensure();
assert.deepEqual(off(), ["tt2", "tt3"]);
f.editing = true;
f.ensure();
assert.deepEqual(off(), []);
assert.ok(cards[0].classList.contains("dxl-in-folder") && !cards[1].classList.contains("dxl-in-folder"));
f.onBar({ target: { closest: () => ({ dataset: { f: "all" } }) } });
f.ensure();
assert.deepEqual(off(), []);
assert.equal(press(cards[1]), false, "outside picking, a poster opens as usual");
console.log("PASS the library shows a folder's titles, every title while picking, everything under All");

// Each viewer has their own
viewer = "vb";
assert.deepEqual(names(), []);
viewer = "va";
assert.deepEqual(names(), ["Christmas:tt1"]);
console.log("PASS folders are each viewer's own");

// Mark all watched: a second press confirms, and only titles still in the library are sent
const id = f.list()[0].id;
f.onBar({ target: { closest: () => ({ dataset: { f: "pick", id } }) } });
f.toggle("tt9"); // (removed from the library since)
f.onBar({ target: { closest: () => ({ dataset: { f: "watched" } }) } });
await new Promise((r) => setTimeout(r, 10));
assert.deepEqual(dispatched, [], "one press does nothing yet");
f.onBar({ target: { closest: () => ({ dataset: { f: "watched" } }) } });
await new Promise((r) => setTimeout(r, 10));
assert.deepEqual(JSON.parse(JSON.stringify(dispatched)), [{ action: "LibraryItemMarkAsWatched", args: { id: "tt1", is_watched: true } }]);
assert.equal(f.note, "1 title marked watched");
assert.equal(ctx.libraryWatched.at, 0, "the watched filter asks Stremio again");
dispatched = [];
f.onBar({ target: { closest: () => ({ dataset: { f: "unwatched" } }) } });
f.onBar({ target: { closest: () => ({ dataset: { f: "unwatched" } }) } });
await new Promise((r) => setTimeout(r, 10));
assert.equal(dispatched[0].args.is_watched, false);
console.log("PASS Mark all watched or unwatched takes a second press, and sends only titles in the library");

// Rename, then delete (a second press)
f.asking = "rename";
f.saveName({ value: "  Holidays  " });
assert.deepEqual(names(), ["Holidays:tt1,tt9"]);
f.onBar({ target: { closest: () => ({ dataset: { f: "delete" } }) } });
assert.equal(f.list().length, 1);
f.onBar({ target: { closest: () => ({ dataset: { f: "delete" } }) } });
assert.deepEqual(names(), []);
assert.equal(f.pick, "");
console.log("PASS folders are renamed and deleted (with a second press)");

// What another device synced is read with care: malformed folders left out, names and sizes capped
const clean = cleanFolders({ list: [null, { id: 1, name: "x", items: [] }, { id: "a", name: `  ${"n".repeat(60)} `, items: ["tt1", "tt1", 5, "x".repeat(300)] }, { id: "b", name: "   ", items: [] }] });
assert.deepEqual(JSON.parse(JSON.stringify(clean)), [{ id: "a", name: "n".repeat(40), items: ["tt1"] }, { id: "b", name: "Folder", items: [] }]);
assert.equal(cleanFolders({ list: Array.from({ length: 80 }, (_, i) => ({ id: `f${i}`, name: "x", items: [] })) }).length, 50);
console.log("PASS folders from another device are checked and capped");

// The bar's text is escaped: a folder name can't add markup
data.set("folders:va", { list: [{ id: "x", name: '<img src=x onerror="alert(1)">', items: [] }] });
f.sig = "";
f.ensure();
assert.ok(!bar.innerHTML.includes("<img"), "names are escaped");
console.log("PASS folder names are shown as text");

// Synced by the plugin and accepted by the sync service
const SYNCED = new RegExp(source.match(/const SYNCED = \/(.*)\/;/)[1]);
const worker = readFileSync(join(root, "tools/profile-sync/worker.js"), "utf8");
const KEY = new RegExp(worker.match(/const KEY = \/(.*)\/;/)[1]);
assert.ok(SYNCED.test("folders:va") && KEY.test("folders:va"));
console.log("PASS folders:<viewer> syncs, and the sync service takes it");
