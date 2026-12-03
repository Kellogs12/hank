// node tools/fit-surprise-test.mjs
// Remember Fit / Crop / Stretch per viewer, and Discover's Surprise me.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const plugin = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
const slice = (from, to) => {
  const a = plugin.indexOf(from);
  const b = plugin.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `${from} found`);
  return plugin.slice(a, b);
};

// ---- Fit / Crop / Stretch
const FITS = ["contain", "cover", "fill"];
function setup(saved, { disabled = false, start = "contain" } = {}) {
  const video = { style: { objectFit: start }, classList: { contains: () => false }, addEventListener() {}, removeEventListener() {} };
  const button = {
    className: disabled ? "control-bar-button disabled" : "control-bar-button",
    clicks: 0,
    click() { this.clicks++; video.style.objectFit = FITS[(FITS.indexOf(video.style.objectFit) + 1) % 3]; },
  };
  const state = { saved, clock: 0 };
  const playback = vm.runInNewContext(`${slice("  const playback = {", "  const SHORTCUTS = [")}\nplayback`, {
    document: { querySelector: () => video, querySelectorAll: () => [button] },
    stremioIconName: () => "video-scale-fit",
    location: { hash: "#/player/a" }, SPEEDS: [1],
    settings: { rememberPlayback: true }, currentRoute: () => "player",
    viewers: { key: (k) => k }, watchParty: {},
    store: { get: (_k, d) => state.saved ?? d, set: (_k, v) => { state.saved = v; } },
    performance: { now: () => state.clock }, clearTimeout() {}, setTimeout: (fn) => fn(),
  });
  playback.ensure();
  return { playback, video, button, state };
}

{
  const { playback, video, button, state } = setup({ fit: "fill" });
  playback.handle("playing");
  assert.equal(video.style.objectFit, "fill", "saved fit is applied through Stremio's button");
  assert.equal(button.clicks, 2);
  state.clock = 5000;
  playback.ensure();
  assert.equal(state.saved.fit, "fill", "applying doesn't count as a change");
  video.style.objectFit = "cover";
  playback.ensure();
  assert.equal(state.saved.fit, "cover", "the viewer's own change is saved");
  console.log("PASS saved fit is restored with Stremio's button, and a new choice is saved");
}
{
  const { playback, video, button, state } = setup({ fit: "cover" }, { disabled: true });
  playback.handle("playing");
  state.clock = 5000;
  playback.ensure();
  assert.equal(button.clicks, 0, "a disabled button is left alone");
  assert.equal(video.style.objectFit, "contain");
  assert.equal(state.saved.fit, "cover", "a player without Fit / Crop keeps the viewer's choice");
  console.log("PASS a player that can't change fit leaves the saved choice alone");
}
{
  const { playback, video, button, state } = setup(null, { start: "cover" });
  playback.ensure();
  assert.equal(state.saved, null, "nothing is saved before the stream plays");
  playback.handle("playing");
  state.clock = 5000;
  playback.ensure();
  assert.equal(button.clicks, 0);
  assert.equal(state.saved, null, "Stremio's per-title fit isn't saved as the viewer's choice");
  video.style.objectFit = "fill";
  playback.ensure();
  assert.equal(state.saved.fit, "fill");
  console.log("PASS with nothing saved, only the viewer's own change is remembered");
}
{
  // a stream that was already playing when the player was first noticed
  const { playback, video, button } = setup({ fit: "cover" }, { start: "contain" });
  video.paused = false;
  playback.ensure();
  assert.equal(video.style.objectFit, "cover", "a stream that started before the listener still gets the saved fit");
  assert.equal(button.clicks, 1);
  console.log("PASS a stream already playing when first seen still gets the saved fit");
}

// ---- Surprise me
{
  const card = (href, shown = true) => ({ offsetParent: shown ? {} : null, href });
  const cards = [card("#/detail/movie/tt1", false), card("#/detail/movie/tt2"), card("#/detail/series/tt3")];
  let random = 0;
  const location = { hash: "#/discover" };
  const surprise = vm.runInNewContext(`${slice("  const surprise = {", "  const LIB_ORDERS")}\nsurprise`, {
    location, Math: { floor: Math.floor, random: () => random },
    cardInfo: (c) => ({ href: c.href }),
  });
  const page = { querySelectorAll: () => cards };
  surprise.pick(page);
  assert.equal(location.hash, "#/detail/movie/tt2", "hidden cards are never picked");
  random = 0.99;
  surprise.pick(page);
  assert.equal(location.hash, "#/detail/series/tt3");
  location.hash = "#/discover";
  surprise.pick({ querySelectorAll: () => [cards[0]] });
  assert.equal(location.hash, "#/discover", "nothing on screen: stays put");
  console.log("PASS Surprise me picks only from the titles on screen");
}
