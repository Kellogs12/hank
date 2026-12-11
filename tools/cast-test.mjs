// node tools/cast-test.mjs: the Cast button's talk with Stremio's streaming server (its /casting/ routes)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
const start = source.indexOf("  const castTo = {");
const end = source.indexOf("  // The volume as a number, while");
assert.ok(start > 0 && end > start, "castTo found");

// a fake streaming server: answers by path, and remembers what was asked
let asked = [];
let answers = {};
const fetch = async (url) => {
  const u = new URL(url);
  asked.push(u.pathname + u.search);
  const a = answers[u.pathname];
  if (a === undefined) return { ok: false, status: 404, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => (typeof a === "function" ? a(u) : a) };
};
const context = { fetch, AbortSignal, URLSearchParams, setTimeout: () => 0, streamingServerUrl: () => "http://127.0.0.1:11470" };
const castTo = vm.runInNewContext(`${source.slice(start, end)}\n  castTo`, context);

// no casting route (an Android server, an old one): no button
answers = {};
assert.equal(await castTo.check(), false);
castTo.checkedFor = null;
answers = { "/casting/": [] };
assert.equal(await castTo.check(), true);
console.log("PASS the button shows only where the server answers /casting/");

answers = { "/casting/": [
  { id: "Chromecast-abc", name: "Living Room", type: "chromecast" },
  { id: "vlc", name: "VLC", type: "external" },
  { id: "uuid:tv", name: "Sony TV", type: "tv" },
  { name: "no id", type: "chromecast" },
] };
assert.deepEqual((await castTo.devices()).map((d) => d.name), ["Living Room"]);
console.log("PASS lists only Chromecasts");

const d = { id: "Chromecast abc/1", name: "Living Room" };
const path = "/casting/Chromecast%20abc%2F1/player";
answers = { [path]: { state: 3 } };
const stream = "http://127.0.0.1:11470/abcdef0123456789abcdef0123456789abcdef01/0?x=1&y=2";
asked = [];
await castTo.play(d, stream, 754321);
assert.deepEqual(asked, [`${path}?source=${encodeURIComponent(stream)}`, `${path}?time=754321`]);
asked = [];
await castTo.play(d, stream, 1200);
assert.equal(asked.length, 1, "the start of a video isn't sought");
console.log("PASS plays the stream, then seeks to the place");

answers = { [path]: "Device not found" };
await assert.rejects(castTo.play(d, stream, 0), /Device not found/);
console.log("PASS a failed command is an error, not a success");

answers = { [path]: {} };
castTo.device = d;
castTo.el = null;
asked = [];
await castTo.stop();
assert.deepEqual(asked, [`${path}?stop=1`]);
assert.equal(castTo.device, null);
console.log("PASS Stop casting stops the Chromecast");
