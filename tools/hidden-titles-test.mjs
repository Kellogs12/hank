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

// Leaving a kids profile: the titles that come back don't push a row along (the Top 10 began at 7)
const kids = read(`plugin/${readdirSync(new URL("plugin/", root)).find((f) => f.startsWith("300-"))}`);
const from = kids.indexOf("    apply() {");
let hidden = true;
const track = { scrollLeft: 0, querySelector: () => hidden || null, scrollTo({ left }) { this.scrollLeft = left; } };
const card = { dataset: {}, removeAttribute() { hidden = false; track.scrollLeft = 2340; } }; // what the browser does
const document = { body: { dataset: {} }, querySelectorAll: (q) => (q.includes("meta-items-container") ? [track] : q.includes("data-dx-off") ? [card] : []) };
const restrict = new Function("document", "scheduleSync", `return { kidsAge: () => 0, ${kids.slice(from, kids.indexOf("\n    },\n", from))}\n} };`)(document, () => {});
restrict.apply();
assert.equal(hidden, false);
assert.equal(track.scrollLeft, 0, "the row stays at its first title");
console.log("PASS rows keep their place when hidden titles come back");
