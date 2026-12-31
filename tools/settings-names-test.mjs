// node tools/settings-names-test.mjs: a setting has the same name on desktop, TV, Android phone and
// iPhone, in every language (capitals aside: iPhone titles have their own)
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// [desktop and TV (plugin/), Android phone (strings.xml), iPhone (Localizable.strings)]; null: not there
const NAMES = [
  ["Hank settings", "hank_settings", "Hank Settings"],
  ["Customise Home", "customise_home", "Customise Home"],
  ["Tracking", "tracking", "Tracking"],
  ["Debrid accounts", "debrid_accounts", "Debrid Accounts"],
  ["Your stats", "your_stats", "Your Stats"],
  ["Report a problem", "report_problem", "Report a Problem"],
  ["Who's watching?", "whos_watching", null],
  ["Streaming server", "streaming_server", "Streaming server"],
  // these are Stremio's own settings: its words, so they match its page on desktop and TV
  [null, "player", "Player"],
  [null, "play_videos_in", "Play in external player"],
  [null, "audio_language", "Default Audio Track"],
  [null, "subtitle_language", "Default Subtitles Language"],
  // the same groups as Hank's own list
  ["Player", "settings_group_player", null],
  ["Browsing & library", "settings_group_browsing", null],
  // downloads
  ["Quality", "quality", null],
  ["Ask each time", "ask_each_time", null],
  ["Delete watched downloads", "auto_delete", null],
  ["Never: I'll delete them", "never", null],
  ["As soon as I finish one", "auto_delete_finished", null],
  ["A day after I finish one", "auto_delete_day", null],
  ["Download folder", "where_downloads_go", null],
];
const LANGS = ["en", "es", "fr", "de", "pt-BR", "it"];

const plugin = readFileSync(join(root, "plugin", readdirSync(join(root, "plugin")).find((f) => f.startsWith("740-"))), "utf8");
const desktop = (name, i) => {
  if (i === 0) return name;
  const line = plugin.split("\n").find((l) => l.trim().startsWith(`${JSON.stringify(name)}: [`));
  assert.ok(line, `${name} is translated in plugin/740`);
  return JSON.parse(line.slice(line.indexOf("[", line.indexOf('": ')), line.lastIndexOf("]") + 1))[i - 1];
};
const android = (key, lang) => {
  const dir = lang === "en" ? "values" : `values-${lang.replace("-", "-r")}`;
  const m = readFileSync(join(root, "tv/app/src/mobile/res", dir, "strings.xml"), "utf8").match(new RegExp(`<string name="${key}">(.*?)</string>`));
  assert.ok(m, `${dir} has ${key}`);
  return m[1].replace(/\\'/g, "'").replace(/&amp;/g, "&");
};
const iphone = (key, lang) => {
  const line = readFileSync(join(root, "ios/Dxbi", `${lang}.lproj`, "Localizable.strings"), "utf8").split("\n").find((l) => l.startsWith(`"${key}" = "`));
  assert.ok(line, `${lang}.lproj has ${key}`);
  return line.slice(line.indexOf('" = "') + 5, line.lastIndexOf('";'));
};

const wrong = [];
for (const [d, a, i] of NAMES) LANGS.forEach((lang, n) => {
  const names = [d && desktop(d, n), a && android(a, lang), i && iphone(i, lang)].filter(Boolean);
  if (new Set(names.map((x) => x.toLowerCase().replace(/’/g, "'"))).size > 1) wrong.push(`${lang}: ${names.join(" | ")}`);
});
assert.deepEqual(wrong, [], "one name for each setting");
console.log(`PASS ${NAMES.length} settings have one name in ${LANGS.join(", ")}`);
