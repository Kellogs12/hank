// node tools/phone-debrid-test.mjs: the phone's Debrid screens (dx.bi's phone.debrid) never get a key
// back, and caching labels reach the phone's stream list under the addresses it was given
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
const from = source.indexOf("      debrid: {\n        state() {");
const to = source.indexOf("\n      },\n", source.indexOf("async addStream(", from));
assert.ok(from > 0 && to > from, "phone.debrid found");

const KEY = "SECRETKEY12345678";
const saved = { realdebrid: { key: KEY, name: "me", until: 0 } };
const added = [];
const ctx = {
  Object,
  DEBRID_ACCOUNTS: { realdebrid: { name: "Real-Debrid", page: "https://real-debrid.com/apitoken", caution: () => "Not from two places" }, torbox: { name: "TorBox", page: "https://torbox.app/settings" } },
  debridAccounts: {
    busy: "", notes: {},
    all: () => saved, keys: () => Object.values(saved).map((x) => x.key), usable: () => true,
    status: (id, acc) => (acc ? `Added · ${acc.name}` : "Not added"),
    async add(id, key) { saved[id] = { key, name: "new" }; },
    remove(id) { delete saved[id]; },
    async refresh() {},
  },
  webTorrents: { norm: (h) => String(h || "").replace(/^[^#]*#/, "") },
  phoneStreams: { items: [{ st: { deepLinks: { player: "#/player/1" } } }, { st: { deepLinks: { player: "#/player/2" } } }] },
  debridCache: {
    rows: new Map([["/player/1", { site: "realdebrid", hash: "a".repeat(40) }]]),
    async refresh() {}, async poll() {},
    stateFor(link) { return this.rows.has(ctx.webTorrents.norm(link)) ? { state: "add", label: "Add to my debrid" } : null; },
    async add(r) { added.push(r); },
  },
};
const debrid = vm.runInNewContext(`({${source.slice(from, to)}\n      }\n})`, ctx).debrid;

const state = debrid.state();
assert.equal(JSON.stringify(state).includes(KEY), false);
assert.deepEqual(state.map((s) => [s.id, s.added, s.status]), [["realdebrid", true, "Added · me"], ["torbox", false, "Not added"]]);
assert.deepEqual(state.map((s) => s.note), ["Not from two places", ""], "Real-Debrid's caution shows with its row");
ctx.debridAccounts.notes.realdebrid = "Real-Debrid didn't accept that key.";
assert.equal(debrid.state()[0].note, "Real-Debrid didn't accept that key.", "a problem comes first");
ctx.debridAccounts.notes = {};
console.log("PASS the phone sees each service's status, never its key");

assert.deepEqual(JSON.parse(JSON.stringify(await debrid.cache())), { "#/player/1": { state: "add", label: "Add to my debrid" } });
await debrid.addStream("#/player/1");
await debrid.addStream("#/player/2");
assert.equal(added.length, 1);
console.log("PASS caching labels use the phone's own addresses; only an uncached debrid stream is added");

assert.equal(JSON.stringify(await debrid.add("torbox", "TBKEY1234567")).includes("TBKEY"), false);
assert.equal(debrid.remove("realdebrid").find((s) => s.id === "realdebrid").added, false);
console.log("PASS adding and removing a key answers with the new status");
