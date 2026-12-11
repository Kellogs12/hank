// node tools/translations-test.mjs: Hank's own text in Stremio's interface language (t() and its table)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "dxbi.plugin.js"), "utf8");
// dx.bi TV's own screens use the same table, through the plugin's __dxbi.t
const tvSource = readFileSync(join(root, "tv/app/src/main/assets/dxbi-tv.js"), "utf8");
const i18nStart = source.indexOf("  const UI_LANGS =");
const i18nEnd = source.indexOf("  // Stremio Web can drop window.core");
const tableStart = source.indexOf("  function translations() {");
const tableEnd = source.indexOf("\n  }\n", tableStart) + 5;
assert.ok(i18nStart > 0 && i18nEnd > i18nStart, "t() found");
assert.ok(tableStart > 0 && tableEnd > tableStart, "translations() found");
const LANGS = ["es", "fr", "de", "pt", "it"];

// t() as a page with this Stremio profile would run it
const load = (interfaceLanguage) => vm.runInNewContext(`${source.slice(i18nStart, i18nEnd)}\n${source.slice(tableStart, tableEnd)}\n({ t, translations, uiLanguage })`, {
  localStorage: { getItem: (k) => (k === "profile" && interfaceLanguage !== undefined ? JSON.stringify({ settings: { interfaceLanguage } }) : null) },
});

// 1. Falls back to English and fills placeholders
{
  const { t } = load("eng");
  assert.equal(t("Back to browsing"), "Back to browsing");
  assert.equal(t("Not in the table, {who}", { who: "Ana" }), "Not in the table, Ana");
  assert.equal(t("{name} joined", { name: "Ana" }), "Ana joined");
  assert.equal(t("{name} joined", {}), "{name} joined", "a missing value leaves its placeholder");
  assert.equal(load(undefined).t("Play"), "Play", "no saved profile: English");
  const fr = load("fr-FR").t;
  assert.equal(fr("{name} joined", { name: "Ana" }), "Ana a rejoint");
  assert.equal(fr("Not in the table"), "Not in the table", "anything untranslated stays English");
  assert.equal(fr("{name} joined", { name: "{n} $& $1" }), "{n} $& $1 a rejoint", "values go in as they are");
}
console.log("PASS t() falls back to English and fills placeholders");

// Stremio saves "es-ES" now and three-letter codes on older profiles (stremio-web's interfaceLanguages.json)
{
  const { uiLanguage } = load("eng");
  const cases = { "es-ES": "es", spa: "es", "fr-FR": "fr", fre: "fr", fra: "fr", "de-DE": "de", deu: "de", ger: "de",
    "pt-BR": "pt", "pt-PT": "pt", por: "pt", "it-IT": "it", ita: "it", "en-US": null, eng: null, "ja-JP": null, "": null };
  for (const [code, lang] of Object.entries(cases)) assert.equal(uiLanguage(code), lang ? LANGS.indexOf(lang) : -1, code);
  assert.equal(load("deu").t("Watch party"), "Watchparty");
  assert.equal(load("pt-BR").t("My List"), "Minha lista");
}
console.log("PASS Stremio's language codes, old and new");

// 2. Every language has every key, with the key's placeholders
const table = load("eng").translations();
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
for (const [key, list] of Object.entries(table)) {
  assert.ok(Array.isArray(list) && list.length === LANGS.length, `${key}: one translation per language`);
  list.forEach((text, i) => {
    assert.ok(typeof text === "string" && text.trim(), `${key}: ${LANGS[i]} is empty`);
    assert.equal(placeholders(text), placeholders(key), `${key}: ${LANGS[i]} placeholders`);
  });
}
console.log(`PASS ${Object.keys(table).length} strings in ${LANGS.length} languages keep their placeholders`);

// 3. No key that the code no longer uses (the English text stays in the code as a string)
const code = source.slice(0, tableStart) + source.slice(tableEnd) + "\n" + tvSource;
assert.match(source, /\n\s+t,\n/, "the plugin's api hands out t");
assert.match(tvSource, /const t = \(text, vars\) => \(window\.__dxbi && window\.__dxbi\.t \? window\.__dxbi\.t\(text, vars\)/, "dxbi-tv.js uses the plugin's t");
const unused = Object.keys(table).filter((key) => !code.includes(JSON.stringify(key)));
assert.deepEqual(unused, [], "translated but no longer in the code");
console.log("PASS every translated string is still in the code");

// Every t("…") in the code is translated. (Strings a ternary compares, like seg.type === "credits", aren't keys.)
function argEnd(text, i) {
  for (let depth = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === "`") {
      for (i++; text[i] !== c; i++) if (text[i] === "\\") i++;
    } else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) { if (!depth--) return i; }
    else if (c === "," && !depth) return i;
  }
  return i;
}
const callEnd = (text, i) => { for (i = argEnd(text, i); text[i] === ","; ) i = argEnd(text, i + 1); return i; };
const untranslated = new Set();
let calls = 0;
for (const m of code.matchAll(/(?<![\w.$])t\(/g)) {
  if (code.slice(m.index - 9, m.index) === "function ") continue;
  calls++;
  const arg = code.slice(m.index + 2, argEnd(code, m.index + 2));
  for (const s of arg.matchAll(/(===\s*|!==\s*)?"((?:[^"\\]|\\.)*)"(\s*[!=]==)?/g)) {
    if (s[1] || s[3] || !s[2]) continue;
    const key = JSON.parse(`"${s[2]}"`);
    if (!table[key]) untranslated.add(key);
  }
}
assert.ok(calls > 300, `only ${calls} t() calls found`);
assert.deepEqual([...untranslated], [], "t() strings with no translation");
console.log(`PASS all ${calls} t() calls are translated`);

// 4. Translated text going into HTML is escaped: in a template, t() only ever sits inside esc()
function templateExpressions(text) {
  const out = [];
  for (let i = text.indexOf("${"); i >= 0; i = text.indexOf("${", i + 2)) {
    let depth = 0, j = i + 2;
    for (; j < text.length; j++) {
      const c = text[j];
      if (c === '"' || c === "'") { for (j++; text[j] !== c; j++) if (text[j] === "\\") j++; }
      else if (c === "`") { for (j++; text[j] !== "`"; j++) if (text[j] === "\\") j++; else if (text[j] === "$" && text[j + 1] === "{") { let d = 0; for (j += 2; text[j] !== "}" || d; j++) d += text[j] === "{" ? 1 : text[j] === "}" ? -1 : 0; } }
      else if (c === "{") depth++;
      else if (c === "}") { if (!depth--) break; }
    }
    out.push(text.slice(i + 2, j));
  }
  return out;
}
// (the stream stats panel's row(), the library's btn() and withLink(), and Downloads' select() escape their text themselves)
assert.ok(code.includes("const row = (label, value, note) => (value ? `<div class=\"dxs-row\"><span>${esc(t(label))}</span><b>${esc(value)}${note ? `<small>${esc(note)}</small>`"), "row() escapes");
assert.ok(code.includes("const btn = (act, label, on = false, extra = \"\") => `<button class=\"dxl-opt${on ? \" is-on\" : \"\"}\" data-f=\"${act}\"${extra}>${esc(label)}</button>`;"), "btn() escapes");
assert.ok(code.includes("const withLink = (text, html) => esc(text).replace(\"\\u0001\", html);"), "withLink() escapes");
assert.ok(code.includes("`<option value=\"${esc(v)}\"${String(p[key]) === String(v) ? \" selected\" : \"\"}>${esc(l)}</option>`"), "select() escapes");
const stripEsc = (expr) => {
  let out = "";
  for (let i = 0; i < expr.length; i++) {
    const helper = ["esc(", "row(", "btn(", "withLink(", "select("].find((h) => expr.startsWith(h, i) && !/[\w.$]/.test(expr[i - 1] || ""));
    if (helper) { i = callEnd(expr, i + helper.length); continue; }
    if (expr[i] === "`") { for (i++; expr[i] !== "`"; i++) if (expr[i] === "\\") i++; continue; }
    out += expr[i];
  }
  return out;
};
const unescaped = templateExpressions(code).filter((expr) => /(?<![\w.$])t\(/.test(stripEsc(expr)));
assert.deepEqual(unescaped, [], "t() in a template without esc()");
assert.doesNotMatch(code, /(?:innerHTML\s*=|insertAdjacentHTML\([^,]+,)\s*t\(/, "t() straight into HTML");
console.log("PASS translated text in HTML goes through esc()");
