// node tools/xray-livetv-test.mjs: what the pause info reads from a title's meta, and a TV channel's now and next
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
const start = source.indexOf("  function shortSynopsis(");
const end = source.indexOf("  const PAUSE_INFO_AFTER");
assert.ok(start > 0 && end > start, "meta readers found");
const { shortSynopsis, pauseDetails, tvNowNext } = vm.runInNewContext(`${source.slice(start, end)}
  ({ shortSynopsis, pauseDetails, tvNowNext })`);
// (objects from the vm have its own Object: compared as plain data)
const plain = (x) => JSON.parse(JSON.stringify(x));

// A series as Stremio's core hands it to the player: cast and rating turned into links
const series = {
  id: "tt0903747", type: "series", name: "Breaking Bad", releaseInfo: "2008–2013", runtime: "49 min",
  description: "A chemistry teacher turns to crime.",
  links: [
    { name: "9.5", category: "imdb", url: "https://imdb.com/title/tt0903747" },
    { name: "Bryan Cranston", category: "Cast", url: "stremio:///search?search=Bryan%20Cranston" },
    { name: "Aaron Paul", category: "Cast", url: "stremio:///search?search=Aaron%20Paul" },
    { name: "Drama", category: "Genres", url: "stremio:///discover" },
  ],
  videos: [
    { id: "tt0903747:1:1", season: 1, episode: 1, title: "Pilot", overview: "Walter gets a diagnosis." },
    { id: "tt0903747:1:2", season: 1, episode: 2, title: "Cat's in the Bag...", overview: "" },
  ],
};
const ep = pauseDetails(series, "tt0903747:1:1");
assert.equal(ep.title, "Breaking Bad");
assert.deepEqual(plain(ep.episode), { season: 1, number: 1, name: "Pilot" });
assert.equal(ep.year, "2008–2013");
assert.equal(ep.runtime, "49 min");
assert.equal(ep.rating, 9.5);
assert.equal(ep.imdb, "tt0903747");
assert.equal(ep.synopsis, "Walter gets a diagnosis.");
assert.deepEqual(ep.cast.map((p) => p.name), ["Bryan Cranston", "Aaron Paul"]);
assert.equal(pauseDetails(series, "tt0903747:1:2").synopsis, "A chemistry teacher turns to crime.", "no episode overview: the show's");
console.log("PASS an episode: title, number, name, year, runtime, rating, synopsis and cast");

// A film: no episode; a Kitsu score isn't an IMDb rating; app_extras cast keeps https photos only
const film = {
  id: "kitsu:1", type: "movie", name: "Akira", year: 1988,
  links: [{ name: "8.1", category: "imdb", url: "https://kitsu.io/anime/1" }],
  app_extras: { cast: [{ name: "Mitsuo Iwata", character: "Kaneda", photo: "https://img/x.jpg" }, { name: "Nozomu Sasaki", character: "Tetsuo", photo: "http://img/y.jpg" }] },
};
const f = pauseDetails(film, "kitsu:1");
assert.equal(f.episode, null);
assert.equal(f.year, "1988");
assert.equal(f.rating, null, "Kitsu's score isn't shown as IMDb");
assert.equal(f.imdb, null);
assert.deepEqual(f.cast.map((p) => [p.name, p.role, p.photo]), [["Mitsuo Iwata", "Kaneda", "https://img/x.jpg"], ["Nozomu Sasaki", "Tetsuo", null]]);
assert.deepEqual(pauseDetails({ name: "Old", cast: ["A", "B", 3] }, null).cast.map((p) => p.name), ["A", "B"], "an addon's plain cast list");
assert.equal(pauseDetails(null), null);
assert.equal(pauseDetails({ id: "x" }), null);
console.log("PASS a film: no episode, Kitsu scores left out, photos only over https");

const long = "One. ".repeat(100);
assert.ok(shortSynopsis(long).length <= 320 && shortSynopsis(long).endsWith("."), "whole sentences");
assert.ok(shortSynopsis("word ".repeat(100)).endsWith("…"), "or whole words");
assert.equal(shortSynopsis("  a\n b "), "a b");
console.log("PASS the synopsis is cut to whole sentences or words");

// A schedule as videos with start times
const now = Date.parse("2026-12-11T20:30:00Z");
const sched = { videos: [
  { id: "c:3", title: "Late film", released: "2026-12-11T22:00:00Z" },
  { id: "c:1", title: "News", released: "2026-12-11T19:00:00Z" },
  { id: "c:2", title: "Quiz", released: "2026-12-11T20:00:00Z" },
] };
const s = tvNowNext(sched, now);
assert.equal(s.now.title, "Quiz");
assert.equal(s.next.title, "Late film");
assert.equal(s.next.at, Date.parse("2026-12-11T22:00:00Z"));
assert.equal(tvNowNext(sched, Date.parse("2026-12-11T18:00:00Z")).now, null, "before the first show: nothing on yet");
assert.equal(tvNowNext(sched, Date.parse("2026-12-11T18:00:00Z")).next.title, "News");
assert.equal(tvNowNext(sched, Date.parse("2026-12-11T23:00:00Z")).now.title, "Late film");
assert.equal(tvNowNext(sched, Date.parse("2026-12-12T09:00:00Z")).now, null, "an old schedule says nothing is on");
console.log("PASS now and next from a schedule of videos");

// An EPG addon's description
const epg = { description: "📺 CHANNEL: One\n\n📡 NOW: Evening News (20:00-21:00)\n\nTonight's headlines.\n\n📅 UPCOMING:\n21:00 - Weather\n22:00 - Film\n" };
const d = tvNowNext(epg, now);
assert.equal(d.now.title, "Evening News (20:00-21:00)");
assert.equal(d.next.title, "21:00 - Weather");
assert.equal(d.now.at, null);
assert.deepEqual(plain(tvNowNext({ description: "Now: Quiz\nNext: Film" })), { now: { title: "Quiz", at: null }, next: { title: "Film", at: null } });
assert.deepEqual(plain(tvNowNext({ description: "📡 Live Channel" })), { now: null, next: null });
assert.deepEqual(plain(tvNowNext({ videos: [{ id: "x", title: "No time" }] })), { now: null, next: null });
assert.deepEqual(plain(tvNowNext(null)), { now: null, next: null });
console.log("PASS now and next from an EPG description, and nothing when the channel doesn't say");
