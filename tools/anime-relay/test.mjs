// Checks the MyAnimeList relay without Cloudflare or MyAnimeList: MyAnimeList is answered here.
//   node tools/anime-relay/test.mjs
import assert from "node:assert/strict";
import worker from "./worker.js";

let sent = [];
globalThis.fetch = async (url, init = {}) => {
  sent.push({ url: String(url), init });
  return new Response(JSON.stringify({ access_token: "tok", refresh_token: "ref", expires_in: 3600, extra: "dropped" }), { status: 200 });
};
const kv = { map: new Map(), ttl: 0,
  async put(k, v, o) { this.map.set(k, v); this.ttl = o.expirationTtl; }, async get(k) { return this.map.get(k) ?? null; }, async delete(k) { this.map.delete(k); } };
const env = { MAL_CLIENT_ID: "client123", ANILIST_CLIENT_ID: "58849", HANDOFF: kv };
const call = (path, init = {}) => worker.fetch(new Request(`https://relay.test${path}`, { ...init, headers: { Origin: "https://web.stremio.com", ...(init.headers || {}) } }), env);

// Signing in, AniList: a page that asks first, the sign-in, the token kept for Hank to pick up once
const id = "abcdefghijklmnop";
let r = await call(`/a/${id}`);
assert.match(await r.text(), /Only go on if this came from your own Hank screen/);
// no-referrer would make the browser send "Origin: null" on this page's form, and Sign in would do nothing
assert.equal(r.headers.get("Referrer-Policy"), "same-origin");
// going on is a POST from the relay's own page: a link or another site's form only shows the question again
const go = (path) => call(path, { method: "POST", headers: { Origin: "https://relay.test" } });
assert.match(await (await call(`/a/${id}?go=1`)).text(), /Only go on/, "a link can't skip the question");
assert.match(await (await call(`/a/${id}`, { method: "POST" })).text(), /Only go on/, "nor another site's form");
r = await go(`/a/${id}`);
assert.equal(r.status, 303);
const anilist = new URL(r.headers.get("Location"));
assert.equal(anilist.origin + anilist.pathname, "https://anilist.co/api/v2/oauth/authorize");
assert.equal(anilist.searchParams.get("client_id"), "58849");
assert.equal(anilist.searchParams.get("response_type"), "token");
const state = anilist.searchParams.get("state");
assert.ok(state && state.length >= 43, "a random state goes to AniList");
const cookie = r.headers.get("Set-Cookie").split(";")[0];
assert.match(r.headers.get("Set-Cookie"), /HttpOnly; SameSite=Lax/);
assert.equal((await call(`/handoff/${id}`)).status, 404, "nothing yet");
const done = (token, st) => new URLSearchParams({ token, state: st }).toString();
assert.equal((await call("/anilist/done", { method: "POST", body: done("x".repeat(40), state) })).status, 400, "no sign-in started here");
// someone else's token sent to this browser's callback (their sign-in has no state, or another one) is refused
r = await call("/anilist/done", { method: "POST", body: done("e".repeat(40), ""), headers: { Cookie: cookie } });
assert.equal(r.status, 400, "a token without this sign-in's state is refused");
assert.match(r.headers.get("Set-Cookie"), /hank_signin=; Max-Age=0/, "…and the sign-in is called off");
assert.equal((await call("/anilist/done", { method: "POST", body: done("e".repeat(40), "y".repeat(43)), headers: { Cookie: cookie } })).status, 400, "…or another sign-in's state");
assert.equal(kv.map.size, 0, "nothing kept for a refused token");
assert.equal((await call("/anilist/done", { method: "POST", body: done("x".repeat(40), state), headers: { Cookie: cookie } })).status, 204);
r = await call(`/handoff/${id}`);
assert.deepEqual(await r.json(), { site: "anilist", access_token: "x".repeat(40) });
assert.equal((await call(`/handoff/${id}`)).status, 404, "handed over once");
assert.equal(kv.ttl, 600);
assert.equal((await call("/a/short")).status, 404, "ids are long");

// Signing in, MyAnimeList: the relay keeps the PKCE verifier and swaps the code itself
r = await go(`/m/${id}`);
const to = new URL(r.headers.get("Location"));
assert.equal(to.origin + to.pathname, "https://myanimelist.net/v1/oauth2/authorize");
assert.equal(to.searchParams.get("client_id"), "client123");
assert.equal(to.searchParams.get("redirect_uri"), "https://relay.test/mal/callback");
const mcookie = r.headers.get("Set-Cookie").split(";")[0];
sent = [];
r = await call("/mal/callback?code=abc", { headers: { Cookie: mcookie } });
assert.match(await r.text(), /Signed in/);
const form = sent[0].init.body;
assert.equal(sent[0].url, "https://myanimelist.net/v1/oauth2/token");
assert.equal(form.get("code"), "abc");
assert.equal(form.get("code_verifier"), to.searchParams.get("code_challenge"));
assert.deepEqual(await (await call(`/handoff/${id}`)).json(), { site: "mal", access_token: "tok", refresh_token: "ref", expires_in: 3600 });
r = await call("/mal/callback?code=%3Cscript%3E");
const page = await r.text();
assert.ok(page.includes("ran out of time") && !page.includes("<script>"), "no sign-in started: nothing kept, no markup from the address");
assert.match(r.headers.get("Set-Cookie") || "", /hank_signin=; Max-Age=0/, "a failed sign-in clears its cookie");
assert.equal((await call("/mal/callback?code=abc", { headers: { Cookie: cookie } })).status, 200);
assert.equal(kv.map.size, 0, "an AniList sign-in's cookie doesn't finish a MyAnimeList one");

// A refresh token for a new token
sent = [];
r = await call("/mal/token", { method: "POST", body: JSON.stringify({ refresh: "old" }) });
assert.deepEqual(await r.json(), { access_token: "tok", refresh_token: "ref", expires_in: 3600 });
assert.equal(sent[0].init.body.get("grant_type"), "refresh_token");
assert.equal((await call("/mal/token", { method: "POST", body: JSON.stringify({ code: "abc" }) })).status, 400, "codes are swapped only here");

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

// The handoff is read with KV's shortest edge cache, so a finished sign-in shows up sooner
let opts = null;
const plainGet = kv.get;
kv.get = async function (k, o) { opts = o; return plainGet.call(this, k); };
await call(`/handoff/${id}`);
kv.get = plainGet;
assert.equal(opts && opts.cacheTtl, 30);

// MyAnimeList answering with no body (204, 304) is passed on as that, not an error page
const realFetch = globalThis.fetch;
globalThis.fetch = async () => new Response(null, { status: 204 });
r = await call("/mal/api/anime/5114/my_list_status", { method: "PATCH", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ status: "watching" }) });
assert.equal(r.status, 204);
assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://web.stremio.com");
globalThis.fetch = realFetch;

// Not set up yet
assert.equal((await worker.fetch(new Request("https://relay.test/mal/token", { method: "POST" }), { MAL_CLIENT_ID: "x", ANILIST_CLIENT_ID: "y" })).status, 503);

console.log("PASS the relay hands a sign-in over once, and passes on only Hank's three MyAnimeList calls");
