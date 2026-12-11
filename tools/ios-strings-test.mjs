// node tools/ios-strings-test.mjs: the iPhone app's own text (ios/Dxbi/*.lproj) is there in every language
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const app = join(root, "ios", "Dxbi");
const LANGS = ["es", "fr", "de", "pt-BR", "it"];

// "key" = "value"; lines, with \" \\ \n escapes, as Xcode reads them
function readStrings(file) {
  const out = new Map();
  const unescape = (s) => s.replace(/\\(["\\n])/g, (_, c) => (c === "n" ? "\n" : c));
  for (const [line, n] of readFileSync(file, "utf8").split("\n").map((l, i) => [l.trim(), i + 1])) {
    if (!line || line.startsWith("//") || line.startsWith("/*")) continue;
    const m = line.match(/^"((?:[^"\\]|\\.)*)"\s*=\s*"((?:[^"\\]|\\.)*)";$/);
    assert.ok(m, `${file}:${n} is a "key" = "value"; line`);
    assert.ok(!out.has(unescape(m[1])), `${file}:${n} repeats ${m[1]}`);
    out.set(unescape(m[1]), unescape(m[2]));
  }
  return out;
}
// %@, %lld, %1$@…; the order can change between languages, the set can't
const specifiers = (s) => (s.match(/%(?:\d+\$)?(?:lld|ld|d|@|lf|f|%)/g) || []).map((x) => x.replace(/\d+\$/, "")).sort().join(" ");
// The top-level keys of a .stringsdict
const pluralKeys = (file) => [...readFileSync(file, "utf8").matchAll(/^\t<key>(.+)<\/key>$/gm)].map((m) => m[1].replace(/&amp;/g, "&")).sort();

const en = readStrings(join(app, "en.lproj", "Localizable.strings"));
assert.ok(en.size > 100, "the English table has the app's text");
for (const [key, value] of en) assert.equal(specifiers(value), specifiers(key), `en: ${key}`);
const enPlurals = pluralKeys(join(app, "en.lproj", "Localizable.stringsdict"));
for (const lang of LANGS) {
  const table = readStrings(join(app, `${lang}.lproj`, "Localizable.strings"));
  for (const [key] of en) {
    assert.ok(table.has(key), `${lang} has ${JSON.stringify(key)}`);
    assert.equal(specifiers(table.get(key)), specifiers(key), `${lang}: the same placeholders in ${JSON.stringify(key)}`);
  }
  for (const key of table.keys()) assert.ok(en.has(key), `${lang}: ${JSON.stringify(key)} isn't in English`);
  assert.deepEqual(pluralKeys(join(app, `${lang}.lproj`, "Localizable.stringsdict")), enPlurals, `${lang} has the plural forms`);
  for (const key of enPlurals) assert.ok(en.has(key), `the plural ${key} has a plain line too`);
}
console.log(`PASS ${en.size} keys in en and ${LANGS.join(", ")}, with the same placeholders`);

// A Swift string literal from i (its opening quote): its text with \(…) as a marker, and where it ends
function readLiteral(src, i) {
  let text = "", holes = 0;
  for (i++; i < src.length; i++) {
    const c = src[i];
    if (c === '"') return { text, holes, end: i + 1 };
    if (c !== "\\") { text += c; continue; }
    const next = src[++i];
    if (next !== "(") { text += next === "n" ? "\n" : next; continue; }
    let depth = 1;
    for (i++; depth > 0; i++) {
      if (src[i] === '"') i = readLiteral(src, i).end - 1;
      else if (src[i] === "(") depth++;
      else if (src[i] === ")") depth--;
    }
    i--;
    text += "\u0000";
    holes++;
  }
  throw new Error("unterminated string");
}
// The literals a call's first argument shows: Text("A"), Text(x ? "A" : ("B")), not Text(o.string("key")),
// Text(type == "movie" ? …) or Text(verbatim: "…")
function firstArgLiterals(src, i) {
  if (/^\s*verbatim:/.test(src.slice(i, i + 20))) return [];
  const found = [], closers = [];
  let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"') {
      const lit = readLiteral(src, i);
      if (depth === 0 && !/[=!]=\s*$/.test(src.slice(i - 4, i))) found.push(lit);
      i = lit.end - 1;
    } else if (c === "(" || c === "[" || c === "{") {
      // a bare ( only groups; a call's ( or a closure's { holds what something else shows
      const grouping = c === "(" && !/[\w)\]]$/.test(src.slice(0, i).trimEnd().slice(-1));
      closers.push(grouping);
      if (!grouping) depth++;
    } else if (c === ")" || c === "]" || c === "}") {
      if (!closers.length) break;
      if (!closers.pop()) depth--;
    } else if (c === "," && !closers.length) break;
  }
  return found;
}
const swiftFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? swiftFiles(join(dir, e.name)) : e.name.endsWith(".swift") ? [join(dir, e.name)] : []));
// SwiftUI looks these up as LocalizedStringKey; String(localized:) the same way
const CALL = /\b(?:Text|Button|Label|Toggle|Section|Picker|TextField|SecureField|Link|ContentUnavailableView|Tab|navigationTitle|accessibilityLabel|alert)\(|String\(localized: /g;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const keyPatterns = [...en.keys()];
const missing = [];
let checked = 0;
for (const file of swiftFiles(app)) {
  const src = readFileSync(file, "utf8").replace(/^\s*\/\/.*$/gm, "");
  for (const m of src.matchAll(CALL)) {
    for (const lit of firstArgLiterals(src, m.index + m[0].length)) {
      if (!/[A-Za-z]/.test(lit.text.replace(/\u0000/g, "")) || lit.text.includes("://")) continue;
      checked++;
      // An interpolated key escapes its own % as %%, and each \(…) becomes one placeholder
      const body = lit.holes ? lit.text.replace(/%/g, "%%") : lit.text;
      const re = new RegExp(`^${body.split("\u0000").map(escapeRe).join("%(?:\\d+\\$)?(?:lld|ld|d|@|lf|f)")}$`);
      if (!keyPatterns.some((k) => re.test(k))) missing.push(`${file.slice(root.length + 1)}: ${JSON.stringify(body.replace(/\u0000/g, "\\(…)"))}`);
    }
  }
}
assert.ok(checked > 150, `found the app's text in the Swift files (${checked})`);
assert.deepEqual(missing, [], "every Text/Button/String(localized:) literal has a key in en.lproj/Localizable.strings");
console.log(`PASS ${checked} Swift literals all have a key`);

// iOS only offers the languages the app says it has
const project = readFileSync(join(root, "ios", "project.yml"), "utf8");
for (const lang of ["en", ...LANGS]) assert.ok(existsSync(join(app, `${lang}.lproj`)) && project.includes(`- ${lang}\n`), `project.yml lists ${lang}`);
console.log("PASS project.yml lists every language");
