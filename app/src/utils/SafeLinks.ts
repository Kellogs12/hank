// dx.bi — Copyright (C) 2026 dx.bi. GNU General Public License, version 3 or later (see LICENSE).
import { BrowserWindow, session, shell } from "electron";
import { URLS } from "../constants";

/**
 * Links the page opens leave the app for the browser, but only web and mail links: addons write
 * the links on title pages, and a file:, smb: or other app's link handed to the system can open
 * or run something on the computer.
 */
export function openOutside(url: string): void {
    let protocol = "";
    try { protocol = new URL(url).protocol; } catch { return; }
    if (protocol === "http:" || protocol === "https:" || protocol === "mailto:") shell.openExternal(url);
}

// Embedded anime players whose pages open ad pop-ups and redirects when the picture is clicked
const AD_EMBED_HOSTS = ["megaplay.buzz"];

function isAdEmbed(url: string): boolean {
    let host = "";
    try { host = new URL(url).hostname; } catch { return false; }
    return AD_EMBED_HOSTS.some((h) => host === h || host.endsWith("." + h));
}

/** One of those players is on the page: nothing it opens is a link anyone asked for. */
function adEmbedShowing(win: BrowserWindow): boolean {
    try {
        return win.webContents.mainFrame.framesInSubtree.some((f) => isAdEmbed(f.url));
    } catch {
        return false;
    }
}

/**
 * The window stays on Stremio's web app: dx.bi's APIs are only for that page, so a link that would
 * take the whole window somewhere else opens in the browser instead. New windows always do.
 */
export function keepOnStremio(win: BrowserWindow): void {
    const home = new URL(URLS.STREMIO_WEB).origin;
    win.webContents.setWindowOpenHandler(({ url }) => {
        // the anime player covers the whole window, so a new window while it's up is its ad
        if (!adEmbedShowing(win)) openOutside(url);
        return { action: "deny" };
    });
    win.webContents.on("will-navigate", (event, url) => {
        let origin = "";
        try { origin = new URL(url).origin; } catch { /* not a URL: blocked */ }
        if (origin === home) return;
        event.preventDefault();
        if (!adEmbedShowing(win)) openOutside(url);
    });
    // A server redirect skips will-navigate: a web.stremio.com link answering with a redirect would
    // otherwise land another site in the window, with dx.bi's APIs
    win.webContents.on("will-redirect", (event) => {
        if (!event.isMainFrame) return;
        let origin = "";
        try { origin = new URL(event.url).origin; } catch { /* not a URL: blocked */ }
        if (origin === home) return;
        event.preventDefault();
        if (!adEmbedShowing(win)) openOutside(event.url);
    });
    win.webContents.on("will-frame-navigate", (event) => {
        if (event.isMainFrame) return;
        // A frame (a trailer, an addon's embed, an ad inside one) only goes to web pages: another
        // scheme (search-ms:, ms-officecmd:, smb:…) would be handed to an app on the computer
        if (!FRAME_SCHEMES.has(scheme(event.url))) return event.preventDefault();
        // ...and the player's own frame can't be sent off to an ad page either
        if (!event.frame || !isAdEmbed(event.frame.url) || isAdEmbed(event.url)) return;
        event.preventDefault();
    });
}

// What a frame inside the page may load: web pages, and the blank, blob and data pages players build
const FRAME_SCHEMES = new Set(["http:", "https:", "about:", "blob:", "data:"]);

function scheme(url: string): string {
    try { return new URL(url).protocol; } catch { return ""; }
}

// What Hank asks the browser for. Everything else (camera, microphone, location, MIDI, USB…) is
// refused: Electron grants every permission when no handler is set, to the page and to every frame in it.
// Full screen: Stremio's player and trailers (from their YouTube frame too). Clipboard writes: the
// copy buttons (watch party code, shared lists). Notifications: Remind me, from Stremio's page only.
const ANY_FRAME = new Set(["fullscreen"]);
const STREMIO_ONLY = new Set(["clipboard-sanitized-write", "notifications"]);

function allowed(permission: string, origin: string): boolean {
    if (ANY_FRAME.has(permission)) return true;
    return STREMIO_ONLY.has(permission) && origin === new URL(URLS.STREMIO_WEB).origin;
}

function originOf(url: string | undefined): string {
    try { return new URL(url || "").origin; } catch { return ""; }
}

/** Once, at startup: what the page and its frames may ask for */
export function guardPermissions(): void {
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((_wc, permission, callback, details) => {
        // a link to another app (mailto:, or a frame's custom scheme): web and mail links only, and
        // dx.bi opens them itself, so Electron never hands the link on as it is
        if (permission === "openExternal") {
            const url = (details as Electron.OpenExternalPermissionRequest).externalURL;
            if (url && details.isMainFrame) openOutside(url);
            return callback(false);
        }
        callback(allowed(permission, originOf(details.requestingUrl)));
    });
    ses.setPermissionCheckHandler((_wc, permission, requestingOrigin) => allowed(permission, originOf(requestingOrigin)));
}
