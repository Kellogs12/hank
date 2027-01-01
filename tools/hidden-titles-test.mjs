// What hides a card (kids profiles, hidden titles, watched ones) must beat what shows every card of a row.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const extras = read(`plugin/${readdirSync(new URL("plugin/", root)).find((f) => f.startsWith("240-"))}`);
const watched = extras.split("\n").filter((l) => l.includes("[data-dx-watched] {")).join("\n");
const css = `${read("dxbi.theme.css")}\n${watched}`.replace(/\/\*[\s\S]*?\*\//g, "");

const weight = (selector) => {
  const s = selector.replace(/:not\(([^)]*)\)|:is\(([^)]*?)(?:,[^)]*)?\)/g, "$1$2");
  const n = (re) => (s.match(re) || []).length;
  return n(/#[\w-]+/g) * 100 + n(/\[[^\]]*\]|\.[\w-]+|(?<!:):[\w-]+/g);
};
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
const shows = rules.filter(([, sel, body]) => /meta-items-container"\] > \*\s*$/.test(sel) && /display: block !important/.test(body)).flatMap(([, sel]) => sel.split(",\n").map(weight));
assert.ok(shows.length, "the row's rule was found");
for (const mark of ["[data-dx-off]", "[data-dx-watched]"]) {
  const hides = rules.filter(([, sel, body]) => sel.trim().endsWith(mark) && /display: none !important/.test(body)).map(([, sel]) => weight(sel));
  assert.ok(hides.length, mark);
  assert.ok(Math.min(...hides) > Math.max(...shows), `${mark} stays hidden in a row`);
}
console.log("PASS titles that mustn't show stay out of Home's rows");
