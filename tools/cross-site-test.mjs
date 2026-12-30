// Build app/ first, then: node tools/cross-site-test.mjs
// Which answers from other sites the desktop page may read (app/src/core/CrossSite.ts).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { readableHeaders } = createRequire(import.meta.url)("../app/dist/core/pageFilters.js");
const HOME = "https://web.stremio.com";
const read = (headers, method = "GET") => readableHeaders(method, headers, HOME);

for (const ok of ["*", HOME]) assert.deepEqual(read({ "access-control-allow-origin": [ok] }), {}, "a site that allows it keeps its own answer");
const other = read({ "Access-Control-Allow-Origin": ["https://other.example"], "ACCESS-CONTROL-ALLOW-CREDENTIALS": ["true"], ETag: ["1"] }).responseHeaders;
assert.deepEqual(other["Access-Control-Allow-Origin"], ["*"]);
assert.ok(!Object.keys(other).some((k) => /credentials/i.test(k)), "never with the site's cookies");
assert.deepEqual(other.ETag, ["1"], "other headers stay");
const asked = read({}, "OPTIONS");
assert.match(asked.statusLine, / 204 /);
assert.match(asked.responseHeaders["Access-Control-Allow-Headers"][0], /Authorization/, "debrid keys go in a header * doesn't cover");
assert.deepEqual(read({ "access-control-allow-origin": [HOME], "access-control-allow-headers": ["authorization"] }, "OPTIONS"), {});
console.log("PASS other sites are readable without cookies, and sites with their own rules keep them");
