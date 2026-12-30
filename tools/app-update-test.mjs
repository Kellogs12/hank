// Build app/ first, then: node tools/app-update-test.mjs
// The app's own download (Mac, Windows portable): opened only when it matches the release's published sha256.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "hank-update-"));
const file = Buffer.from("installer");
const names = ["hank-Setup-x64.exe", "hank-mac-arm64.dmg", "hank-mac-x64.dmg", "hank-linux-arm64.AppImage", "hank-linux-x86_64.AppImage"];
let digest;
const opened = [];
const net = {
  fetch: async (url) => url.includes("api.github.com")
    ? Response.json({ tag_name: "v99.0.0", body: "notes", assets: names.map((name) => ({ name, browser_download_url: "https://example.test/" + name, digest })) })
    : new Response(file),
};
const shell = { openPath: async (p) => { opened.push(p); return ""; }, showItemInFolder: (p) => opened.push(p) };
const load = Module._load;
Module._load = function (request, ...rest) {
  return request === "electron" ? { app: { getPath: () => dir }, net, shell, dialog: {} } : load.call(this, request, ...rest);
};
const Updater = createRequire(import.meta.url)("../app/dist/core/Updater.js").default;

for (digest of [undefined, "sha256:" + "0".repeat(64)]) {
  await assert.rejects(Updater.install(), /checksum/);
  assert.deepEqual([readdirSync(dir), opened], [[], []], "a download that doesn't match is neither saved nor opened");
}
digest = "sha256:" + createHash("sha256").update(file).digest("hex");
await Updater.install();
assert.equal(opened.length, 1, "one that matches opens");
const { latest, html } = await Updater.check();
assert.ok(latest === "99.0.0" && html.includes("99.0.0"), "a newer version has its popup");
console.log("PASS app updates open only when their checksum matches");
