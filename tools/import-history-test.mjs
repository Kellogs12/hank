// node tools/import-history-test.mjs: Trakt and Simkl exports and Letterboxd CSVs are read, kept per
// viewer, and marked watched when the title is opened (adding only)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8").replace(/\r\n/g, "\n");
// Hank's t(), which the sliced code calls (English: no interface language here)
const i18n = source.slice(source.indexOf("  const UI_LANGS ="), source.indexOf("  // Stremio Web can drop window.core"));
const from = source.indexOf("  const TRAKT_CLIENT_ID = ");
const to = source.indexOf("\n  };\n", source.indexOf("  const importHistory = {", from));
assert.ok(from > 0 && to > from, "import history found");

const saved = new Map();
let viewer = "v1";
let dispatched = [];
let metaState = null;
let searches = [];
const cinemeta = {
  "Parasite": [{ id: "tt6751668", name: "Parasite", releaseInfo: "2019" }, { id: "tt0000001", name: "Parasite", releaseInfo: "1982" }],
  "Amélie": [{ id: "tt0211915", name: "Amélie", releaseInfo: "2001" }],
  "Nope": [{ id: "tt10954984", name: "Nope", releaseInfo: "2022" }],
};
const ctx = {
  console, JSON, Number, String, Object, Array, Math, Map, Set, URLSearchParams, encodeURIComponent, decodeURIComponent, parseInt, Promise, Error, SyntaxError,
  setTimeout: (f) => setImmediate(f),
  Date,
  AbortSignal: { timeout: () => undefined },
  PLUGIN_VERSION: "2.48.0",
  localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k) },
  viewers: { current: () => ({ id: viewer, name: viewer }) },
  scrobble: { on: () => () => {} },
  animeSync: { render() {} },
  log() {},
  location: { hash: "" },
  core: () => ({ getState: async () => metaState, dispatch: async (a) => { dispatched.push(a.args); } }),
  fetch: async (url) => {
    const name = decodeURIComponent((/search=(.*)\.json$/.exec(url) || [])[1] || "");
    searches.push(name);
    return { ok: true, status: 200, json: async () => ({ metas: cinemeta[name] || [] }) };
  },
};
vm.runInNewContext(i18n + "\n" + source.slice(from, to + 5) + "\nthis.importHistory = importHistory; this.parseHistory = parseHistory; this.tracking = tracking;", ctx);
const { importHistory, parseHistory, tracking } = ctx;
const json = (x) => JSON.parse(JSON.stringify(x));
const file = (name, text) => ({ name, size: text.length, text: async () => text });

// Trakt's export: watched-movies, watched-shows and watched-history; its watchlist marks nothing
const movies = [{ plays: 2, last_watched_at: "2024-01-01", movie: { title: "Inception", ids: { imdb: "tt1375666" } } }, { plays: 1, movie: { ids: { imdb: null } } }];
const shows = [{ plays: 3, show: { ids: { imdb: "tt0903747" } }, seasons: [{ number: 1, episodes: [{ number: 1, plays: 1 }, { number: 2, plays: 2 }] }] }];
const history = [{ watched_at: "2024", type: "episode", episode: { season: 2, number: 1 }, show: { ids: { imdb: "tt0903747" } } }, { watched_at: "2024", type: "movie", movie: { ids: { imdb: "tt0816692" } } }];
const watchlist = [{ listed_at: "2024", type: "movie", movie: { ids: { imdb: "tt0133093" } } }];
assert.deepEqual(json(parseHistory(JSON.stringify(movies))), { films: ["tt1375666"], shows: {}, lookup: [], skipped: 1 });
assert.deepEqual(json(parseHistory(JSON.stringify(shows))).shows, { tt0903747: ["1:1", "1:2"] });
assert.deepEqual(json(parseHistory(JSON.stringify(history))), { films: ["tt0816692"], shows: { tt0903747: ["2:1"] }, lookup: [], skipped: 0 });
assert.deepEqual(json(parseHistory(JSON.stringify(watchlist))).films, []);
console.log("PASS Trakt's watched films, shows and history are read; its watchlist isn't");

// Simkl: completed films only, and the episodes it lists as watched
const simkl = {
  movies: [{ status: "completed", movie: { ids: { imdb: "tt0110912" } } }, { status: "plantowatch", movie: { ids: { imdb: "tt0068646" } } }],
  shows: [{ status: "watching", show: { ids: { imdb: "tt0944947" } }, seasons: [{ number: 1, episodes: [{ number: 1 }, { number: 2, watched: false }] }] }],
};
assert.deepEqual(json(parseHistory(JSON.stringify(simkl))), { films: ["tt0110912"], shows: { tt0944947: ["1:1"] }, lookup: [], skipped: 1 });
assert.deepEqual(json(parseHistory("﻿SIMKL_ID,Title,Type,Year,IMDB\n1,Heat,movie,1995,tt0113277\n2,\"Lost, The\",tv,2004,tt0411008\n")).films, ["tt0113277"]);
console.log("PASS Simkl's completed films and watched episodes are read");

// Letterboxd: names and years, once each, quoted fields kept whole; a watchlist is turned down
const diary = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch\n2024-01-01,Parasite,2019,https://boxd.it/a,5,\n2024-02-01,Parasite,2019,https://boxd.it/a,5,Yes\n2024-03-01,"Crouching Tiger, Hidden Dragon",2000,https://boxd.it/b,4,\n';
assert.deepEqual(json(parseHistory(diary, "diary.csv")).lookup, [{ name: "Parasite", year: 2019 }, { name: "Crouching Tiger, Hidden Dragon", year: 2000 }]);
assert.throws(() => parseHistory(diary, "watchlist.csv"), /watchlist/);
// A short row (a line cut off after its first column) is skipped, not the end of the import
assert.deepEqual(json(parseHistory("Title,Type,IMDB\nInception,movie,tt1375666\nThe Matrix\n", "simkl.csv")), { films: ["tt1375666"], shows: {}, lookup: [], skipped: 1 });
assert.throws(() => parseHistory("a,b\n1,2\n"), /doesn't know this file/);
console.log("PASS Letterboxd's diary is read once per film; its watchlist and unknown files are turned down");

// Importing: Letterboxd films found on Cinemeta by name and year (a year apart allowed), kept per viewer
const letterboxd = "Date,Name,Year,Letterboxd URI\n2024,Parasite,2019,u\n2024,Amélie,2002,u\n2024,Nope,1999,u\n2024,Not A Film,2020,u\n";
await importHistory.files([file("watched.csv", letterboxd), file("watched-movies.json", JSON.stringify(movies)), file("watched-shows.json", JSON.stringify(shows))]);
assert.deepEqual(json(importHistory.load()), { films: ["tt6751668", "tt0211915", "tt1375666"], shows: { tt0903747: ["1:1", "1:2"] } });
assert.match(importHistory.note, /Added 5 new\. 3 couldn't be matched/);
await importHistory.files([file("watched-shows.json", JSON.stringify(shows))]);
assert.match(importHistory.note, /Added 0 new/);
await importHistory.files([file("broken.json", "[{")]);
assert.match(importHistory.note, /isn't a whole export/);
assert.equal(importHistory.load().films.length, 3, "a bad file changes nothing");
viewer = "v2";
assert.equal(importHistory.seen("tt1375666"), null, "another viewer's import isn't theirs");
viewer = "v1";
console.log("PASS imports are matched, merged without repeats, and kept for this viewer only");

// Opening a title marks what was imported, with no Trakt or Simkl signed in, adding only
const ep = (n, watched = false) => ({ id: `tt0903747:1:${n}`, season: 1, episode: n, watched });
metaState = { metaItem: { content: { type: "Ready", content: { id: "tt0903747", type: "series", videos: [ep(1, true), ep(2), ep(3)] } } }, libraryItem: null };
ctx.location.hash = "#/detail/series/tt0903747/tt0903747%3A1%3A1";
await tracking.ensure();
assert.deepEqual(json(dispatched), [{ action: "MarkVideoAsWatched", args: [ep(2), true] }]);
dispatched = [];
metaState = { metaItem: { content: { type: "Ready", content: { id: "tt1375666", type: "movie", videos: [] } } }, libraryItem: { state: { timesWatched: 0 } } };
ctx.location.hash = "#/detail/movie/tt1375666/tt1375666";
await tracking.ensure();
assert.deepEqual(json(dispatched), [{ action: "MarkAsWatched", args: true }]);
dispatched = [];
metaState = { metaItem: { content: { type: "Ready", content: { id: "tt0068646", type: "movie", videos: [] } } }, libraryItem: null };
ctx.location.hash = "#/detail/movie/tt0068646/tt0068646";
await tracking.ensure();
assert.deepEqual(dispatched, [], "a title not imported is left alone");
console.log("PASS opening an imported title marks it watched, and only what was imported");

importHistory.clear();
assert.deepEqual(json(importHistory.load()), { films: [], shows: {} });
console.log("PASS Forget clears this viewer's import");
