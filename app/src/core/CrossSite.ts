import { net, protocol, session } from "electron";
import { join } from "path";
import { pathToFileURL } from "url";
import { URLS } from "../constants";
import { isInside, readableHeaders } from "./pageFilters";
import Properties from "./Properties";

// The windows run with the browser's own cross-site rules on (webSecurity), so nothing in the page can read
// files on the computer. Two things the rules would also stop are let back in here.

export const THEME_SCHEME = "hank-theme";

// Before the app is ready: a real, secure address, so Stremio's https page may load it
protocol.registerSchemesAsPrivileged([{ scheme: THEME_SCHEME, privileges: { standard: true, secure: true, corsEnabled: true } }]);

/** Once the app is ready, before any window */
export function setupCrossSite(): void {
    // 1. Theme files (and pictures or fonts beside them), from the themes folder only
    protocol.handle(THEME_SCHEME, async (request) => {
        const file = join(Properties.themesPath, decodeURIComponent(new URL(request.url).pathname));
        if (!isInside(file, Properties.themesPath)) return new Response(null, { status: 404 });
        const response = await net.fetch(pathToFileURL(file).href).catch(() => null);
        if (!response) return new Response(null, { status: 404 });
        const headers = new Headers(response.headers);
        headers.set("Access-Control-Allow-Origin", "*"); // fonts are always checked
        return new Response(response.body, { headers });
    });

    // 2. Debrid services, Trakt, Letterboxd and many addons and streams don't say that other sites may read
    // them. Stremio's page may (never with its cookies); a frame inside it (a trailer, an addon's embed) may not.
    const home = new URL(URLS.STREMIO_WEB).origin;
    session.defaultSession.webRequest.onHeadersReceived({ urls: ["http://*/*", "https://*/*"], types: ["xhr", "media"] }, (details, callback) => {
        if (details.frame && (details.frame.parent || details.frame.origin !== home)) return callback({});
        callback(readableHeaders(details.method, details.responseHeaders ?? {}, home));
    });
}
