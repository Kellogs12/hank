// node tools/home-rows-test.mjs: what the debrid cloud and Letterboxd Home rows read from those services' answers
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
const start = source.indexOf("  const VIDEO_FILE =");
const end = source.indexOf("  // Home rows of ours go after");
assert.ok(start > 0 && end > start, "home rows parsers found");
const { DEBRID_CLOUD, letterboxdFeed } = vm.runInNewContext(`${source.slice(start, end)}
  ({ DEBRID_CLOUD, letterboxdFeed })`, { URLSearchParams });
const plain = (x) => JSON.parse(JSON.stringify(x));

// Real-Debrid: video downloads with an https link, and finished torrents; nothing else
const rd = plain(DEBRID_CLOUD.realdebrid.read([
  [
    { filename: "Film.2023.1080p.mkv", download: "https://abc.download.real-debrid.com/d/X/Film.mkv", generated: "2026-12-01T10:00:00.000Z" },
    { filename: "notes.txt", download: "https://abc.download.real-debrid.com/d/Y/notes.txt" },
    { filename: "Bad.mkv", download: "javascript:alert(1)" },
  ],
  [
    { id: "T1", filename: "Show.S01.1080p", status: "downloaded", links: ["https://real-debrid.com/d/A"], added: "2026-12-05T10:00:00.000Z" },
    { id: "T2", filename: "Still.Going", status: "downloading", links: [] },
  ],
]));
assert.deepEqual(rd.map((x) => x.name), ["Film.2023.1080p.mkv", "Show.S01.1080p"]);
assert.equal(rd[0].url, "https://abc.download.real-debrid.com/d/X/Film.mkv");
assert.equal(rd[1].torrent, "T1");
assert.deepEqual(plain(DEBRID_CLOUD.realdebrid.read([null, { error: "bad_token" }])), []);
console.log("PASS Real-Debrid files: videos with https links and finished torrents only");

// A torrent picked: the biggest chosen video's link is unlocked
const calls = [];
const send = async (url, init) => {
  calls.push([url, init && init.body && String(init.body)]);
  if (url.includes("/torrents/info/")) return { files: [{ path: "/a.nfo", selected: 1, bytes: 5 }, { path: "/b.mkv", selected: 0, bytes: 900 }, { path: "/c.mkv", selected: 1, bytes: 800 }], links: ["https://real-debrid.com/d/NFO", "https://real-debrid.com/d/C"] };
  return { download: "https://x.download.real-debrid.com/d/C/c.mkv" };
};
assert.equal(await DEBRID_CLOUD.realdebrid.link({ torrent: "T1" }, "k", send), "https://x.download.real-debrid.com/d/C/c.mkv");
assert.equal(calls[1][1], `link=${encodeURIComponent("https://real-debrid.com/d/C")}`);
console.log("PASS Real-Debrid torrent plays its biggest chosen video");

// TorBox: each video file of a finished torrent
const tb = plain(DEBRID_CLOUD.torbox.read([{ success: true, data: [
  { id: 7, download_finished: true, created_at: "2026-12-02T00:00:00Z", files: [{ id: 0, name: "Pack/E01.mkv", short_name: "E01.mkv" }, { id: 1, name: "Pack/info.txt" }, { id: 2, name: "Pack/E02.mp4" }] },
  { id: 8, download_finished: false, files: [{ id: 0, name: "Half.mkv" }] },
] }]));
assert.deepEqual(tb.map((x) => [x.name, x.torrent, x.file]), [["E01.mkv", "7", "0"], ["E02.mp4", "7", "2"]]);
console.log("PASS TorBox files: videos of finished torrents only");

// Letterboxd's feed
const feed = `<?xml version="1.0"?><rss><channel>
<item><title>Am&#233;lie, 2001 - ★★★★</title><letterboxd:filmTitle>Am&#233;lie &amp; Co</letterboxd:filmTitle><letterboxd:filmYear>2001</letterboxd:filmYear><tmdb:movieId>194</tmdb:movieId>
<description><![CDATA[ <p><img src="https://a.ltrbxd.com/resized/film-poster/a.jpg?v=1&amp;k=2"/></p> ]]></description></item>
<item><letterboxd:filmTitle>Amélie again</letterboxd:filmTitle><tmdb:movieId>194</tmdb:movieId></item>
<item><title>A list</title><description>no film here</description></item>
<item><letterboxd:filmTitle><![CDATA[<script>x</script>]]></letterboxd:filmTitle><letterboxd:filmYear>20x1</letterboxd:filmYear><tmdb:movieId>55</tmdb:movieId><description><![CDATA[<img src="http://insecure/p.jpg"/>]]></description></item>
</channel></rss>`;
const films = plain(letterboxdFeed.parse(feed));
assert.deepEqual(films, [
  { tmdb: "194", name: "Amélie & Co", year: "2001", poster: "https://a.ltrbxd.com/resized/film-poster/a.jpg?v=1&k=2" },
  { tmdb: "55", name: "<script>x</script>", year: "", poster: "" }, // (escaped where it's shown, by myList.row)
]);
assert.deepEqual(plain(letterboxdFeed.parse("")), []);
console.log("PASS Letterboxd feed: films once each, lists skipped, https posters only");

const ids = letterboxdFeed.ids({ results: { bindings: [{ tmdb: { value: "194" }, imdb: { value: "tt0211915" } }, { tmdb: { value: "55" }, imdb: { value: "nope" } }] } });
assert.deepEqual(plain([...ids]), [["194", "tt0211915"]]);
assert.equal(letterboxdFeed.ids(null).size, 0);
const metas = [{ id: "tt1", name: "Dune", releaseInfo: "1984" }, { id: "tt2", name: "Dune: Part Two", releaseInfo: "2021" }, { id: "tt3", name: "Dune", releaseInfo: "2021" }];
assert.equal(letterboxdFeed.pick(metas, "Dune", "2021"), "tt3");
assert.equal(letterboxdFeed.pick(metas, "Dune", "1984"), "tt1");
assert.equal(letterboxdFeed.pick(metas, "Dune", "1999"), "");
assert.equal(letterboxdFeed.pick([{ id: "bad", name: "Dune" }], "Dune", ""), "");
console.log("PASS TMDB → IMDb from Wikidata, and Cinemeta's match by name and year");
