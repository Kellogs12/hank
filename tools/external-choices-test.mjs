// node tools/external-choices-test.mjs: the stream in the playlist link Stremio gives when its external
// player (VLC or mpv, added by the plugin) has no link of its own on this computer
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
const start = source.indexOf("  function m3uStreamUrl(");
const end = source.indexOf("  // Stremio's Settings → Player → \"Play in external player\"");
assert.ok(start > 0 && end > start, "m3uStreamUrl found");
const m3uStreamUrl = vm.runInNewContext(`${source.slice(start, end)}; m3uStreamUrl`, { TextDecoder, Uint8Array, atob });

// As stremio-core builds it: base64 of an m3u
const url = "http://127.0.0.1:11470/abc/0?name=Café Film.mkv";
const b64 = Buffer.from(`#EXTM3U\n#EXTINF:0\n${url}`, "utf8").toString("base64");
assert.equal(m3uStreamUrl(`data:application/octet-stream;charset=utf-8;base64,${b64}`), url);
console.log("PASS the stream comes out of a base64 playlist, accents intact");

assert.equal(m3uStreamUrl(`data:audio/x-mpegurl,${encodeURIComponent(`#EXTM3U\r\n${url}\r\n`)}`), url);
console.log("PASS and out of a plain one with Windows line ends");

assert.equal(m3uStreamUrl("data:application/octet-stream;base64,%%%"), null);
assert.equal(m3uStreamUrl(`data:text/plain;base64,${Buffer.from("#EXTM3U\nnot a link").toString("base64")}`), null);
assert.equal(m3uStreamUrl("vlc://http://x"), null);
console.log("PASS a broken playlist, one without a link, or another link gives nothing");
