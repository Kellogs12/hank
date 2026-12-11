// node tools/remind-me-test.mjs: a reminded show's new episode is said once, as a notification on
// desktop and web, in the app on a TV, and on the page when notifications are off
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
const from = source.indexOf("  const reminders = {");
const to = source.indexOf("\n  };\n", from);
// Hank's t() (English here: no saved Stremio profile), which the sliced code calls
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
assert.ok(from > 0 && to > from, "reminders found");

const saved = new Map();
let now = Date.parse("2026-12-10T12:00:00Z");
let shown = [];
let toasts = [];
let asked = 0;
let went = [];
let appended = [];
const H = 3600 * 1000;
const index = new Map();
class Notification {
  static permission = "granted";
  static requestPermission() { asked++; return Promise.resolve("granted"); }
  constructor(title, opts) { this.title = title; this.opts = opts; shown.push(this); }
  close() {}
}
const ctx = {
  JSON, Object, String, Number, Math, Set, Map, Promise, encodeURIComponent,
  Date: { now: () => now },
  setInterval: () => 1, setTimeout: () => 1,
  IN_TV: false,
  Notification,
  localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  viewers: { current: () => ({ id: "va" }) },
  episodes: { index, refresh(force) { assert.equal(force, true, "episodes fetched whatever the settings"); } },
  navigate: (p) => went.push(p),
  esc: (s) => String(s).replace(/</g, "&lt;"),
  ensureExtrasStyle() {},
  window: { focus() {}, __dxbiTv: { toast: (t) => toasts.push(t) } },
  document: {
    querySelectorAll: () => [],
    createElement: () => { const el = { setAttribute() {}, remove() {}, querySelector: () => ({ addEventListener: (t, fn) => { el.click = fn; } }) }; return el; },
    body: { append: (el) => appended.push(el) },
  },
};
vm.runInNewContext(`${i18n}\n${source.slice(from, to + 5)}\nthis.reminders = reminders;`, ctx);
const { reminders: r } = ctx;

// Turned on from now: an episode out before the press isn't said
index.set("tt1", { name: "Severance", all: [{ s: 2, e: 1, t: now - 2 * H }, { s: 2, e: 2, t: now + 24 * H }] });
r.toggle("tt1", "Severance");
assert.equal(r.has("tt1"), true);
r.check();
assert.equal(shown.length, 0);
console.log("PASS a reminder starts from the press: earlier episodes aren't said");

// The next one comes out: said once, and a press opens the show
now += 25 * H;
r.check();
r.check();
assert.equal(shown.length, 1, "said once");
assert.equal(shown[0].title, "Severance: new episode");
assert.equal(shown[0].opts.body, "S2 · E2 is out now");
shown[0].onclick();
assert.deepEqual(went, ["/detail/series/tt1"]);
assert.ok(JSON.parse(saved.get("dxbi.reminders:va")).tt1.since === now - H, "kept: not said again after a restart");
console.log("PASS a new episode is a notification, once, and opens the show");

// Two out at once: the newest is said, with a count; more than a day late: not said
index.set("tt2", { name: "Pluribus", all: [{ s: 1, e: 3, t: now + H }, { s: 1, e: 4, t: now + 2 * H }] });
r.toggle("tt2", "Pluribus");
index.set("tt3", { name: "Old", all: [{ s: 1, e: 1, t: now + 3 * H }] });
r.toggle("tt3", "Old");
now += 30 * H;
r.check();
assert.deepEqual(shown.slice(1).map((n) => [n.title, n.opts.body]), []);
const all = JSON.parse(saved.get("dxbi.reminders:va"));
assert.equal(all.tt2.since, now - 30 * H, "unchanged: nothing said");
r.toggle("tt3");
now -= 27 * H; // (back to 3 h after the press)
r.check();
assert.deepEqual(shown.slice(1).map((n) => [n.title, n.opts.body]), [["Pluribus: new episodes", "S1 · E4 is out now (+1 more)"]]);
console.log("PASS several out at once are one notification; more than a day late isn't said");

// A TV says it in the app; with notifications refused, the page says it
ctx.IN_TV = true;
index.set("tt4", { name: "TV show", all: [{ s: 3, e: 1, t: now + H }] });
r.toggle("tt4", "TV show");
now += 2 * H;
r.check();
assert.deepEqual(toasts, ["TV show: new episode. S3 · E1 is out now"]);
assert.match(readFileSync(join(root, "tv/app/src/main/assets/dxbi-tv.js"), "utf8"), /\btv\.toast = /, "the TV app has the toast the plugin calls");
ctx.IN_TV = false;
Notification.permission = "denied";
index.set("tt5", { name: "<b>x</b>", all: [{ s: 1, e: 1, t: now + H }] });
r.toggle("tt5", "<b>x</b>");
now += 2 * H;
r.check();
assert.equal(appended.length, 1);
assert.ok(!appended[0].innerHTML.includes("<b>x</b>"), "the name is shown as text");
appended[0].click();
assert.equal(went.at(-1), "/detail/series/tt5");
console.log("PASS a TV says it in the app; with notifications off, the page says it");

// A browser asks once, on the press; turning it off forgets the show
Notification.permission = "default";
asked = 0;
r.toggle("tt6", "Asks");
assert.equal(asked, 1);
r.toggle("tt6", "Asks");
assert.equal(r.has("tt6"), false);
console.log("PASS a browser asks for notifications on the press; off forgets the show");

// The phones: what's still to come for reminded shows, for the OS to say with Hank closed
saved.clear();
index.clear();
index.set("tt7", { name: "Drop", all: [{ s: 1, e: 2, t: now + 48 * H }, { s: 1, e: 1, t: now + 48 * H }, { s: 1, e: 3, t: now + 72 * H }, { s: 0, e: 1, t: now - H }, { s: 2, e: 1, t: now + 30 * 24 * H }] });
index.set("tt8", { name: "Not reminded", all: [{ s: 1, e: 1, t: now + 2 * H }] });
r.toggle("tt7", "Drop");
const up = r.upcoming(index, now);
assert.deepEqual(JSON.parse(JSON.stringify(up.map((x) => [x.id, x.t - now, x.title, x.body]))), [
  ["tt7", 48 * H, "Drop: new episodes", "S1 · E1 is out now (+1 more)"],
  ["tt7", 72 * H, "Drop: new episode", "S1 · E3 is out now"],
]);
console.log("PASS the phones get the next two weeks of reminded episodes, those out together as one");
