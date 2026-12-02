// Release notes in the update popup: Markdown shows, raw HTML doesn't run (the page reaches native bridges).
// Build app/ first:  node tools/update-notes-test.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import Module from "node:module";

const require = createRequire(import.meta.url);
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request.endsWith("utils/templateCache")) return { __esModule: true, default: { load: () => "<div>{{ releaseNotes }}</div> {{ currentVersion }}" } };
  return load.call(this, request, ...rest);
};
const { getUpdateModalTemplate } = require("../app/dist/components/update-modal/updateModal.js");
const html = await getUpdateModalTemplate("1", "2", "Fixed `<video>` & $' money\n\n<img src=x onerror=alert(1)>\n\n> quoted\n\n[run](javascript:alert(1)) [docs](https://github.com/Kellogs12/hank)");
assert.ok(!/<img/.test(html), "raw HTML is shown as text");
assert.ok(html.includes("<code>&lt;video&gt;</code>"), "code spans stay readable");
assert.ok(html.includes("$&#39;") || html.includes("$'"), "a $ in the notes doesn't splice the template");
assert.ok(/<blockquote>/.test(html), "Markdown quotes still work");
assert.ok(!/javascript:/i.test(html), "a javascript: link is shown as text");
assert.ok(html.includes('<a href="https://github.com/Kellogs12/hank">docs</a>'), "web links still work");
console.log("PASS release notes show as Markdown, never as live HTML");
