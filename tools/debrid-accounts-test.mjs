// node tools/debrid-accounts-test.mjs: debrid keys are checked with their own provider only, kept on
// this device, and never end up in a problem report
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
// Hank's t(), which the sliced code calls (English: no interface language here)
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const from = source.indexOf("  const DEBRID_ACCOUNTS = {");
const to = source.indexOf("\n  };\n", source.indexOf("  const debridAccounts = {", from));
assert.ok(from > 0 && to > from, "debrid accounts found");
const rFrom = source.indexOf("  function redact(text) {");
const rTo = source.indexOf("\n  }\n", rFrom);

const saved = new Map();
let calls = [];
let replies = {}; // host → [status, body]
const ctx = {
  console, JSON, Object, Array, String, Number, Date, Math, Error, Promise, URLSearchParams, URL, FormData, TypeError,
  API: null, IN_APP: false,
  AbortSignal: { timeout: () => undefined },
  localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  esc: (s) => String(s), ensureExtrasStyle() {},
  fetch: async (url, init = {}) => {
    calls.push({ url, init });
    const host = new URL(url).host;
    if (!replies[host]) throw new TypeError("Failed to fetch");
    const [status, body] = replies[host];
    return { status, ok: status < 400, json: async () => body };
  },
};
vm.runInNewContext(`${i18n}\n${source.slice(from, to + 5)}\n${source.slice(rFrom, rTo + 4)}\nthis.debridAccounts = debridAccounts; this.debridFetch = debridFetch; this.DEBRID_ACCOUNTS = DEBRID_ACCOUNTS; this.redact = redact;`, ctx);
const { debridAccounts: d, redact } = ctx;
const stored = () => JSON.parse(saved.get("dxbi.debrid") || "{}");

// Real-Debrid and TorBox can't be read by a web page (no CORS): offered in the desktop app only
assert.equal(d.usable("realdebrid"), false);
assert.equal(d.usable("torbox"), false);
assert.equal(d.usable("alldebrid"), true);
assert.equal(d.usable("premiumize"), true);
assert.match(d.status("realdebrid", null), /desktop, Android and iPhone apps/);
ctx.IN_APP = true;
assert.equal(d.usable("realdebrid"), true);
console.log("PASS Real-Debrid and TorBox only where their answers can be read");

// Each key goes to its own provider only, in a header or the body, never in the address
const RD = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRST";
replies = {
  "api.real-debrid.com": [200, { username: "kee", expiration: "2027-03-01T00:00:00.000Z", premium: 7776000 }],
  "api.torbox.app": [200, { success: true, data: { email: "k@example.com", premium_expires_at: "2027-01-01T00:00:00Z" } }],
  "api.alldebrid.com": [200, { status: "success", data: { user: { username: "keeg", isPremium: true, premiumUntil: 1800000000 } } }],
  "www.premiumize.me": [200, { status: "success", customer_id: 123, premium_until: 1800000000 }],
};
const keys = { realdebrid: RD, torbox: "0b1e2f3a-4c5d-6e7f-8a9b-0c1d2e3f4a5b", alldebrid: "abcDEF123ghiJKL456mn", premiumize: "pmKey12345abcdef" };
for (const [id, key] of Object.entries(keys)) await d.add(id, `  ${key} `);
const hosts = calls.map((c) => new URL(c.url).host);
assert.deepEqual(hosts, ["api.real-debrid.com", "api.torbox.app", "api.alldebrid.com", "www.premiumize.me"]);
for (const [i, key] of Object.values(keys).entries()) {
  assert.ok(!calls[i].url.includes(key), "no key in the address");
  const sent = JSON.stringify(calls[i].init.headers || {}) + String(calls[i].init.body || "");
  assert.ok(sent.includes(key), "the key goes in a header or the body");
  for (const [j, other] of Object.values(keys).entries()) if (j !== i) assert.ok(!sent.includes(other), "and only its own key");
}
assert.deepEqual(Object.keys(stored()), Object.keys(keys));
assert.equal(stored().realdebrid.name, "kee");
assert.equal(stored().alldebrid.until, 1800000000 * 1000);
assert.equal(d.key("premiumize"), keys.premiumize);
console.log("PASS each key is checked with its own provider only, in a header or the body, and kept");

// Status: days of premium left, ended, or turned down
const now = Date.parse("2027-02-27T12:00:00Z");
assert.equal(d.status("realdebrid", stored().realdebrid, now), "Premium for 2 more days · kee");
assert.equal(d.status("torbox", stored().torbox, now), "Premium has ended · k@example.com");
assert.match(d.status("alldebrid", { ...stored().alldebrid, refused: true }, now), /no longer accepts/);
console.log("PASS premium days left, ended, and refused keys are told apart");

// A key turned down, a provider that didn't answer, or a key with odd characters: nothing kept
d.remove("alldebrid");
assert.equal(d.key("alldebrid"), "");
calls = [];
replies["api.alldebrid.com"] = [200, { status: "error", error: { code: "AUTH_BAD_APIKEY" } }];
await d.add("alldebrid", "wrongKEY12345678");
assert.match(d.notes.alldebrid, /didn't accept/);
delete replies["api.alldebrid.com"];
await d.add("alldebrid", "wrongKEY12345678");
assert.match(d.notes.alldebrid, /didn't answer/);
await d.add("alldebrid", "key with spaces\"<script>");
assert.match(d.notes.alldebrid, /doesn't look like a key/);
assert.equal(calls.length, 2, "an odd key isn't sent anywhere");
assert.equal(d.key("alldebrid"), "");
console.log("PASS refused, unanswered and malformed keys aren't kept");

// A provider that's only busy (429) doesn't make a good key look refused
const busy = stored();
busy.torbox.checked = 0;
saved.set("dxbi.debrid", JSON.stringify(busy));
replies["api.torbox.app"] = [429, { error: "too many requests" }];
await d.refresh();
assert.notEqual(stored().torbox.refused, true, "a 429 isn't a refused key");
replies["api.torbox.app"] = [200, { success: true, data: { email: "k@example.com", premium_expires_at: "2027-01-01T00:00:00Z" } }];
const b2 = stored(); b2.torbox.checked = Date.now(); saved.set("dxbi.debrid", JSON.stringify(b2));
console.log("PASS a busy provider doesn't mark the key refused");

// Once a day the names and dates are asked again; a key the provider now turns down is marked
const a = stored();
a.realdebrid.checked = 0;
saved.set("dxbi.debrid", JSON.stringify(a));
replies["api.real-debrid.com"] = [401, { error: "bad_token", error_code: 8 }];
calls = [];
await d.refresh();
assert.deepEqual(calls.map((c) => new URL(c.url).host), ["api.real-debrid.com"], "only the one due");
assert.equal(stored().realdebrid.refused, true);
assert.equal(d.key("realdebrid"), RD, "kept until removed");
console.log("PASS a daily check marks a key its provider now turns down");

// Problem reports: saved keys are taken out, whatever they look like
const text = `failed with ${RD} and ${keys.premiumize}; torrent 0123456789abcdef0123456789abcdef01234567`;
assert.equal(redact(text), "failed with [key] and [key]; torrent 0123456789abcdef0123456789abcdef01234567");
console.log("PASS saved keys never reach a problem report");

// Sync: none of this is in what's synced between devices
assert.ok(!/debrid/.test(source.match(/const SYNCED = (.*);/)[1]), "debrid keys aren't synced");
console.log("PASS debrid keys aren't synced");

// On Android the app makes Real-Debrid and TorBox calls (no CORS for the page); the others stay plain fetches
{
  const asked = [];
  ctx.window = { __dxbiTv: { debridFetch: async (req) => { asked.push(req); return { status: 200, body: JSON.stringify({ username: "tv-user" }) }; } } };
  assert.equal(d.usable("realdebrid"), true, "offered on Android");
  assert.equal(d.usable("torbox"), true);
  const who = await d.check("realdebrid", "KEYKEYKEY1");
  assert.equal(who.name, "tv-user");
  assert.deepEqual(JSON.parse(JSON.stringify(asked[0])), { url: "https://api.real-debrid.com/rest/1.0/user", method: "GET", headers: { Authorization: "Bearer KEYKEYKEY1" }, body: "" });
  // form bodies arrive as text with their type
  await ctx.debridFetch("https://api.real-debrid.com/rest/1.0/torrents/addMagnet", { method: "POST", headers: { Authorization: "Bearer k" }, body: new URLSearchParams({ magnet: "magnet:?xt=urn:btih:ab" }) });
  assert.equal(asked[1].headers["Content-Type"], "application/x-www-form-urlencoded");
  assert.equal(asked[1].body, "magnet=magnet%3A%3Fxt%3Durn%3Abtih%3Aab");
  const form = new FormData();
  form.append("magnet", "magnet:?xt=urn:btih:cd");
  await ctx.debridFetch("https://api.torbox.app/v1/api/torrents/createtorrent", { method: "POST", body: form });
  const boundary = asked[2].headers["Content-Type"].match(/^multipart\/form-data; boundary=(\S+)$/)[1];
  assert.equal(asked[2].body, `--${boundary}\r\nContent-Disposition: form-data; name="magnet"\r\n\r\nmagnet:?xt=urn:btih:cd\r\n--${boundary}--\r\n`);
  // another service, or an address that only mentions one, goes through the page's own fetch
  calls = [];
  replies["api.alldebrid.com"] = [200, {}];
  await ctx.debridFetch("https://api.alldebrid.com/v4/user?agent=hank", {});
  replies["evil.example"] = [200, {}];
  await ctx.debridFetch("https://evil.example/?u=https://api.torbox.app/", {});
  assert.equal(asked.length, 3);
  assert.equal(calls.length, 2);
  // no answer from the app: a failure, as a failed fetch is
  ctx.window.__dxbiTv.debridFetch = async () => ({ status: 0, body: "" });
  await assert.rejects(ctx.debridFetch("https://api.torbox.app/v1/api/user/me", {}), /Failed to fetch/);
  delete ctx.window;
}
console.log("PASS on Android, Real-Debrid and TorBox calls go through the app; nothing else does");

// The TV page's side of it (dxbi-tv.js): each answer from the app reaches the call that asked, and
// a call the app never answers gives up
{
  const tvSource = readFileSync(join(root, "tv/app/src/main/assets/dxbi-tv.js"), "utf8");
  const start = tvSource.indexOf("  if (bridge.debridFetch) {");
  const end = tvSource.indexOf("\n  }\n", start);
  assert.ok(start > 0 && end > start, "the TV page's debridFetch found");
  const sent = [];
  const timers = [];
  const page = {
    TOKEN: "t", tv: {}, JSON, Map, Promise,
    bridge: { debridFetch: (token, id, json) => sent.push({ token, id, req: JSON.parse(json) }) },
    setTimeout: (fn) => timers.push(fn), clearTimeout: () => {},
  };
  vm.runInNewContext(tvSource.slice(start, end + 4), page);
  const a = page.tv.debridFetch({ url: "https://api.torbox.app/a" });
  const b = page.tv.debridFetch({ url: "https://api.torbox.app/b" });
  assert.deepEqual(sent.map((x) => [x.token, x.req.url]), [["t", "https://api.torbox.app/a"], ["t", "https://api.torbox.app/b"]]);
  page.tv.fetched(sent[1].id, 201, "b");
  page.tv.fetched(sent[0].id, 200, "a");
  page.tv.fetched(sent[0].id, 500, "late"); // (a second answer to the same call is ignored)
  assert.deepEqual([await a, await b].map((r) => ({ ...r })), [{ status: 200, body: "a" }, { status: 201, body: "b" }]);
  const c = page.tv.debridFetch({ url: "https://api.torbox.app/c" });
  timers.at(-1)();
  assert.deepEqual({ ...(await c) }, { status: 0, body: "" });
}
console.log("PASS on a TV, each answer from the app reaches its own call, and an unanswered call gives up");
