// Build app/ first (npm run dist), then: node tools/resolve-once-test.mjs
// A resolve link (Torrentio's) is followed once and the streaming server gets the final link.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const r = createRequire(import.meta.url)(join(root, "app/dist/utils/ResolveOnce.js"));

let calls = 0;
const fake = (routes) => async (url) => {
  calls++;
  const to = routes[url];
  if (to instanceof Error) throw to;
  return new Response(null, to ? { status: 302, headers: { location: to } } : { status: 206 });
};
const routes = {
  "https://addon.example/resolve/rd/1": "https://cdn.example/d/abc/file.mkv",
  "https://addon.example/hop/1": "/hop/2",
  "https://addon.example/hop/2": "https://cdn.example/final.mkv",
  "https://addon.example/bad": "file:///etc/passwd",
  "https://addon.example/down": new Error("offline"),
};
const get = fake(routes);
const server = (media) => `http://127.0.0.1:11470/hlsv2/abc/master.m3u8?mediaURL=${encodeURIComponent(media)}&videoCodecs=h264`;

// followed once, and the rest of the query kept
const out = await r.rewrite(server("https://addon.example/resolve/rd/1"), get);
assert.equal(new URL(out).searchParams.get("mediaURL"), "https://cdn.example/d/abc/file.mkv");
assert.equal(new URL(out).searchParams.get("videoCodecs"), "h264");
const before = calls;
await r.rewrite(server("https://addon.example/resolve/rd/1").replace("master.m3u8", "video0/segment1.m4s"), get);
assert.equal(calls, before, "the second read doesn't ask the addon again");
// relative redirects, several hops
assert.equal(await r.follow("https://addon.example/hop/1", get), "https://cdn.example/final.mkv");
// left alone: no redirect, a redirect away from http(s), a failure, the server's own torrents, other paths
assert.equal(await r.rewrite(server("https://cdn.example/final.mkv"), get), null);
assert.equal(await r.rewrite(server("https://addon.example/bad"), get), null);
assert.equal(await r.rewrite(server("https://addon.example/down"), get), null);
const n = calls; await r.rewrite(server("http://127.0.0.1:11470/abcdef/0"), get); assert.equal(calls, n, "local torrents aren't fetched");
assert.equal(await r.rewrite("http://127.0.0.1:11470/subtitles.vtt?from=x", get), null);
// a failure is tried again next time
routes["https://addon.example/down"] = "https://cdn.example/up.mkv";
assert.equal(new URL(await r.rewrite(server("https://addon.example/down"), get)).searchParams.get("mediaURL"), "https://cdn.example/up.mkv");
console.log("resolve-once: ok");
