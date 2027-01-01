/**
 * @name Hank
 * @description Netflix-style Stremio: billboard, carousels and hover previews, reviews and ratings, skip intro and up next, a better player, watch parties and more. The Hank look is built in.
 * @version 3.10.0
 * @author dx.bi
 * @updateUrl https://github.com/Kellogs12/hank/releases/latest/download/dxbi.plugin.js
 */
// dx.bi — Copyright (C) 2026 dx.bi. Free software under the GNU General Public License, version 3
// or later (see LICENSE and NOTICE.md at github.com/notdxbi/dxbi-stremio). Versions up to 2.15.9: MIT.

(function () {
  "use strict";

  if (window.__dxbi && typeof window.__dxbi.destroy === "function") {
    try { window.__dxbi.destroy(); } catch (_) { /* previous instance already gone */ }
  }

  const API = typeof StremioEnhancedAPI !== "undefined" ? StremioEnhancedAPI : null;
  // Stremio Enhanced loads each plugin as <script id="<file name>">, which tells us our settings key
  const SCRIPT_ID = (document.currentScript && document.currentScript.id) || "dxbi.plugin.js";
  const PLUGIN_KEY = SCRIPT_ID.replace(/\.plugin\.js$/, "");
  const PLUGIN_VERSION = "3.10.0"; // kept in step with @version by tools/bundle-theme.mjs
  // Recent messages and errors, kept for problem reports (see `report`)
  const recent = { logs: [], errors: [] };
  const remember = (list, text) => {
    list.push(`${new Date().toISOString().slice(11, 19)} ${String(text).slice(0, 400)}`);
    if (list.length > 60) list.shift();
  };
  const log = (...args) => {
    console.log("[Hank]", ...args);
    remember(recent.logs, args.map((a) => (a instanceof Error ? a.message : typeof a === "object" ? (() => { try { return JSON.stringify(a); } catch (_) { return String(a); } })() : String(a))).join(" "));
  };
  window.addEventListener("error", (e) => remember(recent.errors, `${e.message || "error"} @ ${(e.filename || "").split("/").pop()}:${e.lineno || 0}`));
  // (Stremio rejects with plain objects, {code, message}: written out, not "[object Object]")
  const reasonText = (r) => {
    if (!r) return "?";
    if (typeof r === "string") return r;
    if (r.message) return String(r.message);
    try { return JSON.stringify(r).slice(0, 300); } catch (_) { return String(r); }
  };
  window.addEventListener("unhandledrejection", (e) => remember(recent.errors, `unhandled: ${reasonText(e.reason)}`));
  for (const level of ["error", "warn"]) {
    const original = console[level];
    if (original && !original.__dxbi) {
      const wrapped = function (...args) {
        // (Stremio says this on every start in an Android WebView, where there's no Chromecast API: not a problem)
        if (args.some((a) => /window\.cast api not available/i.test(a instanceof Error ? a.message : String(a)))) return original.apply(this, args);
        try { remember(recent.errors, `${level}: ${args.map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : (() => { try { return JSON.stringify(a); } catch (_) { return String(a); } })())).join(" ")}`); } catch (_) { /* never in the way */ }
        return original.apply(this, args);
      };
      wrapped.__dxbi = true;
      console[level] = wrapped;
    }
  }
  // dx.bi also comes as its own desktop app (built on Stremio Enhanced): messages name the app
  // you're in, and the folder its streaming server lives in
  const IN_APP = /\bdxbi\//.test(navigator.userAgent);
  // dx.bi TV (Android TV) plays every stream in its own native player, so the in-page player
  // features (seek previews, picture panel, skip buttons, watch parties…) stand aside there
  const IN_TV = /\bdxbi-tv\//.test(navigator.userAgent);
  // A TV stick can't keep up with smooth scrolling down the page (each new row is drawn as it
  // slides in): jumps there. Rows still glide sideways (page()): that runs on the graphics chip alone.
  const SCROLL = IN_TV ? "instant" : "smooth";
  const SETTINGS_SECTION = IN_APP || IN_TV ? "Hank" : "Enhanced";
  const APP_NAME = IN_APP ? "Hank" : "Stremio Enhanced";

  // Hank's own text follows the language Stremio's interface is set to. The English text is the key,
  // so anything not translated yet stays English; the table is translations() at the bottom.
  // Stremio saves "es-ES" now and three-letter codes ("spa", "fre") on older profiles.
  const UI_LANGS = ["es", "fr", "de", "pt", "it"];
  const OLD_LANG_CODES = { spa: "es", fre: "fr", fra: "fr", deu: "de", ger: "de", por: "pt", ita: "it" };
  const uiLanguage = (code) => {
    const c = String(code || "").toLowerCase();
    return UI_LANGS.indexOf(OLD_LANG_CODES[c] || c.slice(0, 2));
  };
  // (read straight from Stremio's saved profile, so even the settings list is in the right language)
  let uiLang = (() => {
    try { return uiLanguage(JSON.parse(localStorage.getItem("profile") || "null")?.settings?.interfaceLanguage); } catch (_) { return -1; }
  })();
  // Screen readers pick their voice by the page's language, which Stremio leaves out
  const nameLanguage = () => { document.documentElement.lang = uiLang < 0 ? "en" : ["es", "fr", "de", "pt-BR", "it"][uiLang]; };
  // "Reduce motion" on this device: nothing starts moving by itself
  const calm = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  let uiTable = null;
  function t(text, vars) {
    let out = text;
    if (uiLang >= 0) {
      uiTable = uiTable || translations();
      out = (uiTable[text] && uiTable[text][uiLang]) || text;
    }
    return vars ? out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : out;
  }


  // Stremio Web can drop window.core on some routes (Stremio Enhanced works around the same thing),
  // so keep the first working getState/dispatch we see and fall back to Enhanced's own copy.
  const keptCore = { getState: null, dispatch: null };
  // set by viewerLibrary: gives each viewer their own library inside Stremio's core
  let coreHook = null;
  function core() {
    const live = window.core || (window.services && window.services.core);
    if (live && coreHook && !live.__dxViewers) coreHook(live);
    if (live) {
      if (!keptCore.getState && typeof live.getState === "function") keptCore.getState = live.getState.bind(live);
      if (!keptCore.dispatch && typeof live.dispatch === "function") keptCore.dispatch = live.dispatch.bind(live);
    }
    const perm = window.__permanentCore || {};
    return {
      getState: keptCore.getState || perm.getState || null,
      dispatch: keptCore.dispatch || perm.dispatch || null,
    };
  }

