// Title pages and search: which episode Play means on a series, and whose recent searches show
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../dxbi.plugin.js", import.meta.url), "utf8");
const section = (name) => {
  const start = source.indexOf(`  const ${name} = {`);
  const end = source.indexOf("\n  };\n", start);
  assert.ok(start > 0 && end > start, `${name} found`);
  return source.slice(start, end + 5);
};
const data = new Map();
const people = { list: [{ id: "a" }, { id: "b" }], now: "a" };
const ctx = {
  store: { get: (k, f) => (data.has(k) ? data.get(k) : f), set: (k, v) => data.set(k, v) },
  viewers: { key: (s) => `${s}:${people.now}`, current: () => ({ id: people.now }), list: () => people },
  t: (x) => x, location: { hash: "" }, URLSearchParams,
};
const { quickPlay, search } = vm.runInNewContext(`${section("quickPlay")}\n${section("search")}\n({ quickPlay, search })`, ctx);
const plain = (x) => JSON.parse(JSON.stringify(x));

const ep = (season, episode, released = "2020-01-01") => ({ id: `tt1:${season}:${episode}`, season, episode, released });
const meta = { id: "tt1", videos: [ep(0, 1), ep(1, 2), ep(1, 1), ep(2, 1), ep(2, 2, "2999-01-01")] };
const at = (state) => { const x = quickPlay.upTo(meta, state && { state }); return `${x.resume ? "resume" : "play"} ${x.video.season}x${x.video.episode}`; };
assert.equal(at(null), "play 1x1", "never watched: the first episode, not a special");
assert.equal(at({ video_id: "tt1:1:1", timeOffset: 600, duration: 3000 }), "resume 1x1");
assert.equal(at({ video_id: "tt1:1:1", timeOffset: 2900, duration: 3000 }), "play 1x2", "finished: the next one");
assert.equal(at({ video_id: "tt1:1:2", timeOffset: 2900, duration: 3000 }), "play 2x1", "on to the next season");
assert.equal(at({ video_id: "tt1:2:1", timeOffset: 2900, duration: 3000 }), "resume 2x1", "the next isn't out yet");
assert.equal(at({ video_id: "tt1:1:2", timeOffset: 0, duration: 0 }), "play 1x2", "set to an episode not started");
assert.equal(at({ video_id: "gone", timeOffset: 5, duration: 10 }), "play 1x1");
// Stremio's own Resume button for the same episode: Hank's steps aside, and only then
assert.ok(quickPlay.plays("#/player/abc/x/y/series/tt1/tt1%3A1%3A2", "tt1:1:2"));
assert.ok(!quickPlay.plays("#/player/abc/x/y/series/tt1/tt1%3A1%3A2", "tt1:1:3"));
console.log("PASS Play on a series means the episode the viewer is on");

const shown = (...queries) => { const s = { searchHistory: queries.map((query) => ({ query })) }; search.filter(s); return s.searchHistory.map((x) => x.query); };
assert.deepEqual(plain(shown("dune", "alien")), ["dune", "alien"], "searches from before stay the first viewer's");
people.now = "b";
assert.deepEqual(plain(shown("dune", "alien")), [], "and nobody else's");
search.remember("Bluey");
assert.deepEqual(plain(shown("Bluey", "Blu", "dune")), ["Bluey"], "half-typed searches don't show");
people.now = "a";
search.remember("heat");
search.remember("Heat");
assert.deepEqual(plain(shown("heat", "Bluey", "dune", "alien")), ["heat", "dune", "alien"]);
assert.equal(search.own().length, 3, "the same search is kept once");
assert.deepEqual(plain(shown()), [], "Stremio's Clear history still clears it");
console.log("PASS each viewer sees their own recent searches");

for (const [text, yes] of [["", true], ["a", false], ["up", true], ["mission: impossible", true], ["magnet:?xt=urn", false], ["https://x.y/z", false]]) assert.equal(search.searchable(text), yes, text);
ctx.location.hash = "#/search?search=the%20office";
assert.equal(search.query(), "the office");
ctx.location.hash = "#/search?query=dune";
assert.equal(search.query(), "dune", "the address Stremio's own history uses");
const row = (name, type, n) => ({ name, type, content: { type: "Ready", content: Array.from({ length: n }, (_, i) => ({ id: `tt${i}`, name: `${type} ${i}`, type })) } });
assert.deepEqual(plain(search.popular({ catalogs: [[row("Popular", "movie", 30)], [row("Featured", "series", 5)], [{ name: "Top", type: "series", content: { type: "Loading" } }]] }).map(([n, l]) => [n, l.length])), [["Popular films", 20]], "only what's loaded and really popular");
console.log("PASS searches while typing, and what shows before");

// What hides a card (kids profiles, hidden titles, watched ones) must beat what shows every card of a row
const weight = (selector) => {
  const s = selector.replace(/:not\(([^)]*)\)|:is\(([^)]*?)(?:,[^)]*)?\)/g, "$1$2");
  const n = (re) => (s.match(re) || []).length;
  return n(/#[\w-]+/g) * 100 + n(/\[[^\]]*\]|\.[\w-]+|(?<!:):[\w-]+/g);
};
const css = readFileSync(new URL("../dxbi.theme.css", import.meta.url), "utf8") + source.slice(source.indexOf("  body.dx-watched-dim"), source.indexOf("  body.dx-watched-dim") + 1500);
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)];
const shows = rules.filter(([, sel, body]) => /meta-items-container"\] > \*\s*$/.test(sel) && /display: block !important/.test(body)).flatMap(([, sel]) => sel.split(",\n").map(weight));
const hides = (mark) => rules.filter(([, sel, body]) => sel.trim().endsWith(mark) && /display: none !important/.test(body)).map(([, sel]) => weight(sel));
assert.ok(shows.length, "the row's rule was found");
for (const mark of ["[data-dx-off]", "[data-dx-watched]"]) {
  assert.equal(hides(mark).length, 1, mark);
  assert.ok(hides(mark)[0] > Math.max(...shows), `${mark} stays hidden in a row`);
}
console.log("PASS titles that mustn't show stay out of Home's rows");
