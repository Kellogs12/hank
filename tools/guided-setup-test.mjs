// node tools/guided-setup-test.mjs: which first-run steps a device gets, that a profile already in
// use gets none, and that the setup never asks for a key itself
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
const a = source.indexOf("  const guidedSetup = {");
const b = source.indexOf("  // ---- Starter addons", a);
assert.ok(a > 0 && b > a, "guided setup found");
const slice = source.slice(a, b);
const load = (stored) => vm.runInNewContext(`${slice}guidedSetup`, { localStorage: { getItem: (k) => stored[k] ?? null } });
const g = load({});
const steps = (x) => g.steps({ viewers: 1, whoOn: true, signedIn: false, packMissing: true, addonTools: true, debrid: false, ...x }).join(",");

// at most 4, each only when it has something to do; the look is always last
assert.equal(steps({}), "debrid,look", "signed out: starter addons are already in");
assert.equal(steps({ viewers: 2, signedIn: true }), "who,addons,debrid,look");
assert.equal(steps({ viewers: 2, whoOn: false }), "debrid,look", "Who's watching switched off");
assert.equal(steps({ signedIn: true, packMissing: false }), "debrid,look", "some of the Home pack already there");
assert.equal(steps({ signedIn: true, addonTools: false }), "debrid,look");
assert.equal(steps({ debrid: true }), "look", "a debrid account already added");
console.log("PASS steps: who's watching, Home rows, debrid and the look, only when needed");

// a profile already in use is left alone, and so is a device that ran Hank before
assert.equal(g.setUp({ library: 0, signedIn: false, ownAddons: 5 }), false, "signed out: those are the starter addons");
assert.equal(g.setUp({ library: 0, signedIn: true, ownAddons: 0 }), false);
assert.equal(g.setUp({ library: 3, signedIn: false, ownAddons: 0 }), true);
assert.equal(g.setUp({ library: 0, signedIn: true, ownAddons: 1 }), true);
assert.equal(g.wasUsed, false);
assert.equal(load({ "dxbi.packOffered": "1" }).wasUsed, true);
assert.equal(load({ "dxbi.starterSetup": "1" }).wasUsed, true);
console.log("PASS skipped on profiles and devices already set up");

// Debrid: a link to Debrid accounts, never a field for the key (it can't pass for a login)
assert.ok(!/<input/.test(slice), "no input fields in the setup");
assert.match(slice, /data-act="debrid">\$\{esc\(t\("Open Debrid accounts"\)\)\}/);
console.log("PASS the setup never asks for a key");
