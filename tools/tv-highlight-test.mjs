// node tools/tv-highlight-test.mjs: on a TV, closing Hank settings puts the remote back where it was
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tv = readFileSync(join(root, "tv/app/src/main/assets/dxbi-tv.js"), "utf8");
const from = tv.indexOf("  function settingsSheet() {");
const to = tv.indexOf("\n  }\n", from);
assert.ok(from > 0 && to > from, "settingsSheet found");

const body = { append: (el) => { el.isConnected = true; } };
const node = (isConnected) => ({ isConnected, focus() { document.activeElement = this; } });
const row = node(true);
const first = node(true);
const document = {
  body, activeElement: row,
  createElement: () => ({ ...node(false), addEventListener() {}, querySelector: () => first, remove() { this.isConnected = false; document.activeElement = body; } }),
};
const { open, close } = vm.runInNewContext(`let openModal = null;
  const closeModal = () => { if (openModal) openModal.dismiss(); };
  ${tv.slice(from, to + 4)}
  ({ open: settingsSheet, close: closeModal })`, {
  document, PLUGIN: "dxbi.plugin.js", PHONE: false, DESKTOP_ONLY: new Set(), schemas: {}, api: {}, CSS: { escape: String },
  ensureStyle() {}, readSettings: () => ({}), forDevice: (s) => s, t: (s) => s, esc: String,
});

open();
assert.equal(document.activeElement, first, "the remote goes into the panel");
close();
assert.equal(document.activeElement, row, "and back to the row that opened it");
open();
row.isConnected = false;
close();
assert.equal(document.activeElement, body, "a row that's gone by then is left alone");
console.log("PASS closing Hank settings puts the remote back where it was");
