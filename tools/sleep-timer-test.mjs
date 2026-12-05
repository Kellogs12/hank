// node tools/sleep-timer-test.mjs: the player's sleep timer and "Are you still watching?"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
const start = source.indexOf("  const SLEEP_STEPS = ");
const end = source.indexOf("\n  };\n", source.indexOf("  const sleepTimer = {", start));
assert.ok(start > 0 && end > start, "sleepTimer found");

let now = 1_000_000;
const timeouts = [];
const location = { hash: "#/player/a" };
const video = { paused: false, ended: false };
const party = { party: null };
const history = { length: 3, backs: 0, back() { this.backs++; } };
const ctx = {
  Date: { now: () => now },
  location, history,
  settings: { sleepTimer: true, stillWatching: true },
  watchParty: party,
  currentRoute: () => location.hash.replace(/^#\/?/, "").split(/[/?]/)[0] || "board",
  document: { querySelector: (q) => (q.includes("video") ? video : null), addEventListener() {}, removeEventListener() {} },
  setInterval: () => 1, clearInterval() {},
  setTimeout: (fn) => timeouts.push(fn),
  ICONS: {}, esc: (s) => s, ensureExtrasStyle() {},
};
vm.runInNewContext(source.slice(start, end + 5) + "\nthis.sleepTimer = sleepTimer;", ctx);
const t = ctx.sleepTimer;
const asked = [];
t.ask = (title) => asked.push(title);

// each press: 15 → 30 → 45 → 60 → End → off
const seen = [];
for (let i = 0; i < 6; i++) { t.cycle(); seen.push(t.mode); }
assert.deepEqual(seen, [15, 30, 45, 60, "end", 0]);
console.log("PASS each press moves to the next step, then off");

// 15 minutes: nothing before, a pause after
t.cycle();
now += 14 * 60000; t.tick();
assert.equal(asked.length, 0);
now += 61000; t.tick();
assert.deepEqual(asked, ["Sleep timer"]);
assert.equal(t.mode, 0, "it ends once it has fired");
console.log("PASS a timer fires once its minutes are up");

// End of this one: fires when the next stream starts, not before
asked.length = 0;
for (let i = 0; i < 5; i++) t.cycle();
assert.equal(t.mode, "end");
t.tick();
assert.equal(asked.length, 0);
location.hash = "#/player/b"; t.tick();
assert.deepEqual(asked, ["Sleep timer"]);
console.log("PASS End fires as the next episode starts");

// leaving the player ends it
t.cycle();
location.hash = "#/detail/x"; t.tick();
assert.equal(t.mode, 0);
console.log("PASS leaving the player ends the timer");

// Still watching: only after 90 minutes with no input, once per stream, never in a watch party
asked.length = 0;
location.hash = "#/player/c";
t.lastInput = now - 89 * 60000; t.ensure();
assert.equal(asked.length, 0, "89 minutes: no question");
location.hash = "#/player/d";
t.lastInput = now - 91 * 60000; t.ensure(); t.ensure();
assert.deepEqual(asked, ["Are you still watching?"], "asked once for this stream");
party.party = { active: true };
location.hash = "#/player/e"; t.ensure();
assert.equal(asked.length, 1, "not in a watch party");
party.party = null;
console.log("PASS still watching asks after 90 idle minutes, once, and never in a party");

// Back to browsing: back once, then Home if that's still a player
location.hash = "#/player/f";
t.leave();
assert.equal(history.backs, 1);
timeouts.shift()();
assert.equal(location.hash, "#/");
console.log("PASS Back to browsing never lands in another player");
