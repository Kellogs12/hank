// Build app/ first, then: node tools/mod-templates-test.mjs
// Text from mod files and the registry shows as text in the mod lists, never as HTML.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { getThemeItemTemplate } = require("../app/dist/components/theme-item/themeItem.js");
const { getPluginItemTemplate } = require("../app/dist/components/plugin-item/pluginItem.js");

const meta = { name: "<img src=x onerror=alert(1)>", description: "a $& b", author: '"x"', version: "1.0" };
for (const html of [getThemeItemTemplate("it's.theme.css", meta, false), getPluginItemTemplate("it's.plugin.js", meta, true)]) {
  assert.ok(!html.includes("<img"), "names are escaped");
  assert.ok(html.includes("a $&amp; b"), "a $& in the text stays as it is");
  assert.ok(!html.includes("it's"), "file names are escaped");
}
assert.ok(getThemeItemTemplate("a.theme.css", meta, false).includes('onclick="StremioEnhancedAPI.applyTheme(this.dataset.file)"'), "the theme's file name isn't pasted into script");
console.log("PASS mod names, descriptions and file names show as text");
