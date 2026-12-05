// node tools/cache-prune-test.mjs: the per-title caches in localStorage stay bounded
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
const start = source.indexOf("  const CACHE_PREFIXES = [");
const end = source.indexOf("\n  }\n", source.indexOf("  function pruneCache(limit) {", start)) + 4;
assert.ok(start > 0 && end > start, "pruneCache found");

const items = new Map();
const localStorage = {
  getItem: (k) => (items.has(k) ? items.get(k) : null),
  removeItem: (k) => items.delete(k),
};
// Object.keys(localStorage) lists what's stored, as in a browser
const proxy = new Proxy(localStorage, { ownKeys: () => [...items.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
const pruneCache = vm.runInNewContext(`const META_PREFIX = "dxbi.meta."; const META_TTL = 1000;\n${source.slice(start, end)}\npruneCache`, { localStorage: proxy, Date, JSON });

const now = Date.now();
for (let i = 0; i < 10; i++) {
  items.set("dxbi.age:" + i, JSON.stringify({ a: 12, t: now - i }));
  items.set("dxbi.eps." + i, JSON.stringify({ e: {}, t: now - i }));
}
items.set("dxbi.meta.old", JSON.stringify({ m: {}, t: now - 5000 }));
items.set("dxbi.data", JSON.stringify({ viewers: {} }));
items.set("dxbi.settings", "{}");
pruneCache(4);
const left = (p) => [...items.keys()].filter((k) => k.startsWith(p)).sort();
assert.deepEqual(left("dxbi.age:"), ["dxbi.age:0", "dxbi.age:1", "dxbi.age:2", "dxbi.age:3"], "the newest of each cache are kept");
assert.equal(left("dxbi.eps.").length, 4, "each cache is bounded on its own");
assert.ok(!items.has("dxbi.meta.old"), "expired metadata goes");
assert.ok(items.has("dxbi.data") && items.has("dxbi.settings"), "saved data and settings are never touched");
pruneCache(0);
assert.equal(left("dxbi.age:").length, 2, "storage full: half of each goes");
console.log("PASS every per-title cache stays bounded, and nothing else is pruned");
