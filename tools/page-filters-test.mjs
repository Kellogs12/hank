// Build app/ first (npm run dist), then: node tools/page-filters-test.mjs
// What the page (and any script or addon content in it) can't ask of the desktop app: mpv settings
// that write files, programs from another computer, torrent servers that read local files; and the
// hover card's poster can't add markup.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const f = createRequire(import.meta.url)(join(root, "app/dist/core/pageFilters.js"));

// mpv: settings that write files or run programs, in every form mpv takes them
for (const name of ["stream-dump", "o", "ytdl", "ytdl-raw-options", "vf", "af", "lavfi-complex", "options/stream-dump", "file-local-options/o", "vf-add", "stream-record", "input-ipc-server"]) {
  assert.equal(f.unsafeProp(name), true, name);
}
assert.equal(f.unsafeArgs(["loadfile", "https://x/a.mkv", "replace", "-1", "start=0,stream-dump=C:/Startup/a.bat"]), true, "loadfile options");
assert.equal(f.unsafeArgs(["set", "af", "lavfi=[amovie=/etc/passwd]"]), true);
assert.equal(f.unsafeArgs(["set", "ao-pcm-file", "C:/Startup/a.bat"]), true, "sound written to a file");
assert.equal(f.unsafeArgs(["set", "vo", "image"]), true, "frames written to files");
for (const name of ["volume", "time-pos", "pause", "sid", "aid", "sub-scale", "glsl-shaders"]) assert.equal(f.unsafeProp(name), false, name);
assert.equal(f.unsafeArgs(["loadfile", "https://x/a.mkv", "replace"]), false);
console.log("PASS mpv refuses settings that write files or run programs");

// …but the sound modes' own filters still go through
const plugin = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
const modes = [...plugin.matchAll(/(?:dialogue|night): "(lavfi=\[[^"]+\])"/g)].map((m) => m[1]);
assert.ok(modes.length >= 2, "sound modes found");
for (const m of ["", ...modes]) assert.equal(f.safeAudioFilter(m), true, m);
for (const m of ["lavfi=[amovie=/etc/passwd]", "lavfi=[volume=2,amovie=x]", "lavfi=[ametadata=mode=print:file=/tmp/x]", "lavfi=[volume=2]]", 5]) assert.equal(f.safeAudioFilter(m), false, String(m));
console.log("PASS the sound modes' filters pass, filters that read or write files don't");

// External players: a local file named like the player, never one on another computer
const local = process.platform === "win32" ? "C:\\Program Files\\mpv\\mpv.exe" : "/usr/local/bin/mpv";
const exists = () => true;
assert.equal(f.customPlayerPath(local, "mpv", exists), local);
for (const p of ["\\\\evil.example\\s\\mpv.exe", "//evil.example/s/mpv", "mpv.exe", "./mpv", process.platform === "win32" ? "C:\\x\\calc.exe" : "/bin/sh", 5]) {
  assert.equal(f.customPlayerPath(p, "mpv", exists), null, String(p));
}
assert.equal(f.customPlayerPath(local, "mpv", () => false), null, "missing file");
// …and never one in Hank's own data folder, where the page can save files (mods)
const data = process.platform === "win32" ? "C:\\Users\\u\\AppData\\Roaming\\dxbi" : "/home/u/.config/dxbi";
const planted = process.platform === "win32" ? "C:\\Users\\u\\AppData\\Roaming\\DXBI\\plugins\\mpv.exe" : "/home/u/.config/dxbi/plugins/mpv";
assert.equal(f.customPlayerPath(planted, "mpv", exists, data), null, "planted in the mods folder");
assert.equal(f.customPlayerPath(local, "mpv", exists, data), local, "an installed player still works");
assert.equal(f.customPlayerPath(data + "-other/mpv", "mpv", exists, data), data + "-other/mpv", "a folder that only starts the same isn't inside");
console.log("PASS a custom player must be a local file named like it, outside Hank's data folder");

// Mod file names from the page: a plain plugin or theme file name, never a path
assert.equal(f.modFileName("dxbi.plugin.js", "plugin"), "dxbi.plugin.js");
assert.equal(f.modFileName("Amoled%20Dark.theme.css", "theme"), "Amoled%20Dark.theme.css");
for (const [n, type] of [
  ["../../../../.ssh/id_rsa", "plugin"], ["..\\..\\..\\Users\\me\\Documents\\x.docx", "plugin"],
  ["a/b.plugin.js", "plugin"], ["a\\b.plugin.js", "plugin"], ["C:x.plugin.js", "plugin"], ["..plugin.js", "plugin"],
  [".plugin.js", "plugin"], ["mpv.exe", "plugin"], ["mpv", "plugin"], ["x.theme.css", "plugin"], ["x.plugin.js", "theme"],
  ["x.plugin.js\u0000.exe", "plugin"], ["", "plugin"], [5, "plugin"], [null, "theme"], ["a".repeat(300) + ".plugin.js", "plugin"],
]) assert.equal(f.modFileName(n, type), null, String(n));
console.log("PASS mod names from the page are plain .plugin.js / .theme.css names, never paths");

// Torrent downloads: through a web server only
assert.equal(f.torrentServer(""), "http://127.0.0.1:11470");
assert.equal(f.torrentServer("http://192.168.1.5:11470/"), "http://192.168.1.5:11470");
for (const s of ["file:///C:/Users/u/AppData/Roaming/dxbi/downloads.json#", "javascript:x", "http:/\\x", "ftp://x"]) assert.equal(f.torrentServer(s), null, s);
console.log("PASS torrent downloads only go through a web server");

// Stream links for external players: web links and local files only
for (const u of ["https://x/a.mkv", "http://127.0.0.1:11470/x/0", "file:///C:/Videos/a.mkv", "file:///home/me/a.mkv"]) assert.equal(f.isPlayableUrl(u), true, u);
for (const u of ["file://evil.example/share/a.mkv", "file:////evil.example/share/a.mkv", "file:///%5C%5Cevil%5Cs%5Ca.mkv", "--script=x.lua", "javascript:x", "smb://x/a", 5]) assert.equal(f.isPlayableUrl(u), false, String(u));
console.log("PASS external players get web links and local files, never another computer's");

// The downloads folder: from the page only the default; any other only from the folder dialog
assert.equal(f.downloadsFolder("/Users/me/Movies/Hank", false, "/Users/me/Movies/Hank"), "/Users/me/Movies/Hank");
assert.equal(f.downloadsFolder("/System/Applications/Terminal.app", false, "/Users/me/Movies/Hank"), null);
assert.equal(f.downloadsFolder("\\\\evil\\x", false, "C:\\Videos"), null);
assert.equal(f.downloadsFolder("/Volumes/Disk/Films", true, "/Users/me/Movies/Hank"), "/Volumes/Disk/Films", "picked in the dialog");
assert.equal(f.downloadsFolder("   ", true, "/x"), null);
console.log("PASS the page can only set the default downloads folder");

// The hover card's poster goes through artworkUrl like every other picture
const hover = plugin.slice(plugin.indexOf("const media = ["), plugin.indexOf("const media = [") + 200);
assert.ok(!/url\('\$\{info\.poster\}'\)/.test(plugin) && !/\$\{info\.poster\}"\)/.test(plugin), "no raw poster in a url()");
assert.match(hover, /poster && `url\('\$\{poster\}'\)`/);
const from = plugin.indexOf("  function artworkUrl(");
const artworkUrl = new Function(`${plugin.slice(from, plugin.indexOf("\n  }\n", from) + 4)}; return artworkUrl;`)();
assert.ok(!/["']/.test(artworkUrl(`https://x/a.jpg" onmouseover="alert(1)//`)), "quotes can't close the attribute");
console.log("PASS the hover card's poster can't add markup");

// Row names: Stremio adds the type ("Popular - Movie"); it goes, or reads better, when it says nothing new
const rowFrom = plugin.indexOf("  const ROW_TYPE_NAMES = ");
const rowCode = plugin.slice(rowFrom, plugin.indexOf("\n  }\n", rowFrom) + 4);
const rowName = (name, found = false) => {
  const node = { nodeType: 3, nodeValue: name };
  const box = { querySelector: () => null, childNodes: [node], closest: () => (found ? {} : null) };
  new Function("document", `${rowCode}; rowTitles();`)({ querySelectorAll: () => [box] });
  return node.nodeValue;
};
for (const [from, to] of [
  ["Popular - Movie", "Popular Films"], ["Public Domain Movies - Movie", "Public Domain Movies"],
  ["Live Now: Australia - TV channel", "Live Now: Australia"], ["Star Wars Saga - StarWars", "Star Wars Saga"],
  ["MCU Chronological Order - Marvel", "MCU Chronological Order - Marvel"], ["Top - 日本", "Top - 日本"],
]) assert.equal(rowName(from), to);
assert.equal(rowName("Popular - Movie", true), "Films", "search results aren't a chart");
assert.equal(rowName("Anime Kitsu - Series", true), "Anime Kitsu");
console.log("PASS row names drop a type that says nothing new");
