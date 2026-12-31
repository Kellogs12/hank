// node tools/dialogs-test.mjs: a dialog gets a name and the focus, keeps Tab inside and gives the focus back
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
const start = source.indexOf("  const dialogs = {");
const end = source.indexOf("\n  };\n", start) + 5;
assert.ok(start > 0 && end > start, "code found");

const body = { name: "body" };
const document = { body, activeElement: body, open: [], querySelectorAll: () => document.open };
const control = (name) => ({ name, isConnected: true, getClientRects: () => [1], focus() { document.activeElement = this; } });
const dialog = (controls) => {
  const attrs = {};
  const box = Object.assign(control("box"), { attrs, style: {}, setAttribute: (k, v) => { attrs[k] = v; }, hasAttribute: (k) => k in attrs, querySelector: () => ({ textContent: " Customise Home " }) });
  return { box, isConnected: true, querySelector: () => box, querySelectorAll: () => controls, contains: (n) => n === box || controls.includes(n) };
};
const make = (IN_TV) => vm.runInNewContext(`${source.slice(start, end)}\ndialogs`, { document, IN_TV, setTimeout: (f) => f() });
const dialogs = make(false);
const tab = (shiftKey = false) => { let stopped = false; dialogs.onKey({ key: "Tab", shiftKey, preventDefault() { stopped = true; } }); return stopped; };

const opener = control("opener");
const [a, b, c] = ["a", "b", "c"].map(control);
const el = dialog([a, b, c]);
assert.equal(tab(), false, "Tab is left alone with no dialog open");

dialogs.outside = opener;
document.open = [el];
dialogs.opened(el);
assert.equal(JSON.stringify(el.box.attrs), JSON.stringify({ role: "dialog", "aria-modal": "true", "aria-label": "Customise Home" }));
assert.equal(document.activeElement, el.box, "the dialog takes the focus");

b.focus(); dialogs.opened(el);
assert.equal(document.activeElement, b, "a field the dialog chose keeps the focus");
assert.equal(tab(), false, "in the middle the browser moves it");
c.focus(); assert.ok(tab()); assert.equal(document.activeElement, a, "past the last comes the first");
assert.ok(tab(true)); assert.equal(document.activeElement, c, "before the first comes the last");
opener.focus(); assert.ok(tab()); assert.equal(document.activeElement, a, "focus that slipped out comes back in");

document.activeElement = body; document.open = [];
dialogs.closed();
assert.equal(document.activeElement, opener, "closing gives the focus back");

document.activeElement = body; document.open = [el];
make(true).opened(el);
assert.equal(document.activeElement, body, "on a TV the remote's own code moves it");
console.log("ok");
