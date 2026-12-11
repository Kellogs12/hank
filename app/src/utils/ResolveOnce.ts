// Addons like Torrentio hand out a "resolve" link that redirects to the debrid file. The streaming
// server follows that redirect on every read it makes (the probe, each playlist, each segment), and
// from far away each one costs seconds: a 4K film took 30 s+ to start. Hank follows the redirect once
// and gives the server the final link, as a player reading the file directly would.

const MAX_HOPS = 5;
const KEEP = 6 * 60 * 60 * 1000; // a link stays the same for a whole viewing (the server's session is per link)
const MAX_KEPT = 50;
const LOOPBACK = /^(127\.|localhost$|\[::1\]$|0\.0\.0\.0$)/;

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** The link a redirecting http(s) link ends at, or the link itself when it doesn't redirect */
export async function follow(url: string, get: Fetch = fetch): Promise<string> {
    let current = url;
    for (let hop = 0; hop < MAX_HOPS; hop++) {
        const r = await get(current, { redirect: "manual", headers: { Range: "bytes=0-0" }, signal: AbortSignal.timeout(8000) });
        r.body?.cancel().catch(() => {});
        const location = r.headers.get("location");
        if (r.status < 300 || r.status >= 400 || !location) return current;
        const next = new URL(location, current);
        if (next.protocol !== "https:" && next.protocol !== "http:") return url;
        current = next.href;
    }
    return current;
}

const kept = new Map<string, { at: number; link: Promise<string> }>();

/** The final link for a media URL, followed once and kept; the URL itself when it isn't worth following or fails */
export function resolved(url: string, get: Fetch = fetch, now = Date.now()): Promise<string> {
    let host: string;
    try {
        const u = new URL(url);
        if (u.protocol !== "https:" && u.protocol !== "http:") return Promise.resolve(url);
        host = u.hostname;
    } catch { return Promise.resolve(url); }
    if (LOOPBACK.test(host)) return Promise.resolve(url); // the server's own torrents
    const hit = kept.get(url);
    if (hit && now - hit.at < KEEP) return hit.link;
    const link = follow(url, get).catch(() => url);
    kept.set(url, { at: now, link });
    link.then((final) => { if (final === url && kept.get(url)?.link === link) kept.delete(url); }); // failures are retried next time
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value as string);
    return link;
}

/** A streaming-server /hlsv2/ request with its mediaURL swapped for the final link, or null to leave it */
export async function rewrite(requestUrl: string, get: Fetch = fetch): Promise<string | null> {
    const u = new URL(requestUrl);
    const media = u.searchParams.get("mediaURL");
    if (!u.pathname.startsWith("/hlsv2/") || !media) return null;
    const final = await resolved(media, get);
    if (final === media) return null;
    u.searchParams.set("mediaURL", final);
    return u.href;
}
