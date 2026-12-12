// Hank — GNU General Public License, version 3 or later (see LICENSE).
//
// Hank's anime-tracking relay (a Cloudflare Worker). Two jobs:
//
// 1. Signing in without pasting anything (a TV can't paste). Hank picks a random id and shows
//    /a/<id> (AniList) or /m/<id> (MyAnimeList) as a link, or a QR code on a TV. That page, on any
//    phone or computer, sends the viewer to the site's sign-in; the site sends them back to a
//    callback here, which keeps the tokens under the id for 10 minutes. Hank asks for them with
//    GET /handoff/<id>, and they're deleted the moment they're handed over.
// 2. MyAnimeList's API doesn't answer web pages (no CORS), so Hank's calls go through here, with
//    the viewer's token passed straight on and never kept:
//
//   POST /mal/token             { refresh }: a refresh token for a new token, with MAL_CLIENT_ID added
//   GET  /mal/api/users/@me     who is signed in
//   GET  /mal/api/anime/<id>    an anime's episode count and the viewer's list status
//   PATCH /mal/api/anime/<id>/my_list_status   { status, num_watched_episodes }

const ALLOWED_ORIGINS = new Set(["https://web.stremio.com"]);
const MAL = "https://api.myanimelist.net/v2";
const HANDOFF_TTL = 600; // seconds
const ID = /^[A-Za-z0-9_-]{16,64}$/;
const STATUSES = new Set(["watching", "completed", "on_hold", "dropped", "plan_to_watch"]);

function cors(request) {
  const origin = request.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : "https://web.stremio.com",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function reply(request, status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors(request) } });
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Referrer-Policy same-origin, not no-referrer: with no-referrer the browser sends "Origin: null" on
// the page's own Sign in form, start() takes that for another site's form, and the button only reloads the page
function page(title, body, script = "") {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hank · ${esc(title)}</title>
<style>body{font:16px system-ui,sans-serif;background:#111;color:#eee;max-width:32rem;margin:3rem auto;padding:0 1rem}.b{display:inline-block;border:0;font:inherit;cursor:pointer;margin-top:.6rem;padding:.7rem 1.4rem;border-radius:.4rem;background:#e50914;color:#fff;font-weight:700;text-decoration:none}</style>${body}${script ? `<script>${script}</script>` : ""}`,
  { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'" } });
}

const CLEAR = "hank_signin=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax";
// (the sign-in's cookie goes too: a failed one can't be finished later by someone else's link)
const failed = (why) => {
  const res = page("Not signed in", `<h1>Not signed in</h1><p>${esc(why)} Try again from Hank.</p>`);
  res.headers.set("Set-Cookie", CLEAR);
  return res;
};

// The sign-in in progress, in a cookie only this relay reads: the site, Hank's id, and a random secret
// (MyAnimeList's PKCE verifier, or AniList's state, which its answer must carry back)
function pending(request) {
  const m = /(?:^|;\s*)hank_signin=([am])\.([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9._~-]{43,128})/.exec(request.headers.get("Cookie") || "");
  return m && { site: m[1], id: m[2], verifier: m[3] };
}

// /a/<id> and /m/<id>: ask first (a code someone else shows you would hand them your list), then on to the site.
// Going on is a POST from this page itself: a link (or another site's form) can't skip the question
function start(request, env, url, site, id) {
  const name = site === "a" ? "AniList" : "MyAnimeList";
  if (request.method !== "POST" || request.headers.get("Origin") !== url.origin) {
    return page(name, `<h1>Connect ${name} to Hank</h1><p>Only go on if this came from your own Hank screen: whoever showed you this code gets to update your ${name} list.</p><form method="post"><button class="b">Sign in to ${name}</button></form>`);
  }
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const verifier = Array.from(crypto.getRandomValues(new Uint8Array(64)), (b) => chars[b % chars.length]).join("");
  const to = site === "a"
    // state: AniList sends it back with the token, so a token someone else sends to the callback
    // (to sign this person into their own list) doesn't match the sign-in started here
    ? `https://anilist.co/api/v2/oauth/authorize?${new URLSearchParams({ client_id: env.ANILIST_CLIENT_ID, response_type: "token", state: verifier })}`
    : `https://myanimelist.net/v1/oauth2/authorize?${new URLSearchParams({ response_type: "code", client_id: env.MAL_CLIENT_ID, code_challenge: verifier, code_challenge_method: "plain", redirect_uri: `${url.origin}/mal/callback` })}`;
  return new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store", "Set-Cookie": `hank_signin=${site}.${id}.${verifier}; Max-Age=${HANDOFF_TTL}; Path=/; Secure; HttpOnly; SameSite=Lax` } });
}

const keep = (env, id, value) => env.HANDOFF.put(`h:${id}`, JSON.stringify(value), { expirationTtl: HANDOFF_TTL });

async function malCallback(request, env, url) {
  const p = pending(request);
  const code = url.searchParams.get("code");
  if (!p || p.site !== "m") return failed("This sign-in ran out of time.");
  if (!code) return failed(url.searchParams.get("error_description") || url.searchParams.get("error") || "MyAnimeList didn't say yes.");
  const form = new URLSearchParams({ client_id: env.MAL_CLIENT_ID, grant_type: "authorization_code", code, code_verifier: p.verifier, redirect_uri: `${url.origin}/mal/callback` });
  if (env.MAL_CLIENT_SECRET) form.set("client_secret", env.MAL_CLIENT_SECRET);
  const r = await fetch("https://myanimelist.net/v1/oauth2/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return failed("MyAnimeList didn't take the sign-in.");
  await keep(env, p.id, { site: "mal", access_token: j.access_token, refresh_token: j.refresh_token, expires_in: j.expires_in });
  const res = page("MyAnimeList", "<h1>Signed in</h1><p>Hank picks it up in a few seconds. You can close this page.</p>");
  res.headers.set("Set-Cookie", CLEAR);
  return res;
}

// AniList puts the token after the # (never sent to a server), so this page posts it back here, with the state
const anilistCallback = () => page("AniList", "<h1 id=t>Signing in…</h1><p id=p></p>", `
const h=new URLSearchParams(location.hash.slice(1));history.replaceState(null,"",location.pathname);
fetch("/anilist/done",{method:"POST",body:new URLSearchParams({token:h.get("access_token")||"",state:h.get("state")||""})}).then(r=>r.ok?["Signed in","Hank picks it up in a few seconds. You can close this page."]:["Not signed in","This sign-in ran out of time. Try again from Hank."],()=>["Not signed in","Try again from Hank."]).then(([a,b])=>{document.getElementById("t").textContent=a;document.getElementById("p").textContent=b});`);

async function anilistDone(request, env) {
  const p = pending(request);
  const form = new URLSearchParams(await request.text());
  const token = (form.get("token") || "").trim();
  if (!p || p.site !== "a" || !/^[\w.-]{20,4096}$/.test(token)) return new Response(null, { status: 400, headers: { "Set-Cookie": CLEAR } });
  // not the sign-in this browser started: a token from someone else's sign-in
  if (form.get("state") !== p.verifier) return new Response(null, { status: 400, headers: { "Set-Cookie": CLEAR } });
  await keep(env, p.id, { site: "anilist", access_token: token });
  return new Response(null, { status: 204, headers: { "Set-Cookie": CLEAR } });
}

// Hank picking up its tokens: once
async function handoff(request, env, id) {
  // (KV keeps "not there yet" at the edge for a minute by default: 30 s, the least it takes, so Hank
  // sees the sign-in sooner while it asks every few seconds)
  const v = await env.HANDOFF.get(`h:${id}`, { cacheTtl: 30 });
  if (!v) return reply(request, 404, { error: "not yet" });
  await env.HANDOFF.delete(`h:${id}`);
  return reply(request, 200, JSON.parse(v));
}

async function token(request, env) {
  let body;
  try { body = await request.json(); } catch (_) { return reply(request, 400, { error: "bad request" }); }
  const form = new URLSearchParams({ client_id: env.MAL_CLIENT_ID });
  if (env.MAL_CLIENT_SECRET) form.set("client_secret", env.MAL_CLIENT_SECRET);
  if (typeof body?.refresh !== "string" || body.refresh.length >= 4096) return reply(request, 400, { error: "bad request" });
  form.set("grant_type", "refresh_token");
  form.set("refresh_token", body.refresh);
  const r = await fetch("https://myanimelist.net/v1/oauth2/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return reply(request, r.status >= 400 && r.status < 500 ? 401 : 502, { error: "MyAnimeList said no" });
  return reply(request, 200, { access_token: j.access_token, refresh_token: j.refresh_token, expires_in: j.expires_in });
}

async function api(request, path) {
  const auth = request.headers.get("Authorization") || "";
  if (!/^Bearer [\w.-]{10,4096}$/.test(auth)) return reply(request, 401, { error: "no token" });
  let target, init = { method: request.method, headers: { Authorization: auth } };
  let m;
  if (request.method === "GET" && path === "/users/@me") {
    target = `${MAL}/users/@me`;
  } else if (request.method === "GET" && (m = /^\/anime\/(\d{1,9})$/.exec(path))) {
    target = `${MAL}/anime/${m[1]}?fields=num_episodes,my_list_status`;
  } else if (request.method === "PATCH" && (m = /^\/anime\/(\d{1,9})\/my_list_status$/.exec(path))) {
    let body;
    try { body = await request.json(); } catch (_) { return reply(request, 400, { error: "bad request" }); }
    const form = new URLSearchParams();
    if (STATUSES.has(body?.status)) form.set("status", body.status);
    if (Number.isInteger(body?.num_watched_episodes) && body.num_watched_episodes >= 0 && body.num_watched_episodes < 100000) form.set("num_watched_episodes", String(body.num_watched_episodes));
    if (![...form.keys()].length) return reply(request, 400, { error: "bad request" });
    target = `${MAL}/anime/${m[1]}/my_list_status`;
    init = { ...init, headers: { ...init.headers, "Content-Type": "application/x-www-form-urlencoded" }, body: form };
  } else {
    return reply(request, 404, { error: "not found" });
  }
  const r = await fetch(target, init);
  // 204, 205 and 304 can't have a body: building one throws, and the Worker would answer with an error page
  if (r.status === 204 || r.status === 205 || r.status === 304) return new Response(null, { status: r.status, headers: { "Cache-Control": "no-store", ...cors(request) } });
  const j = await r.json().catch(() => ({}));
  return reply(request, r.status, j);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request) });
    if (!env.MAL_CLIENT_ID || !env.ANILIST_CLIENT_ID || !env.HANDOFF) return reply(request, 503, { error: "The relay isn't set up yet." });
    if (env.RELAY_LIMIT) {
      const { success } = await env.RELAY_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
      if (!success) return reply(request, 429, { error: "Too many requests: try again in a minute." });
    }
    let m;
    if ((request.method === "GET" || request.method === "POST") && (m = /^\/([am])\/([^/]+)$/.exec(url.pathname)) && ID.test(m[2])) return start(request, env, url, m[1], m[2]);
    if (request.method === "GET" && (m = /^\/handoff\/([^/]+)$/.exec(url.pathname)) && ID.test(m[1])) return handoff(request, env, m[1]);
    if (url.pathname === "/mal/callback" && request.method === "GET") return malCallback(request, env, url);
    if (url.pathname === "/anilist/callback" && request.method === "GET") return anilistCallback();
    if (url.pathname === "/anilist/done" && request.method === "POST") return anilistDone(request, env);
    if (url.pathname === "/mal/token" && request.method === "POST") return token(request, env);
    if (url.pathname.startsWith("/mal/api/")) return api(request, url.pathname.slice("/mal/api".length));
    return reply(request, 404, { error: "not found" });
  },
};
