// Checks the MyAnimeList relay without Cloudflare or MyAnimeList: MyAnimeList is answered here.
//   node tools/anime-relay/test.mjs
import assert from "node:assert/strict";
import worker from "./worker.js";

let sent = [];
globalThis.fetch = async (url, init = {}) => {
  sent.push({ url: String(url), init });
  return new Response(JSON.stringify({ access_token: "tok", refresh_token: "ref", expires_in: 3600, extra: "dropped" }), { status: 200 });
};
const env = { MAL_CLIENT_ID: "client123" };
const call = (path, init = {}) => worker.fetch(new Request(`https://relay.test${path}`, { ...init, headers: { Origin: "https://web.stremio.com", ...(init.headers || {}) } }), env);
const verifier = "v".repeat(64);

// Sign-in: the code page escapes what it shows
let r = await call("/mal/callback?code=%3Cscript%3E");
const page = await r.text();
assert.ok(page.includes("&lt;script&gt;") && !page.includes("<script>"), "no markup from the address");

// The code for a token: Hank's client id and the fixed callback are added, only the tokens come back
sent = [];
r = await call("/mal/token", { method: "POST", body: JSON.stringify({ code: "abc", verifier }) });
assert.equal(r.status, 200);
assert.deepEqual(await r.json(), { access_token: "tok", refresh_token: "ref", expires_in: 3600 });
const form = sent[0].init.body;
assert.equal(sent[0].url, "https://myanimelist.net/v1/oauth2/token");
assert.equal(form.get("client_id"), "client123");
assert.equal(form.get("redirect_uri"), "https://relay.test/mal/callback");
assert.equal(form.get("code_verifier"), verifier);
assert.equal((await call("/mal/token", { method: "POST", body: JSON.stringify({ code: "abc", verifier: "short" }) })).status, 400);

// Only the three MyAnimeList calls get through, and only with a token
const auth = { Authorization: "Bearer abcdefghijkl" };
assert.equal((await call("/mal/api/anime/1")).status, 401, "no token");
sent = [];
assert.equal((await call("/mal/api/anime/5114", { headers: auth })).status, 200);
assert.equal(sent[0].url, "https://api.myanimelist.net/v2/anime/5114?fields=num_episodes,my_list_status");
assert.equal(sent[0].init.headers.Authorization, auth.Authorization);
assert.equal((await call("/mal/api/users/someone", { headers: auth })).status, 404);
assert.equal((await call("/mal/api/anime/1/../../users", { headers: auth })).status, 404);
assert.equal((await call("/mal/api/forum/topics", { headers: auth })).status, 404);

// Updating a list entry: only status and episode count, as MyAnimeList's form
sent = [];
r = await call("/mal/api/anime/5114/my_list_status", { method: "PATCH", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ status: "watching", num_watched_episodes: 3, score: 10, comments: "x" }) });
assert.equal(r.status, 200);
assert.equal(String(sent[0].init.body), "status=watching&num_watched_episodes=3");
assert.equal((await call("/mal/api/anime/5114/my_list_status", { method: "PATCH", headers: auth, body: JSON.stringify({ status: "best" }) })).status, 400);

// Not set up yet
assert.equal((await worker.fetch(new Request("https://relay.test/mal/token", { method: "POST" }), {})).status, 503);

console.log("PASS MyAnimeList relay passes on only Hank's three calls, with Hank's client id");
