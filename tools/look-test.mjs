// One set of text sizes, gaps, corners and motion for everything Hank draws: a value between two
// steps is a mistake, not a choice. Also how the billboard and preview describe a title.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const root = new URL("../", import.meta.url);
const SIZES = [0.65, 0.72, 0.8, 0.88, 1, 1.2, 1.35, 1.6, 2, 2.4, 2.7];
const GAPS = [0.15, 0.25, 0.35, 0.5, 0.7, 0.9, 1.2, 1.6, 2];
const TIMES = [0, 0.15, 0.2, 0.35, 0.6];

// (not the player's own title bar, the copy of the theme, Anime4K, translations or the intro film)
const files = ["dxbi.theme.css", ...readdirSync(new URL("plugin/", root)).filter((f) => f.endsWith(".js") && !/^(140|700|730|740|750)/.test(f)).map((f) => "plugin/" + f)];
const wrong = [];
for (const file of files) {
  const text = readFileSync(new URL(file, root), "utf8");
  const each = (property, check) => {
    for (const m of text.matchAll(new RegExp(`(?<![\\w-])${property}:\\s*([^;}"\`\\n]+)`, "g"))) {
      if (!/clamp|calc|var\(--dx-(?:radius|gutter)|min\(/.test(m[1])) for (const bad of check(m[1])) wrong.push(`${file}:${text.slice(0, m.index).split("\n").length} ${m[0].slice(0, 70)} (${bad})`);
    }
  };
  const rems = (value) => [...value.matchAll(/(?<![\w.-])(\d*\.?\d+)rem/g)].map((m) => Number(m[1]));
  each("font(?:-size)?", (v) => rems(v.split("/")[0]).filter((n) => !SIZES.includes(n)));
  each("(?:row-|column-)?gap", (v) => rems(v).filter((n) => n < 2.2 && !GAPS.includes(n)));
  each("border-radius", (v) => rems(v));
  each("transition(?:-duration)?", (v) => v.split(/,(?![^(]*\))/).map((part) => Number(/(?<![\w.-])(\d*\.?\d+)s\b/.exec(part)?.[1] ?? 0)).filter((n) => n < 0.8 && !TIMES.includes(n)));
}
assert.deepEqual(wrong, [], "off the scale: use the nearest step");
console.log("PASS one set of text sizes, gaps, corners and motion");

const meta = readFileSync(new URL("plugin/030-metadata-with-memory-localstorage.js", root), "utf8");
const synopsis = new Function(meta.slice(meta.indexOf("  function synopsis"), meta.indexOf("  function slimMeta")) + "return synopsis;")();
assert.equal(synopsis({ description: "Plot unknown." }), "");
assert.equal(synopsis({ description: "Add a Plot" }), "");
assert.equal(synopsis({}), "");
assert.equal(synopsis({ description: " Plot unknown to the villagers, a plan unfolds. " }), "Plot unknown to the villagers, a plan unfolds.");
console.log("PASS a stand-in for a synopsis isn't shown as one");
