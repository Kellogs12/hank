// What the page (and any script or addon content in it) may ask of the desktop app. No Electron
// imports, so tools/page-filters-test.mjs can load it from app/dist.
import { basename, isAbsolute, relative, resolve } from "path";

// mpv: only playback commands, so the page can't `run` programs
export const PAGE_COMMANDS = new Set([
    "loadfile", "stop", "seek", "revert-seek", "frame-step", "frame-back-step",
    "set", "set_property", "get_property", "add", "cycle", "cycle-values", "multiply",
    "sub-add", "sub-remove", "sub-reload", "sub-step", "sub-seek",
    "audio-add", "audio-remove", "audio-reload", "video-add", "video-remove", "video-reload",
    "playlist-clear", "playlist-next", "playlist-prev", "playlist-remove", "show-text",
    "observe_property", "unobserve_property",
]);
// …and no properties that write files, run programs or open another way in
const UNSAFE_PROPS = new Set([
    "input-ipc-server", "input-conf", "input-commands", "scripts", "script", "script-opts", "load-scripts",
    "stream-record", "record-file", "stream-dump", "o", "screenshot-directory", "screenshot-dir",
    "watch-later-directory", "watch-later-dir", "include", "config-dir", "log-file", "dump-stats",
    "ytdl", "ytdl-format", "ytdl-raw-options", "script-opts-append",
    "stream-lavf-o", "demuxer-lavf-o", "vf", "af", "lavfi-complex",
    // outputs and caches that write files: ao=pcm writes the sound to ao-pcm-file, vo=image writes frames
    "ao", "ao-pcm-file", "vo", "vo-image-outdir", "cache-on-disk", "demuxer-cache-dir", "gpu-shader-cache-dir", "icc-cache-dir",
]);
// mpv also answers to "options/<name>", "file-local-options/<name>" and list forms like "<name>-append"
export const unsafeProp = (name: string) =>
    UNSAFE_PROPS.has(name.replace(/^(file-local-)?options\//, "").replace(/-(append|add|set|pre|clr|remove|del|toggle)$/, ""));
// …and loadfile takes "name=value,name=value" options: every name in such a string is checked
// (splitting on every comma finds each real name, plus some that aren't: the safe side)
export const unsafeArgs = (args: unknown[]) => args.some((a) => typeof a === "string" &&
    (unsafeProp(a) || (a.includes("=") && a.split(",").some((part) => unsafeProp(part.split("=")[0].trim())))));

// The sound modes' audio filter ("af"): only filters that change the sound (lavfi's movie, amovie and
// file options would read or write files)
const SOUND_FILTERS = new Set(["lowshelf", "highshelf", "equalizer", "acompressor", "alimiter", "volume"]);
export function safeAudioFilter(value: unknown): boolean {
    if (value === "") return true;
    const m = typeof value === "string" && /^lavfi=\[([A-Za-z0-9=:.,-]+)\]$/.exec(value);
    return !!m && m[1].split(",").every((f) => SOUND_FILTERS.has(f.split("=")[0]));
}

// [dir] or a folder inside it (case-insensitive on Windows, where paths are)
export function isInside(path: string, dir: string): boolean {
    const fold = (p: string) => (process.platform === "win32" ? resolve(p).toLowerCase() : resolve(p));
    const rel = relative(fold(dir), fold(path));
    return rel === "" || (!!rel && !rel.startsWith("..") && !isAbsolute(rel));
}

// A custom external player: a local file named like the player (a \\server\share or //host path
// would run a program from another computer). Never one in Hank's own data folder [appData]: the page
// can put files there (mods), so an "mpv.exe" saved as a mod would otherwise run.
export function customPlayerPath(path: unknown, player: string, exists: (p: string) => boolean, appData?: string): string | null {
    if (typeof path !== "string" || /^[\\/]{2}/.test(path) || !isAbsolute(path)) return null;
    if (appData && isInside(path, appData)) return null;
    return exists(path) && basename(path).toLowerCase().replace(/\.exe$/, "") === player ? path : null;
}

// A mod's file name, as a plugin (.plugin.js) or theme (.theme.css): a plain name only. Names come
// from the page (element attributes, registry links), so "../x" or "..\\x" must never reach the disk.
export function modFileName(name: unknown, type: "plugin" | "theme"): string | null {
    if (typeof name !== "string" || !name || name.length > 200) return null;
    // both separators on every platform: a Windows path written on a Mac is still refused
    if (basename(name) !== name || /[\\/:\u0000-\u001f]/.test(name) || name.startsWith(".")) return null;
    return name.endsWith(type === "plugin" ? ".plugin.js" : ".theme.css") ? name : null;
}

// The streaming server a torrent download goes through: a web address only (a file: one would read local files)
export const torrentServer = (value: string) => {
    const s = (value || "http://127.0.0.1:11470").replace(/\/+$/, "");
    return /^https?:\/\/[^/\\]/i.test(s) ? s : null;
};

// Stream links come from addons: only real web or local file links, so one can't pass itself off as a
// player option (and a file:// link naming another computer would reach out to it, on Windows)
export function isPlayableUrl(streamUrl: unknown): streamUrl is string {
    if (typeof streamUrl !== "string") return false;
    try {
        const u = new URL(streamUrl);
        if (u.protocol === "file:") return !u.host && !/^[\\/]{2}/.test(decodeURIComponent(u.pathname));
        return u.protocol === "http:" || u.protocol === "https:";
    } catch {
        return false;
    }
}

// The downloads folder: from the page, only the default one (any other comes from the folder dialog,
// [picked]), so a page can't point "Open folder" at an app or a share on another computer
export const downloadsFolder = (folder: unknown, picked: boolean, fallback: string): string | null => {
    const f = typeof folder === "string" ? folder.trim() : "";
    return f && (picked || f === fallback) ? f : null;
};

// A response the page may read although its site doesn't say so. One that already allows it is left alone.
// "*" never covers a request sent with cookies: the browser refuses those.
export function readableHeaders(method: string, headers: Record<string, string[]>, home: string): { responseHeaders?: Record<string, string[]>; statusLine?: string } {
    const get = (name: string) => Object.entries(headers).find(([k]) => k.toLowerCase() === name)?.[1]?.[0]?.trim();
    const preflight = method === "OPTIONS";
    if (!preflight && ["*", home].includes(get("access-control-allow-origin") ?? "")) return {};
    const kept = Object.fromEntries(Object.entries(headers).filter(([k]) => !/^access-control-allow-(origin|credentials)$|^access-control-expose-headers$/i.test(k)));
    if (!preflight) return { responseHeaders: { ...kept, "Access-Control-Allow-Origin": ["*"], "Access-Control-Expose-Headers": ["*"] } };
    // The question the browser asks first: many sites answer it with an error
    if (["*", home].includes(get("access-control-allow-origin") ?? "") && get("access-control-allow-headers")) return {};
    return {
        statusLine: "HTTP/1.1 204 No Content",
        responseHeaders: { "Access-Control-Allow-Origin": ["*"], "Access-Control-Allow-Headers": ["*, Authorization"], "Access-Control-Allow-Methods": ["GET, HEAD, POST, PUT, PATCH, DELETE"], "Access-Control-Max-Age": ["600"] },
    };
}
