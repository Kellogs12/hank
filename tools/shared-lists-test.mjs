// node tools/shared-lists-test.mjs: a shared list's link carries the list itself; decoding it lets
// through only IMDb ids and a plain-text name, and refuses lists that are too big or damaged
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { deflateSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
// Hank's t(), which the sliced code calls (English: no interface language here)
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const a = source.indexOf("  const SHARED_ID = ");
const b = source.indexOf("  const sharedLists = {", a);
assert.ok(a > 0 && b > a, "shared list codec found");
const globals = { TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, btoa, atob, Uint8Array };
const { encodeSharedList, decodeSharedList, SHARED_PARAM } = vm.runInNewContext(`${i18n}\n${source.slice(a, b)}({ encodeSharedList, decodeSharedList, SHARED_PARAM })`, globals);
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const packed = (obj) => `1${b64url(deflateSync(Buffer.from(JSON.stringify(obj))))}`;
const refuses = async (text, why) => assert.rejects(decodeSharedList(text), (e) => why.test(e.message));

// Round trip, as a code and inside a link
const items = [{ id: "tt0111161", type: "movie" }, { id: "tt0903747", type: "series" }, { id: "kitsu:1", type: "series" }, { id: "tt0111161", type: "movie" }];
const { code, count } = await encodeSharedList("Friday films", items);
assert.equal(count, 2, "only IMDb ids, once each");
assert.match(code, /^1[A-Za-z0-9_-]+$/);
for (const text of [code, `https://web.stremio.com/#/?${SHARED_PARAM}=${code}`, `  ${code}\n`]) {
  const list = await decodeSharedList(text);
  assert.equal(list.name, "Friday films");
  assert.deepEqual(JSON.parse(JSON.stringify(list.items)), [{ id: "tt0111161", type: "movie" }, { id: "tt0903747", type: "series" }]);
  assert.equal(list.dropped, 0);
}
// a WebView without CompressionStream sends plain codes, which still open
const plain = await vm.runInNewContext(`${i18n}\n${source.slice(a, b)}encodeSharedList("Old", [{ id: "tt1", type: "movie" }])`, { ...globals, CompressionStream: undefined });
assert.match(plain.code, /^0/);
assert.equal((await decodeSharedList(plain.code)).items[0].id, "tt1");
// 100 titles fit in a code; more are cut at 100
const many = Array.from({ length: 150 }, (_, i) => ({ id: `tt${1000000 + i * 7919}`, type: i % 2 ? "series" : "movie" }));
const big = await encodeSharedList("Lots", many);
assert.equal(big.count, 100);
assert.equal((await decodeSharedList(big.code)).items.length, 100);
console.log(`PASS round trip (100 titles: ${big.code.length} characters), link or code, plain or deflated`);

// Too big: a long code, too many titles, or a small code that unpacks into a lot
await refuses(`1${"A".repeat(5000)}`, /too big/);
await refuses(packed({ v: 1, n: "x", m: Array.from({ length: 101 }, (_, i) => `tt${i}`), s: [] }), /too big/);
await refuses(packed({ v: 1, n: "x".repeat(200000), m: ["tt1"], s: [] }), /too big/);
console.log("PASS too big: long codes, over 100 titles and unpacking bombs are refused");

// Bad ids are left out (and counted, duplicates not); a list of nothing but bad ids doesn't open
const mixed = await decodeSharedList(packed({ v: 1, n: "Mixed", m: ["tt123", "javascript:alert(1)", "tt12x", 42, "../../x", "tt123"], s: ["https://evil.example/", { id: "tt9" }] }));
assert.equal(JSON.stringify(mixed.items.map((x) => x.id)), "[\"tt123\"]");
assert.equal(mixed.dropped, 6, "the 6 bad ids, not the title listed twice");
await refuses(packed({ v: 1, n: "x", m: ["https://evil.example/manifest.json"], s: [] }), /no titles/);
await refuses(packed({ v: 1, n: "x" }), /damaged/);
await refuses(packed([1, 2]), /damaged/);
await refuses("1abc!", /isn't a Hank list/);
await refuses(`1${b64url(Buffer.from("not deflate"))}`, /damaged/);
await refuses("", /isn't a Hank list/);
console.log("PASS bad ids, damaged codes and other links are refused");

// Script in a name stays text: the decoder keeps it as data (the page shows it through esc()), with
// control characters out and at most 60 characters
const evil = await decodeSharedList(packed({ v: 1, n: "<img src=x onerror=alert(1)>\u0000\u001b", m: ["tt1"], s: [] }));
assert.equal(evil.name, "<img src=x onerror=alert(1)>");
const escSrc = source.match(/  const esc = \(s\) => .*\n/)[0];
const esc = vm.runInNewContext(`${escSrc}esc`);
assert.ok(!/[<>"']/.test(esc(evil.name)), "escaped for the page");
assert.equal((await decodeSharedList(packed({ v: 1, n: "y".repeat(500), m: ["tt1"], s: [] }))).name.length, 60);
assert.equal((await decodeSharedList(packed({ v: 1, n: { toString: 1 }, m: ["tt1"], s: [] }))).name, "Shared list");
console.log("PASS script in names stays plain text");
