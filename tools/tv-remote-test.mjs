// node tools/tv-remote-test.mjs: on a TV the remote's highlight comes back when it's lost, lists are
// walked in the order they're seen, and Home's hidden billboard isn't stepped into from Search
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../dxbi.plugin.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const cut = (from, to) => {
  const a = source.indexOf(from), b = source.indexOf(to, a);
  assert.ok(a > 0 && b > a, `${from.trim()} found`);
  return source.slice(a, b + to.length);
};

let now = 0;
let links = [];
let seen = [];
let hero = null;
let streams = true;
const body = {};
const node = (name, top, more = {}) => ({
  name, tabIndex: 0, isConnected: true, shown: true, className: "row-abcde", parentElement: null, children: [],
  getBoundingClientRect: () => ({ left: 0, top, width: 100, height: 40, right: 100, bottom: top + 40 }),
  checkVisibility() { return this.shown; }, closest: () => null, contains: () => false, scrollIntoView() {},
  getAttribute: () => more.href ?? null,
  focus() { document.activeElement = this; ctx.api.highlight.keep(this); }, ...more,
});
const document = {
  body, activeElement: body, hidden: false,
  querySelector: (q) => (q.includes("dx-hero-slide") ? hero : q === ".dx-splash" ? null : streams),
  querySelectorAll: (q) => (q.startsWith("#app a[href") ? links : []),
};
const ctx = {
  document, Map, Math, Infinity, performance: { now: () => now }, location: { hash: "#/" }, CSS: { escape: String },
  window: { innerWidth: 1280, innerHeight: 720 }, TOP_BAR: ".bar", IN_TV: true, preview: { el: null, card: null },
  dpage: { ITEM: ".stream", VIDEO: ".episode" }, currentRoute: () => ctx.location.hash.split("/")[1] || "board",
  start: () => seen[0], onScreen: () => seen,
};
ctx.api = vm.runInNewContext(`${cut("  function heroButton() {", "\n  }\n")}
  const keyNav = { lastPress: 0, start, onScreen, DIRS: { ArrowUp: [0, -1], ArrowDown: [0, 1] }, ${cut("    listStep(focused, e) {", "\n    },\n")} };
  ${cut("  const highlight = {", "\n  };\n")}
  ({ heroButton, keyNav, highlight })`, ctx);
const { heroButton, keyNav, highlight } = ctx.api;
const later = (ms) => { for (let t = 0; t < ms; t += 250) { now += 250; highlight.check(); } };
const lose = () => { document.activeElement = body; };

// A slow start: the top bar is there first, then Home's billboard, before anything is pressed
const play = node("play", 400), search = node("search", 10);
seen = [search];
keyNav.lastPress = -Infinity;
search.focus();
later(5000);
assert.equal(document.activeElement, search);
const takesFocus = play.focus;
play.focus = () => {}; // still fading in
hero = play;
later(250);
assert.equal(document.activeElement, search);
play.focus = takesFocus;
later(250);
assert.equal(document.activeElement, play, "Home starts on Play, however late it comes");
search.focus();
later(750);
assert.equal(document.activeElement, search, "only once");
highlight.landed = false;
keyNav.lastPress = now;
later(750);
assert.equal(document.activeElement, search, "and not after a press");
keyNav.lastPress = 0;
hero = null;
highlight.spots.clear();
lose();

const a = node("a", 100, { href: "#/detail/a" }), b = node("b", 200, { href: "#/detail/b" });
seen = [play, a, b];
later(750);
assert.equal(document.activeElement, play, "a screen starts with something highlighted");

b.focus();
ctx.location.hash = "#/detail/b";
lose();
const episode = node("episode", 200);
streams = false;
seen = [node("season", 100)];
later(1500);
assert.equal(document.activeElement, body, "a title's episodes are waited for");
streams = true;
seen = [episode];
later(750);
assert.equal(document.activeElement, episode, "then the first is highlighted");

ctx.location.hash = "#/";
lose();
seen = [play, a, b];
later(750);
assert.equal(document.activeElement, b, "Back returns to the title that was opened");

b.isConnected = false;
const again = node("b again", 200, { href: "#/detail/b" });
links = [again];
lose();
later(750);
assert.equal(document.activeElement, again, "also when the page has drawn it again");

again.isConnected = false;
links = [];
seen = [play, a, node("c", 210)];
lose();
later(750);
assert.equal(document.activeElement.name, "c", "a hidden title's neighbour takes over");

lose();
highlight.pointer = now + 1;
later(2000);
assert.equal(document.activeElement, body, "an air mouse is left alone");
highlight.pointer = -Infinity;
ctx.location.hash = "#/player/x";
later(2000);
assert.equal(document.activeElement, body, "and so is the player");

// Page order: second, top, third
const list = [node("second", 300), node("top", 200), node("third", 400)];
for (const n of list) n.parentElement = { children: list };
const step = (n, key) => keyNav.listStep(n, { key })?.name;
assert.equal(step(list[1], "ArrowDown"), "second", "Down follows what's seen");
assert.equal(step(list[0], "ArrowUp"), "top");
assert.equal(step(list[1], "ArrowUp"), undefined, "Up from the top leaves the list");

hero = play;
assert.equal(heroButton(), play);
play.shown = false;
assert.equal(heroButton(), null, "Home's billboard, hidden behind Search, isn't a place to go");
console.log("PASS the TV remote always has a place, and follows what's on screen");
