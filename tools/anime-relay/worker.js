// Hank — GNU General Public License, version 3 or later (see LICENSE).
//
// Hank's MyAnimeList relay (a Cloudflare Worker). MyAnimeList's API doesn't answer web pages
// (no CORS), so Hank's anime tracking goes through here. It passes on exactly three calls and keeps
// nothing: no log of tokens, no storage. The viewer's MyAnimeList token comes with each call and
// goes straight on to MyAnimeList.
//
//   GET  /mal/callback          MyAnimeList's sign-in sends the browser here: shows the code to copy
//   POST /mal/token             { code, verifier } or { refresh }: the sign-in code (or a refresh
//                               token) for a token, with Hank's MAL_CLIENT_ID added
//   GET  /mal/api/users/@me     who is signed in
//   GET  /mal/api/anime/<id>    an anime's episode count and the viewer's list status
//   PATCH /mal/api/anime/<id>/my_list_status   { status, num_watched_episodes }

const ALLOWED_ORIGINS = new Set(["https://web.stremio.com"]);
const MAL = "https://api.myanimelist.net/v2";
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

function callbackPage(code, error) {
  const body = code
    ? `<h1>Almost done</h1><p>Copy this code into Hank:</p><textarea readonly rows="4" onclick="this.select()">${esc(code)}</textarea><button onclick="navigator.clipboard.writeText(document.querySelector('textarea').value);this.textContent='Copied'">Copy</button>`
    : `<h1>Not signed in</h1><p>${esc(error || "MyAnimeList didn't send a code.")} Try again from Hank.</p>`;
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hank · MyAnimeList</title>
<style>body{font:16px system-ui,sans-serif;background:#111;color:#eee;max-width:32rem;margin:3rem auto;padding:0 1rem}textarea{width:100%;font:14px monospace;background:#222;color:#fff;border:1px solid #444;border-radius:.4rem;padding:.5rem}button{margin-top:.6rem;padding:.6rem 1.2rem;border:0;border-radius:.4rem;background:#e50914;color:#fff;font-weight:700}</style>${body}`,
  { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'" } });
}

async function token(request, env, url) {
  let body;
  try { body = await request.json(); } catch (_) { return reply(request, 400, { error: "bad request" }); }
  const form = new URLSearchParams({ client_id: env.MAL_CLIENT_ID });
  if (env.MAL_CLIENT_SECRET) form.set("client_secret", env.MAL_CLIENT_SECRET);
  if (typeof body?.refresh === "string" && body.refresh.length < 4096) {
    form.set("grant_type", "refresh_token");
    form.set("refresh_token", body.refresh);
  } else if (typeof body?.code === "string" && body.code.length < 4096 && /^[A-Za-z0-9._~-]{43,128}$/.test(body.verifier || "")) {
    form.set("grant_type", "authorization_code");
    form.set("code", body.code.trim());
    form.set("code_verifier", body.verifier);
    form.set("redirect_uri", `${url.origin}/mal/callback`);
  } else {
    return reply(request, 400, { error: "bad request" });
  }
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
  const j = await r.json().catch(() => ({}));
  return reply(request, r.status, j);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request) });
    if (!env.MAL_CLIENT_ID) return reply(request, 503, { error: "MyAnimeList isn't set up yet." });
    if (env.RELAY_LIMIT) {
      const { success } = await env.RELAY_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
      if (!success) return reply(request, 429, { error: "Too many requests: try again in a minute." });
    }
    if (url.pathname === "/mal/callback" && request.method === "GET") return callbackPage(url.searchParams.get("code"), url.searchParams.get("error_description") || url.searchParams.get("error"));
    if (url.pathname === "/mal/token" && request.method === "POST") return token(request, env, url);
    if (url.pathname.startsWith("/mal/api/")) return api(request, url.pathname.slice("/mal/api".length));
    return reply(request, 404, { error: "not found" });
  },
};
