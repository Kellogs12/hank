// dx.bi — Copyright (C) 2026 dx.bi. From dx.bi, Copyright (C) 2026 lavagnou. GNU General Public License, version 3 or later (see LICENSE).
//
// dx.bi's viewer sync (a Cloudflare Worker with a D1 database). Each person's dx.bi viewers
// (names, who owns which library title, Home rows, hidden titles) follow them on every device, filed
// under their Stremio account: no other account to make.
//
// The apps send their Stremio session key; this asks Stremio's API who it belongs to (getUser, as
// Stremio's own apps do) and files the data under that account's id. The key itself is never stored
// or logged: only a short-lived in-memory note of which account a key's hash belongs to, so Stremio
// isn't asked on every request.
//
// One route, POST /sync: { since, entries: [{ k, t, v }] } → { now, entries }. Entries are the
// plugin's store entries ({ t: time, v: value }); the most recent one of each key wins.

const ALLOWED_ORIGINS = new Set(["https://web.stremio.com"]);
const STREMIO_API = "https://api.strem.io/api/getUser";

// What can be kept: the profiles and their choices, and dx.bi's settings, nothing else
const KEY = /^(viewers|libraryOwners|kidsAllow|parentPin|(homeLayout|hidden|cwDismissed|progress|folders):[\w-]{1,40})$/;
const MAX_BODY = 1536 * 1024;
const MAX_ENTRIES = 200;
const MAX_VALUE = 100 * 1024;
const MAX_ACCOUNT = 1024 * 1024;
const MAX_ROWS = 2000;
// what a row costs an account: its key and value, and a little for the row itself (so empty rows aren't free)
const ROW = 64;
// a little overlap on "since": a write that started just before the last answer is still seen
const OVERLAP = 60 * 1000;

function cors(request) {
  const origin = request.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : "https://web.stremio.com",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function reply(request, status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(request) } });
}

// Sizes count bytes, as the database stores them (SQLite's LENGTH() of text counts characters, and a
// JavaScript string's .length counts UTF-16 units: neither is what an accented name or an emoji costs)
const encoder = new TextEncoder();
const bytes = (text) => encoder.encode(text).length;

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Which account a session key belongs to, by its hash, for a few minutes (this Worker's memory only)
const known = new Map();

// The Stremio account id of a session key: null when Stremio says it's not a valid key, throws when
// Stremio can't be reached
async function accountOf(key) {
  const hash = await sha256(key);
  const hit = known.get(hash);
  // (a key Stremio refused is remembered for a minute: random keys don't each cost a call to Stremio)
  if (hit && hit.until > Date.now()) return hit.id;
  const r = await fetch(STREMIO_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "GetUser", authKey: key }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`Stremio ${r.status}`);
  const answer = await r.json();
  const id = answer && answer.result && typeof answer.result._id === "string" ? answer.result._id : null;
  if (known.size > 5000) known.clear();
  known.set(hash, { id, until: Date.now() + (id ? 10 * 60 * 1000 : 60 * 1000) });
  return id;
}

export default {
  // A database error (D1 busy or down) still answers with the CORS headers: without them the browser
  // reports a CORS failure, and the page can't tell it's only the server having a moment
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (err) {
      console.error("sync failed", err && err.message);
      return reply(request, 503, { error: "Profile sync is having trouble: try again in a few minutes." });
    }
  },
};

async function handle(request, env) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request) });
  if (url.pathname !== "/sync") return reply(request, 404, { error: "not found" });
  if (request.method !== "POST") return reply(request, 405, { error: "POST only" });
  if (!env.DB) return reply(request, 503, { error: "Profile sync isn't set up yet." });

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (env.IP_LIMIT && !(await env.IP_LIMIT.limit({ key: ip })).success) return reply(request, 429, { error: "Too many requests: try again in a few minutes." });

  const auth = request.headers.get("Authorization") || "";
  const key = auth.startsWith("Stremio ") ? auth.slice(8).trim() : "";
  if (!key || key.length > 200) return reply(request, 401, { error: "Sign in to Stremio to sync profiles." });
  let account;
  try {
    account = await accountOf(key);
  } catch (_) {
    return reply(request, 503, { error: "Stremio can't be reached right now." });
  }
  if (!account) return reply(request, 401, { error: "Stremio doesn't know this session: sign in again." });
  if (env.ACCOUNT_LIMIT && !(await env.ACCOUNT_LIMIT.limit({ key: account })).success) return reply(request, 429, { error: "Too many requests: try again in a few minutes." });

  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) return reply(request, 413, { error: "Too much at once." });
  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply(request, 413, { error: "Too much at once." });
    body = JSON.parse(raw || "{}");
  } catch (_) {
    return reply(request, 400, { error: "That isn't a dx.bi sync." });
  }
  const since = Number(body && body.since) || 0;
  const incoming = Array.isArray(body && body.entries) ? body.entries : [];
  if (incoming.length > MAX_ENTRIES) return reply(request, 413, { error: "Too much at once." });

  const now = Date.now();
  const entries = [];
  for (const e of incoming) {
    if (!e || typeof e.k !== "string" || !KEY.test(e.k)) return reply(request, 400, { error: `Not something dx.bi syncs: ${String(e && e.k).slice(0, 40)}` });
    const t = Number(e.t);
    if (!Number.isFinite(t) || t <= 0) return reply(request, 400, { error: "That isn't a dx.bi sync." });
    const v = JSON.stringify(e.v === undefined ? null : e.v);
    // (in characters, as the plugin measures before sending: a value it sends is never refused for this)
    if (v.length > MAX_VALUE) return reply(request, 413, { error: `Too big to sync: ${e.k}` });
    // a device's clock decides between its writes, but one running fast can't win ahead of time
    entries.push({ k: e.k, t: Math.floor(Math.min(t, now)), v });
  }

  // What the account has: the most recent of each key wins, and it all has to fit in its share
  // (rows saved before times were capped count from when they arrived)
  // (a sync that sends nothing only reads what changed: no need to read the whole account)
  const stored = entries.length ? await env.DB.prepare(`SELECT k, MIN(t, s) AS t, LENGTH(CAST(k AS BLOB)) + LENGTH(CAST(v AS BLOB)) + ${ROW} AS l FROM entries WHERE account = ?`).bind(account).all() : { results: [] };
  const have = new Map((stored.results || []).map((r) => [r.k, r]));
  const storedSize = (stored.results || []).reduce((n, r) => n + r.l, 0);
  let size = storedSize;
  const writes = [];
  const written = new Set();
  const refused = [];
  for (const e of entries) {
    const old = have.get(e.k);
    if (old && old.t >= e.t) { refused.push(e.k); continue; }
    const cost = bytes(e.k) + bytes(e.v) + ROW;
    size += cost - (old ? old.l : 0);
    writes.push(e);
    written.add(e.k);
    // the same key twice in one request mustn't take its stored size off twice
    have.set(e.k, { t: e.t, l: cost });
  }
  // Only growing past the limit is refused: an account already over it (two devices at once) can still read and shrink
  if ((size > MAX_ACCOUNT && size > storedSize) || have.size > Math.max(MAX_ROWS, stored.results ? stored.results.length : 0)) return reply(request, 413, { error: "These profiles are too big to sync." });
  if (writes.length) {
    // The limits are checked again by each write, against what's stored at that moment: requests
    // running side by side each passed the check above on the same old total. Making a key smaller
    // always goes through. The account's totals are one row (accounts, kept by schema.sql's
    // triggers), so a 200-key write reads 200 rows, not 200 times the whole account.
    const upsert = env.DB.prepare(
      `WITH old AS (SELECT LENGTH(CAST(v AS BLOB)) AS lv, LENGTH(CAST(k AS BLOB)) + LENGTH(CAST(v AS BLOB)) + ${ROW} AS l FROM entries WHERE account = ?1 AND k = ?2),
            a AS (SELECT COALESCE((SELECT n FROM accounts WHERE account = ?1), 0) - (SELECT COUNT(*) FROM old) AS n,
                         COALESCE((SELECT size FROM accounts WHERE account = ?1), 0) - COALESCE((SELECT l FROM old), 0) AS size)
       INSERT INTO entries (account, k, t, v, s) SELECT ?1, ?2, ?3, ?4, ?5 FROM a
       WHERE (a.size + LENGTH(CAST(?2 AS BLOB)) + LENGTH(CAST(?4 AS BLOB)) + ${ROW} <= ${MAX_ACCOUNT} AND a.n < ${MAX_ROWS})
          OR LENGTH(CAST(?4 AS BLOB)) <= COALESCE((SELECT lv FROM old), -1)
       ON CONFLICT (account, k) DO UPDATE SET t = excluded.t, v = excluded.v, s = excluded.s WHERE excluded.t > MIN(entries.t, entries.s)`
    );
    const results = await env.DB.batch(writes.map((e) => upsert.bind(account, e.k, e.t, e.v, now)));
    // a write that lost (to a newer copy, or to the limits) is answered with what's stored, like a refused one
    results.forEach((r, i) => {
      if (r && r.meta && r.meta.changes === 0) { written.delete(writes[i].k); refused.push(writes[i].k); }
    });
  }

  // What changed since this device last looked (but not what it just sent)
  const changed = await env.DB.prepare("SELECT k, MIN(t, s) AS t, v FROM entries WHERE account = ? AND s > ?").bind(account, Math.max(0, since - OVERLAP)).all();
  const rows = changed.results || [];
  // …and what beat this device's own write, however long ago, or it would never hear of it
  const missing = refused.filter((k) => !rows.some((r) => r.k === k));
  for (let i = 0; i < missing.length; i += 90) {
    const keys = missing.slice(i, i + 90);
    const won = await env.DB.prepare(`SELECT k, MIN(t, s) AS t, v FROM entries WHERE account = ? AND k IN (${keys.map(() => "?").join(", ")})`).bind(account, ...keys).all();
    rows.push(...(won.results || []));
  }
  const out = [];
  for (const r of rows) {
    if (written.has(r.k)) continue;
    let v = null;
    try { v = JSON.parse(r.v); } catch (_) { /* skipped below */ }
    out.push({ k: r.k, t: r.t, v });
  }
  return reply(request, 200, { now, entries: out });
}
