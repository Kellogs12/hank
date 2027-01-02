// dx.bi TV — Copyright (C) 2026 dx.bi. GNU General Public License, version 3 or later (see LICENSE).
// dx.bi TV: runs in web.stremio.com before the page's own scripts. It stands in for Stremio Enhanced
// (the plugin API dx.bi expects), loads the built-in dx.bi plugin, fits the page to a TV, and hands
// every stream to the app's native player, keeping Stremio's watch progress in step.
(function () {
  "use strict";
  if (window.__dxbiTv) return;
  // Every call to the app carries this launch's token (the app writes it in here): the app's
  // bridge is visible to every frame, embedded trailers included, but only this page knows it
  const TOKEN = "__DXBI_TV_TOKEN__";
  const bridge = window.DxbiTV;
  if (!bridge) return;
  const native = {
    pluginSource: () => bridge.pluginSource(TOKEN),
    getSettings: (plugin) => bridge.getSettings(TOKEN, plugin),
    saveSetting: (plugin, key, valueJson) => bridge.saveSetting(TOKEN, plugin, key, valueJson),
    play: (json) => bridge.play(TOKEN, json),
    activePlayback: () => bridge.activePlayback(TOKEN),
    takePendingClose: () => bridge.takePendingClose(TOKEN),
    openExternal: (url) => bridge.openExternal(TOKEN, url),
    control: (command) => bridge.control(TOKEN, JSON.stringify(command)),
    findServers: () => bridge.findServers(TOKEN),
    torrentUrl: (json) => (bridge.torrentUrl ? bridge.torrentUrl(TOKEN, json) : ""),
    // (an older app has no question to ask: null)
    askTorrent: () => (bridge.askTorrent ? new Promise((resolve) => { tv.torrentAnswer = (n) => { tv.torrentAnswer = null; resolve(n); }; bridge.askTorrent(TOKEN); }) : Promise.resolve(null)),
    deviceInfo: () => { try { return JSON.parse(bridge.deviceInfo ? bridge.deviceInfo(TOKEN) : "{}"); } catch (_) { return {}; } },
    utcOffset: () => { try { return bridge.utcOffset ? bridge.utcOffset(TOKEN) : null; } catch (_) { return null; } },
  };

  const PLUGIN = "dxbi.plugin.js";
  // The plugin owns the translations table: these screens share it through window.__dxbi.t, and say
  // it in English until the plugin has loaded
  const t = (text, vars) => (window.__dxbi && window.__dxbi.t ? window.__dxbi.t(text, vars)
    : vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);
  const tv = (window.__dxbiTv = {});
  // problem reports (the plugin's `report`) add these
  tv.deviceInfo = () => native.deviceInfo();
  // the device clock's offset from UTC in minutes (the plugin's deviceClock)
  tv.utcOffset = () => native.utcOffset();
  // mobile data or a hotspot (the plugin's fastStart)
  tv.onMobileData = () => { try { return !!(bridge.onMobileData && bridge.onMobileData(TOKEN)); } catch (_) { return false; } };
  // the app plays the intro film itself (Intro.kt): the plugin's splash stays out of the way
  tv.nativeIntro = true;
  // Real-Debrid and TorBox calls, made by the app (they send no CORS headers): { status, body },
  // status 0 when there was no answer (the plugin's debridFetch)
  if (bridge.debridFetch) {
    const waiting = new Map();
    let last = 0;
    tv.fetched = (id, status, body) => {
      const done = waiting.get(id);
      if (done) done(status, body);
    };
    tv.debridFetch = (request) => new Promise((resolve) => {
      const id = ++last;
      const done = (status, body) => { waiting.delete(id); clearTimeout(timer); resolve({ status, body }); };
      const timer = setTimeout(() => done(0, ""), 20000);
      waiting.set(id, done);
      bridge.debridFetch(TOKEN, id, JSON.stringify(request));
    });
  }

  // ---------------------------------------------------------------------------
  // Fit the page to the TV: lay it out 1280 CSS pixels wide (a 10-foot size on any screen). A phone
  // held upright gets a 600-pixel-wide page instead, which Stremio and dx.bi lay out as a column.
  // ---------------------------------------------------------------------------
  const PHONE = (() => { try { return !!bridge.isPhone(); } catch (_) { return false; } })();
  tv.phone = PHONE;
  // (Android phones download torrents themselves, with dx.bi's torrent engine: Downloads.kt. An
  // iPhone has no engine, so no torrentUrl)
  tv.torrentDownloads = PHONE && !!bridge.torrentUrl;
  // Words written for a TV, as a phone shows them
  // (and words written for a computer, as a TV or phone shows them: settings said "on this PC only")
  // The same swap in Hank's other languages, as its translations word it: [words for a computer, on a
  // TV, on a phone] and [words for a TV, on a phone]
  const DEVICE_WORDS = {
    es: { pc: [[/\beste (PC|ordenador)\b/g, "esta TV", "este móvil"]], tv: [[/\besta TV\b/g, "este móvil"]] },
    fr: { pc: [[/\b(ce PC|cet ordinateur)\b/g, "cette TV", "ce téléphone"]], tv: [[/\bcette TV\b/g, "ce téléphone"]] },
    de: {
      pc: [[/\bdiesem (PC|Computer)\b/g, "diesem Fernseher", "diesem Handy"], [/\bdiesen (PC|Computer)\b/g, "diesen Fernseher", "dieses Handy"], [/\bdieser (PC|Computer)\b/g, "dieser Fernseher", "dieses Handy"]],
      tv: [[/\bdiesem Fernseher\b/g, "diesem Handy"], [/\b(diesen|dieser) Fernseher\b/g, "dieses Handy"]],
    },
    pt: {
      pc: [[/\bneste (PC|computador)\b/g, "nesta TV", "neste celular"], [/\bdeste (PC|computador)\b/g, "desta TV", "deste celular"], [/\beste (PC|computador)\b/g, "esta TV", "este celular"]],
      tv: [[/\bnesta TV\b/g, "neste celular"], [/\bdesta TV\b/g, "deste celular"], [/\besta TV\b/g, "este celular"]],
    },
    it: { pc: [[/\bquesto (PC|computer)\b/g, "questa TV", "questo telefono"]], tv: [[/\bquesta TV\b/g, "questo telefono"]] },
  };
  const forDevice = (text) => {
    if (typeof text !== "string") return text;
    const words = DEVICE_WORDS[window.__dxbi && window.__dxbi.language ? window.__dxbi.language() : "en"];
    if (words) {
      for (const [from, onTv, onPhone] of words.pc) text = text.replace(from, PHONE ? onPhone : onTv);
      if (PHONE) for (const [from, onPhone] of words.tv) text = text.replace(from, onPhone);
      return text;
    }
    const own = PHONE ? "this phone" : "this TV";
    text = text.replace(/\bthis PC\b/g, own).replace(/\bthis computer\b/g, own);
    if (!PHONE) return text;
    return text.replace(/ On a TV, only[^.]*\./, "").replace(/\bthis TV's\b/g, "this phone's").replace(/\bthis TV\b/g, "this phone")
      .replace(/\bHank TV\b/g, "Hank").replace(/under your profile menu → /g, "in Profile → ").replace(/in your profile menu\b/g, "in Profile");
  };
  const upright = () => PHONE && window.screen && screen.height > screen.width;
  let VIEWPORT = "width=1280, user-scalable=no";
  function fitViewport() {
    // Upright, a phone is laid out at its own width, so everything is the size Android apps are.
    // Marked from the screen, not the page: the keyboard opening makes the page look sideways.
    // (a phone on its side too: 1280 pixels across made everything tiny there)
    VIEWPORT = PHONE ? "width=device-width, initial-scale=1, user-scalable=no" : "width=1280, user-scalable=no";
    document.documentElement.classList.toggle("dx-phone", PHONE);
    // (the phone apps draw their own screens over this page: a screen reader read out both)
    if (PHONE && document.body) document.body.inert = true;
    document.documentElement.classList.toggle("dx-upright", upright());
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      if (!document.head) return;
      meta = document.createElement("meta");
      meta.name = "viewport";
      document.head.append(meta);
    }
    if (meta.content !== VIEWPORT) meta.content = VIEWPORT;
  }
  // Watched only until <head> exists, then only <head> itself: a whole-page watcher ran on every change
  // the page made, for as long as it was open
  const viewportWatch = new MutationObserver(() => {
    fitViewport();
    if (!document.head) return;
    viewportWatch.disconnect();
    new MutationObserver(fitViewport).observe(document.head, { childList: true });
  });
  if (document.head) new MutationObserver(fitViewport).observe(document.head, { childList: true });
  else viewportWatch.observe(document.documentElement, { childList: true, subtree: true });
  fitViewport();
  // a phone turned between upright and sideways
  if (PHONE) window.addEventListener("resize", () => fitViewport());

  // ---------------------------------------------------------------------------
  // What Stremio Enhanced provides and dx.bi relies on
  // ---------------------------------------------------------------------------

  // Stremio's router changes the address with pushState, which fires no event: dx.bi listens for hashchange
  for (const method of ["pushState", "replaceState"]) {
    const original = history[method];
    history[method] = function (...args) {
      const result = original.apply(this, args);
      window.dispatchEvent(new Event("hashchange"));
      return result;
    };
  }

  // Stremio drops window.core on some screens: keep the first working copy
  const permanent = (window.__permanentCore = { getState: null, dispatch: null });
  let services;
  Object.defineProperty(window, "services", {
    configurable: true,
    get() { return services; },
    set(value) {
      services = value;
      const core = value && value.core;
      if (core && core.getState && !permanent.getState) permanent.getState = core.getState.bind(core);
      if (core && core.dispatch && !permanent.dispatch) permanent.dispatch = core.dispatch.bind(core);
    },
  });
  const core = () => {
    const live = window.core || (services && services.core);
    return {
      getState: (live && live.getState && live.getState.bind(live)) || permanent.getState,
      dispatch: (live && live.dispatch && live.dispatch.bind(live)) || permanent.dispatch,
    };
  };

  const schemas = {};
  const savedListeners = {};

  function readSettings(plugin) {
    try { return JSON.parse(native.getSettings(plugin) || "{}") || {}; } catch (_) { return {}; }
  }

  const api = {
    info: (plugin, message) => console.log(`[${plugin}]`, message),
    warn: (plugin, message) => console.warn(`[${plugin}]`, message),
    error: (plugin, message) => console.error(`[${plugin}]`, message),
    getSetting: async (plugin, key) => {
      const value = readSettings(plugin)[key];
      return value === undefined ? null : value;
    },
    getSettings: async (plugin) => readSettings(plugin),
    saveSetting: async (plugin, key, value) => {
      native.saveSetting(plugin, key, JSON.stringify(value === undefined ? null : value));
      const all = readSettings(plugin);
      for (const callback of savedListeners[plugin] || []) {
        try { callback(all); } catch (err) { console.error(err); }
      }
      return true;
    },
    // a promise, like Stremio Enhanced's (dx.bi chains on it: without one it stopped before loading
    // the TV's saved settings, so changes in dx.bi settings never took effect)
    registerSettings: async (plugin, schema) => { schemas[plugin] = schema; },
    onSettingsSaved: (plugin, callback) => { (savedListeners[plugin] = savedListeners[plugin] || []).push(callback); },
    showAlert: (type, title, message, buttons) => dialog({ title, message, buttons: buttons && buttons.length ? buttons : [t("OK")] }),
    showPrompt: (plugin, title, message, defaultValue) => dialog({ title, message, buttons: [t("OK"), t("Cancel")], input: defaultValue == null ? "" : String(defaultValue) })
      .then((r) => (r && r.button === 0 ? r.value : null)),
    // dx.bi's "Open in mpv / VLC" goes to the app's own player here
    launchExternalPlayer: async (player, url) => {
      native.play(JSON.stringify({ url, title: document.title || "Hank", hash: location.hash }));
      return { success: true };
    },
    getExternalPlayerPaths: async () => ({ vlc: null, mpv: null }),
    applyTheme: () => {},
    getGpuRenderer: async () => "auto",
    setGpuRenderer: async () => {},
  };
  window.StremioEnhancedAPI = api;

  // ---------------------------------------------------------------------------
  // Dialogs (alerts, prompts, settings): plain page elements, so the remote's arrows and OK work
  // ---------------------------------------------------------------------------
  // Stremio's "A new version of Stremio is available · Reload the user interface" bar: on a remote it
  // took the focus coming back to Home (Down then did nothing, so the TV looked frozen), and OK on it
  // reloaded everything. Hidden: Stremio's new version is used from the next start instead.
  const STYLE = `
    div[class*="web-update-banner-"] { display: none !important; }
    .dxtv-modal { position: fixed; inset: 0; z-index: 2147483600; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.72); font-family: Inter, system-ui, sans-serif; }
    .dxtv-sheet { width: min(640px, 86vw); max-height: 84vh; overflow: auto; padding: 28px 30px; border-radius: 14px; background: #1c1c1c; color: #fff; box-shadow: 0 24px 80px rgba(0,0,0,.6); }
    .dxtv-sheet h2 { margin: 0 0 10px; font-size: 24px; font-weight: 700; }
    .dxtv-sheet p { margin: 0 0 18px; color: #c8c8c8; font-size: 16px; line-height: 1.5; white-space: pre-line; }
    .dxtv-sheet input[type=text] { width: 100%; box-sizing: border-box; margin: 0 0 18px; padding: 12px 14px; border: 2px solid #444; border-radius: 8px; background: #111; color: #fff; font-size: 17px; }
    .dxtv-sheet input[type=text]:focus { border-color: #fff; outline: none; }
    .dxtv-buttons { display: flex; flex-wrap: wrap; gap: 12px; justify-content: flex-end; }
    .dxtv-btn { padding: 11px 22px; border: 0; border-radius: 8px; background: rgba(255,255,255,.14); color: #fff; font: 600 16px Inter, system-ui, sans-serif; cursor: pointer; transition: transform .15s, background-color .15s; }
    .dxtv-btn:focus { outline: none; background: #fff; color: #000; transform: scale(1.06); }
    .dxtv-row { display: flex; align-items: center; justify-content: space-between; gap: 18px; width: 100%; margin: 0 0 8px; padding: 14px 16px; border: 0; border-radius: 10px; background: rgba(255,255,255,.06); color: #fff; text-align: left; font: 500 16px Inter, system-ui, sans-serif; cursor: pointer; }
    .dxtv-group { margin: 22px 0 8px; font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #8d8d96; }
    .dxtv-sheet h2 + .dxtv-group { margin-top: 6px; }
    .dxtv-row:focus { outline: none; background: #fff; color: #111; transform: scale(1.015); }
    .dxtv-row small { display: block; margin-top: 4px; color: #9a9a9a; font-size: 13px; line-height: 1.4; }
    .dxtv-row:focus small { color: #555; }
    .dxtv-row[data-type="select"]:focus b::before { content: "‹"; margin-right: 10px; }
    .dxtv-row[data-type="select"]:focus b::after { content: "›"; margin-left: 10px; }
    .dxtv-row b { flex: none; color: #e50914; font-weight: 700; }
    .dxtv-settings-entry { margin: 0 0 24px; }
    .dxtv-qr { display: block; width: 220px; height: 220px; margin: 0 auto 18px; border-radius: 8px; background: #fff; }
    /* No streaming server runs on the TV itself (debrid streams don't need one): no nagging bar */
    [class*="board-warning-container"] { display: none !important; }
    .dxtv-toast { position: fixed; left: 50%; bottom: 48px; z-index: 2147483600; transform: translateX(-50%); padding: 14px 22px; border-radius: 10px; background: rgba(20,20,20,.94); color: #fff; font: 500 16px Inter, system-ui, sans-serif; box-shadow: 0 10px 40px rgba(0,0,0,.5); }
  `;
  function ensureStyle() {
    if (document.getElementById("dxtv-style")) return;
    const style = document.createElement("style");
    style.id = "dxtv-style";
    style.textContent = STYLE;
    (document.head || document.documentElement).append(style);
  }

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let openModal = null;

  // Resolves with the button index (or { button, value } when there's an input); -1 when dismissed
  async function dialog({ title, message, buttons, input, qr }) {
    message = forDevice(message);
    ensureStyle();
    closeModal();
    // One dialog at a time: Stremio's own (a promotion, an addon to install) goes first, since it
    // holds on to the remote's focus while it's open
    while (document.querySelector('[class*="modal-container"]')) await new Promise((r) => setTimeout(r, 400));
    // (where the remote was before: it goes back there when the dialog closes)
    const before = document.activeElement;
    return new Promise((resolve) => {
      const el = document.createElement("div");
      el.className = "dxtv-modal";
      el.innerHTML = `<div class="dxtv-sheet" role="dialog">
        <h2>${esc(title)}</h2>${message ? `<p>${esc(String(message).replace(/<[^>]+>/g, ""))}</p>` : ""}
        ${qr ? `<svg class="dxtv-qr" viewBox="-4 -4 37 37" aria-hidden="true"><path d="${qr}"/></svg>` : ""}
        ${input != null ? `<input type="text" aria-label="${esc(title)}" value="${esc(input)}">` : ""}
        <div class="dxtv-buttons">${buttons.map((b, i) => `<button class="dxtv-btn" data-i="${i}">${esc(b)}</button>`).join("")}</div>
      </div>`;
      const field = el.querySelector("input");
      const finish = (i) => {
        const had = el.contains(document.activeElement);
        el.remove();
        if (openModal && openModal.el === el) openModal = null;
        if (had && before && before !== document.body && before.isConnected) before.focus({ preventScroll: true });
        resolve(input != null ? { button: i, value: field ? field.value : "" } : i);
      };
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-i]");
        if (b) finish(Number(b.dataset.i));
      });
      document.body.append(el);
      openModal = { el, dismiss: () => finish(-1) };
      const first = field || el.querySelector(".dxtv-btn");
      first.focus();
      // a dialog of Stremio's that just closed hands focus back a moment later: take it again
      for (const ms of [150, 450]) setTimeout(() => { if (el.isConnected && !el.contains(document.activeElement)) first.focus(); }, ms);
    });
  }

  function closeModal() {
    if (openModal) openModal.dismiss();
  }

  // Left and Right on a row of Hank settings change it (settingsSheet). Here on window, before the
  // plugin's arrow keys (on document), which would move the selection off the row instead
  window.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const row = e.target.closest && e.target.closest(".dxtv-modal .dxtv-row[data-type]");
    const sheet = row && row.closest(".dxtv-modal");
    if (!sheet || !sheet.step || !/^(toggle|select)$/.test(row.dataset.type)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    sheet.step(row, e.key === "ArrowRight" ? 1 : -1);
  }, true);

  function toast(text, ms = 4500) {
    // Behind the phone app's own screens the page can't be seen: the app shows it
    if (window.__dxbiEngine && bridge.toast) { bridge.toast(TOKEN, String(text)); return; }
    ensureStyle();
    document.querySelectorAll(".dxtv-toast").forEach((n) => n.remove());
    const el = document.createElement("div");
    el.className = "dxtv-toast";
    el.textContent = text;
    document.body.append(el);
    setTimeout(() => el.remove(), ms);
  }

  // ---------------------------------------------------------------------------
  // Streaming server: a TV has none of its own, and torrents need one. dx.bi or Stremio running on
  // a computer on the same network has one (it listens on the network), so the app looks for it.
  // ---------------------------------------------------------------------------
  let serversWaiting = null;
  let playHereOnce = null; // the one stream chosen to play on this TV when no server turned up
  tv.serversFound = (urls) => {
    if (serversWaiting) serversWaiting(Array.isArray(urls) ? urls : []);
    serversWaiting = null;
  };
  const scanForServers = () => new Promise((resolve) => {
    serversWaiting = resolve;
    setTimeout(() => { if (serversWaiting === resolve) tv.serversFound([]); }, 25000);
    native.findServers();
  });

  async function useServer(url) {
    const { getState, dispatch } = core();
    if (!getState || !dispatch) return false;
    const ctx = await getState("ctx");
    const known = ((ctx && ctx.streamingServerUrls) || []).some((s) => (s && s.url ? s.url : s) === url);
    if (!known) dispatch({ action: "Ctx", args: { action: "AddServerUrl", args: url } });
    dispatch({ action: "Ctx", args: { action: "UpdateSettings", args: { ...ctx.profile.settings, streamingServerUrl: url } } });
    return true;
  }

  const serverName = (url) => /\/\/127\.0\.0\.1:/.test(url) ? t("This TV (Stremio's app)") : url.replace(/^http:\/\/|\/$/g, "");

  // Resolves true once a server has been picked. `playHere`: a stream is waiting, so if there's no
  // server the choice to let this TV play it is still there
  async function findServer(playHere) {
    for (;;) {
      toast(t("Looking for Hank on your network…"), 6000);
      const urls = await scanForServers();
      document.querySelectorAll(".dxtv-toast").forEach((n) => n.remove());
      if (!urls.length) {
        const again = await dialog({
          title: t("No streaming server found"),
          message: t("Open Hank or Stremio on a computer connected to the same network as this TV, leave it running, then try again. On Windows, it also has to be allowed through the firewall on private networks.\n\nDebrid streams play without a streaming server."),
          buttons: playHere ? [t("Try again"), t("Play it on this TV"), t("Close")] : [t("Try again"), t("Close")],
        });
        if (again === 0) continue;
        if (playHere && again === 1) playHere();
        return false;
      }
      const pick = await dialog({
        title: urls.length === 1 ? t("Streaming server found") : t("Streaming servers found"),
        message: t("Torrents will play through the one you pick. Keep it running while you watch."),
        buttons: [...urls.map(serverName), t("Cancel")],
      });
      if (pick < 0 || pick >= urls.length) return false;
      const ok = await useServer(urls[pick]);
      toast(ok ? t("Using the streaming server at {server}", { server: serverName(urls[pick]) }) : t("Couldn't change the streaming server. Try again from Settings."), 5000);
      return ok;
    }
  }

  // Report a problem: a description typed with the remote, then the plugin's report goes to the developer
  const reportProblem = tv.reportProblem = async () => {
    const dx = window.__dxbi;
    if (!dx || !dx.report) { toast(t("Hank hasn't finished loading yet. Try again in a moment.")); return; }
    const r = await dialog({
      title: t("Report a problem"),
      message: t("What went wrong, and what were you doing? Hank adds its version, this TV's model, your settings, addon names and recent errors. No passwords, keys or stream links are sent."),
      buttons: [t("Send report"), t("Cancel")],
      input: "",
    });
    if (!r || r.button !== 0) return;
    await sendReport(r.value || "");
  };
  const sendReport = async (text) => {
    toast(t("Sending…"), 8000);
    try {
      const code = await dx.report.send(text);
      document.querySelectorAll(".dxtv-toast").forEach((n) => n.remove());
      await dialog({ title: t("Report sent"), message: t("Thanks! Your report code is {code}.\nPost it in Hank's Discord (#bug-reports) so it can be matched to you.", { code }), buttons: [t("OK")] });
    } catch (err) {
      document.querySelectorAll(".dxtv-toast").forEach((n) => n.remove());
      const next = await dialog({ title: t("Couldn't send the report"), message: (err && err.message) || t("Try again in a moment."), buttons: [t("Try again"), t("Cancel")] });
      if (next && next.button === 0) await sendReport(text);
    }
  };

  // Support dx.bi: many TVs have no browser, so a TV shows a code for the phone instead of a link
  const DONATE_URL = "https://buymeacoffee.com/notdxbi";
  const DONATE_QR = "M0 0h7v1h-7zM8 0h1v1h-1zM10 0h2v1h-2zM13 0h1v1h-1zM17 0h4v1h-4zM22 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM12 1h2v1h-2zM22 1h1v1h-1zM28 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h1v1h-1zM12 2h4v1h-4zM20 2h1v1h-1zM22 2h1v1h-1zM24 2h3v1h-3zM28 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h1v1h-1zM11 3h2v1h-2zM15 3h1v1h-1zM18 3h1v1h-1zM20 3h1v1h-1zM22 3h1v1h-1zM24 3h3v1h-3zM28 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM8 4h1v1h-1zM11 4h1v1h-1zM15 4h2v1h-2zM19 4h2v1h-2zM22 4h1v1h-1zM24 4h3v1h-3zM28 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h2v1h-2zM12 5h2v1h-2zM17 5h3v1h-3zM22 5h1v1h-1zM28 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h7v1h-7zM9 7h5v1h-5zM16 7h3v1h-3zM20 7h1v1h-1zM2 8h6v1h-6zM10 8h1v1h-1zM13 8h1v1h-1zM18 8h1v1h-1zM21 8h1v1h-1zM23 8h4v1h-4zM28 8h1v1h-1zM0 9h6v1h-6zM7 9h2v1h-2zM14 9h1v1h-1zM17 9h2v1h-2zM21 9h1v1h-1zM25 9h4v1h-4zM0 10h2v1h-2zM3 10h2v1h-2zM6 10h2v1h-2zM13 10h3v1h-3zM18 10h2v1h-2zM24 10h1v1h-1zM0 11h1v1h-1zM3 11h1v1h-1zM10 11h2v1h-2zM17 11h1v1h-1zM20 11h1v1h-1zM25 11h2v1h-2zM28 11h1v1h-1zM0 12h4v1h-4zM5 12h2v1h-2zM8 12h3v1h-3zM16 12h1v1h-1zM18 12h1v1h-1zM20 12h4v1h-4zM27 12h2v1h-2zM0 13h3v1h-3zM9 13h3v1h-3zM17 13h3v1h-3zM25 13h2v1h-2zM0 14h2v1h-2zM3 14h1v1h-1zM6 14h2v1h-2zM9 14h2v1h-2zM12 14h1v1h-1zM15 14h1v1h-1zM17 14h2v1h-2zM20 14h1v1h-1zM23 14h1v1h-1zM25 14h3v1h-3zM0 15h5v1h-5zM9 15h5v1h-5zM17 15h3v1h-3zM22 15h1v1h-1zM24 15h1v1h-1zM26 15h2v1h-2zM1 16h1v1h-1zM4 16h1v1h-1zM6 16h3v1h-3zM10 16h1v1h-1zM13 16h1v1h-1zM15 16h1v1h-1zM18 16h1v1h-1zM21 16h1v1h-1zM25 16h1v1h-1zM28 16h1v1h-1zM0 17h2v1h-2zM3 17h2v1h-2zM8 17h3v1h-3zM12 17h3v1h-3zM16 17h3v1h-3zM20 17h1v1h-1zM24 17h1v1h-1zM28 17h1v1h-1zM0 18h1v1h-1zM4 18h1v1h-1zM6 18h1v1h-1zM8 18h2v1h-2zM13 18h1v1h-1zM15 18h1v1h-1zM17 18h1v1h-1zM23 18h1v1h-1zM25 18h1v1h-1zM27 18h1v1h-1zM0 19h1v1h-1zM2 19h1v1h-1zM4 19h1v1h-1zM7 19h3v1h-3zM13 19h1v1h-1zM17 19h1v1h-1zM19 19h1v1h-1zM22 19h2v1h-2zM26 19h1v1h-1zM28 19h1v1h-1zM0 20h2v1h-2zM4 20h1v1h-1zM6 20h2v1h-2zM10 20h2v1h-2zM13 20h3v1h-3zM17 20h1v1h-1zM19 20h7v1h-7zM27 20h1v1h-1zM9 21h1v1h-1zM13 21h2v1h-2zM17 21h2v1h-2zM20 21h1v1h-1zM24 21h1v1h-1zM26 21h1v1h-1zM0 22h7v1h-7zM8 22h2v1h-2zM13 22h1v1h-1zM17 22h1v1h-1zM19 22h2v1h-2zM22 22h1v1h-1zM24 22h1v1h-1zM26 22h3v1h-3zM0 23h1v1h-1zM6 23h1v1h-1zM8 23h4v1h-4zM13 23h2v1h-2zM16 23h5v1h-5zM24 23h3v1h-3zM0 24h1v1h-1zM2 24h3v1h-3zM6 24h1v1h-1zM8 24h3v1h-3zM13 24h2v1h-2zM17 24h8v1h-8zM26 24h1v1h-1zM28 24h1v1h-1zM0 25h1v1h-1zM2 25h3v1h-3zM6 25h1v1h-1zM8 25h1v1h-1zM11 25h2v1h-2zM14 25h1v1h-1zM16 25h1v1h-1zM21 25h2v1h-2zM25 25h3v1h-3zM0 26h1v1h-1zM2 26h3v1h-3zM6 26h1v1h-1zM8 26h1v1h-1zM12 26h1v1h-1zM14 26h1v1h-1zM16 26h3v1h-3zM20 26h3v1h-3zM24 26h3v1h-3zM28 26h1v1h-1zM0 27h1v1h-1zM6 27h1v1h-1zM11 27h1v1h-1zM15 27h1v1h-1zM19 27h3v1h-3zM23 27h5v1h-5zM0 28h7v1h-7zM9 28h1v1h-1zM13 28h1v1h-1zM17 28h1v1h-1zM20 28h2v1h-2zM25 28h1v1h-1z";
  // About Hank: the same words as on the desktop, and a code to read the full texts on a phone
  const ABOUT_QR = "M0 0h7v1h-7zM8 0h1v1h-1zM13 0h6v1h-6zM22 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM8 1h1v1h-1zM11 1h2v1h-2zM16 1h1v1h-1zM19 1h2v1h-2zM22 1h1v1h-1zM28 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h2v1h-2zM12 2h1v1h-1zM14 2h2v1h-2zM17 2h1v1h-1zM20 2h1v1h-1zM22 2h1v1h-1zM24 2h3v1h-3zM28 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h3v1h-3zM12 3h5v1h-5zM18 3h2v1h-2zM22 3h1v1h-1zM24 3h3v1h-3zM28 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM9 4h2v1h-2zM12 4h7v1h-7zM22 4h1v1h-1zM24 4h3v1h-3zM28 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h3v1h-3zM13 5h2v1h-2zM17 5h1v1h-1zM19 5h1v1h-1zM22 5h1v1h-1zM28 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h7v1h-7zM10 7h2v1h-2zM14 7h2v1h-2zM17 7h2v1h-2zM20 7h1v1h-1zM0 8h2v1h-2zM4 8h3v1h-3zM10 8h1v1h-1zM12 8h1v1h-1zM15 8h1v1h-1zM17 8h1v1h-1zM19 8h2v1h-2zM23 8h1v1h-1zM25 8h4v1h-4zM2 9h1v1h-1zM4 9h1v1h-1zM7 9h1v1h-1zM14 9h3v1h-3zM18 9h1v1h-1zM21 9h8v1h-8zM1 10h7v1h-7zM9 10h2v1h-2zM14 10h2v1h-2zM18 10h1v1h-1zM20 10h1v1h-1zM22 10h2v1h-2zM28 10h1v1h-1zM0 11h4v1h-4zM7 11h3v1h-3zM12 11h1v1h-1zM16 11h4v1h-4zM22 11h4v1h-4zM27 11h2v1h-2zM0 12h2v1h-2zM5 12h3v1h-3zM11 12h1v1h-1zM13 12h2v1h-2zM17 12h1v1h-1zM20 12h2v1h-2zM27 12h1v1h-1zM10 13h1v1h-1zM12 13h1v1h-1zM14 13h2v1h-2zM19 13h1v1h-1zM22 13h7v1h-7zM1 14h1v1h-1zM3 14h5v1h-5zM9 14h7v1h-7zM20 14h4v1h-4zM25 14h2v1h-2zM28 14h1v1h-1zM0 15h1v1h-1zM2 15h3v1h-3zM7 15h1v1h-1zM11 15h1v1h-1zM13 15h1v1h-1zM16 15h6v1h-6zM27 15h2v1h-2zM1 16h1v1h-1zM3 16h2v1h-2zM6 16h1v1h-1zM8 16h2v1h-2zM12 16h2v1h-2zM15 16h1v1h-1zM17 16h2v1h-2zM20 16h1v1h-1zM23 16h1v1h-1zM27 16h1v1h-1zM0 17h1v1h-1zM2 17h1v1h-1zM5 17h1v1h-1zM7 17h3v1h-3zM13 17h4v1h-4zM20 17h1v1h-1zM22 17h4v1h-4zM27 17h2v1h-2zM2 18h5v1h-5zM10 18h1v1h-1zM15 18h3v1h-3zM20 18h1v1h-1zM26 18h1v1h-1zM28 18h1v1h-1zM7 19h4v1h-4zM12 19h1v1h-1zM14 19h1v1h-1zM17 19h2v1h-2zM20 19h2v1h-2zM23 19h2v1h-2zM27 19h2v1h-2zM0 20h7v1h-7zM8 20h1v1h-1zM11 20h1v1h-1zM13 20h3v1h-3zM17 20h2v1h-2zM20 20h6v1h-6zM28 20h1v1h-1zM8 21h1v1h-1zM10 21h1v1h-1zM12 21h1v1h-1zM15 21h2v1h-2zM19 21h2v1h-2zM24 21h1v1h-1zM28 21h1v1h-1zM0 22h7v1h-7zM9 22h1v1h-1zM11 22h5v1h-5zM19 22h2v1h-2zM22 22h1v1h-1zM24 22h3v1h-3zM28 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM8 23h2v1h-2zM11 23h1v1h-1zM13 23h1v1h-1zM15 23h3v1h-3zM19 23h2v1h-2zM24 23h1v1h-1zM0 24h1v1h-1zM2 24h3v1h-3zM6 24h1v1h-1zM8 24h3v1h-3zM12 24h2v1h-2zM17 24h9v1h-9zM27 24h1v1h-1zM0 25h1v1h-1zM2 25h3v1h-3zM6 25h1v1h-1zM9 25h2v1h-2zM13 25h6v1h-6zM21 25h1v1h-1zM28 25h1v1h-1zM0 26h1v1h-1zM2 26h3v1h-3zM6 26h1v1h-1zM9 26h1v1h-1zM15 26h2v1h-2zM18 26h4v1h-4zM25 26h4v1h-4zM0 27h1v1h-1zM6 27h1v1h-1zM8 27h2v1h-2zM12 27h1v1h-1zM14 27h5v1h-5zM20 27h3v1h-3zM24 27h2v1h-2zM27 27h2v1h-2zM0 28h7v1h-7zM8 28h1v1h-1zM11 28h1v1h-1zM13 28h3v1h-3zM17 28h1v1h-1zM20 28h6v1h-6zM27 28h1v1h-1z"; // https://github.com/Kellogs12/hank#legal
  tv.about = () => {
    const about = window.__dxbi && window.__dxbi.about;
    if (!about) return;
    dialog({
      title: `Hank ${about.version}`,
      message: [...about.text(), t("Scan this with your phone for the terms, privacy policy, licence and source code, or go to {link}", { link: "github.com/Kellogs12/hank" })].join(" "),
      qr: ABOUT_QR, buttons: [t("Done")],
    });
  };
  const donate = () => {
    if (PHONE) { native.openExternal(DONATE_URL); return; }
    dialog({ title: t("Support Hank"), message: t("Scan this with your phone, or go to {link}", { link: "buymeacoffee.com/notdxbi" }), qr: DONATE_QR, buttons: [t("Done")] });
  };

  // dx.bi's settings: an entry at the top of Stremio's Settings, opening a list made for the remote
  // Options for dx.bi's in-page player, which the TV doesn't use (it has its own player)
  const DESKTOP_ONLY = new Set(["playerExtras", "enhance", "seekPreviews", "subtitleStyle", "subtitleFont", "subtitleCustomFont",
    "convertVideo", "subtitlesStart", "hdrSubtitles", "pictureSound", "streamStats", "preloadNext", "skipFiller",
    "rememberPlayback", "playerKeys", "pip", "externalPlayer", "remainingTime"]);

  function settingsSheet() {
    const plugin = PLUGIN.replace(/\.plugin\.js$/, "");
    // (no remote on a phone, so no highlight for it)
    const schema = (schemas[plugin] || []).filter((o) => !DESKTOP_ONLY.has(o.key) && !(PHONE && o.key === "focusColour"))
      .map((o) => ({ ...o, label: forDevice(o.label), description: forDevice(o.description) }));
    ensureStyle();
    closeModal();
    const before = document.activeElement; // the remote goes back there on closing, as with dialog()
    const el = document.createElement("div");
    el.className = "dxtv-modal";
    const dismiss = () => {
      el.remove();
      openModal = null;
      if (before && before !== document.body && before.isConnected) before.focus({ preventScroll: true });
    };
    const values = () => readSettings(plugin);
    const shown = (o, v) => {
      if (o.type === "toggle") return v ? t("On") : t("Off");
      if (o.type === "select") return ((o.options || []).find((x) => x.value === v) || {}).label || v;
      return v ? t("Set") : t("Not set");
    };
    const render = (focusKey) => {
      const current = values();
      el.innerHTML = `<div class="dxtv-sheet" role="dialog"><h2>${esc(t("Hank settings"))}</h2>
        ${schema.map((o, i) => {
          const v = current[o.key] === undefined ? o.defaultValue : current[o.key];
          // a heading wherever a new group of settings starts
          const heading = o.group && o.group !== (schema[i - 1] || {}).group ? `<h3 class="dxtv-group">${esc(o.group)}</h3>` : "";
          return `${heading}<button class="dxtv-row" data-key="${esc(o.key)}" data-type="${esc(o.type)}"><span>${esc(o.label)}${o.description ? `<small>${esc(o.description)}</small>` : ""}</span><b>${esc(shown(o, v))}</b></button>`;
        }).join("")}
        <div class="dxtv-buttons"><button class="dxtv-btn" data-close>${esc(t("Done"))}</button></div></div>`;
      const target = (focusKey && el.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)) || el.querySelector(".dxtv-row, .dxtv-btn");
      if (target) target.focus();
    };
    // OK moves a choice on one place and flips a switch; Left and Right go either way (with OK
    // alone, one place back meant going round every option). step: 0 for OK, -1 or 1 for the arrows
    const change = async (row, step) => {
      const o = schema.find((x) => x.key === row.dataset.key);
      const current = values();
      const v = current[o.key] === undefined ? o.defaultValue : current[o.key];
      if (o.type === "toggle") {
        const on = step ? step > 0 : !v;
        if (on === !!v) return;
        await api.saveSetting(plugin, o.key, on);
      } else if (o.type === "select") {
        const options = o.options || [];
        const next = options[(options.findIndex((x) => x.value === v) + (step || 1) + options.length) % options.length];
        if (next) await api.saveSetting(plugin, o.key, next.value);
      } else if (step) {
        return; // text: only OK opens it
      } else {
        el.style.display = "none";
        openModal = null;
        const r = await dialog({ title: o.label, message: o.description || "", buttons: [t("Save"), t("Cancel")], input: v || "" });
        el.style.display = "";
        openModal = { el, dismiss };
        if (r && r.button === 0) await api.saveSetting(plugin, o.key, r.value.trim());
      }
      render(o.key);
    };
    el.step = change;
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) { closeModal(); return; }
      const row = e.target.closest("[data-key]");
      if (row) change(row, 0);
    });
    document.body.append(el);
    openModal = { el, dismiss };
    render();
  }

  // dx.bi's phone app draws the same list itself: what's in it, and saving a change
  tv.settings = () => {
    const plugin = PLUGIN.replace(/\.plugin\.js$/, "");
    const values = readSettings(plugin);
    return (schemas[plugin] || []).filter((o) => !DESKTOP_ONLY.has(o.key) && o.key !== "focusColour").map((o) => ({
      key: o.key,
      type: o.type,
      label: forDevice(o.label),
      description: forDevice(o.description || ""),
      group: o.group || "",
      options: (o.options || []).map((x) => ({ value: x.value, label: x.label })),
      value: values[o.key] === undefined ? o.defaultValue : values[o.key],
    }));
  };
  tv.saveSetting = (key, value) => api.saveSetting(PLUGIN.replace(/\.plugin\.js$/, ""), key, value);

  // One row of the entries in Stremio's Settings: what it is, a line about it, and what pressing it does
  const entryRow = (name, about, action) => `<span>${esc(t(name))}<small>${esc(t(about))}</small></span><b>${esc(t(action))}</b>`;

  function ensureSettingsEntry() {
    if (!/^#\/settings/.test(location.hash)) return;
    // also in Settings' own list (General, Interface… Shortcuts), where people look for it
    const shortcuts = document.querySelector('[class*="settings-container"] [data-section="shortcuts"], [class*="settings-content"] [data-section="shortcuts"]');
    if (shortcuts && !shortcuts.parentElement.querySelector(".dxtv-side")) {
      const side = document.createElement("div");
      side.className = `${shortcuts.className} dxtv-side`;
      side.tabIndex = 0;
      side.title = "Hank";
      side.textContent = "Hank";
      side.addEventListener("click", settingsSheet);
      side.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); settingsSheet(); } });
      shortcuts.after(side);
    }
    const content = document.querySelector('[class*="settings-content"] [class*="sections-container"]');
    if (!content || content.querySelector(".dxtv-settings-entry")) return;
    ensureStyle();
    const entry = document.createElement("button");
    entry.className = "dxtv-row dxtv-settings-entry";
    entry.innerHTML = entryRow("Hank settings", "Look, Home rows, previews, trailers, reviews, sounds and more", "Open");
    entry.addEventListener("click", settingsSheet);
    const problem = document.createElement("button");
    problem.className = "dxtv-row dxtv-settings-entry";
    problem.innerHTML = entryRow("Report a problem", "Sends Hank's developer the details that help fix it (no passwords, keys or stream links)", "Report");
    problem.addEventListener("click", reportProblem);
    const server = document.createElement("button");
    server.className = "dxtv-row dxtv-settings-entry";
    server.innerHTML = forDevice(entryRow("Streaming server", "Torrents play through Hank running on a computer on your network, or on this TV if you switch on Play torrents on this TV (Hank settings). Debrid streams don't need either", "Find"));
    server.addEventListener("click", () => findServer());
    const who = document.createElement("button");
    who.className = "dxtv-row dxtv-settings-entry";
    who.innerHTML = entryRow("Who's watching?", "Add viewers and switch between them. Each viewer has their own library and Continue Watching", "Open");
    who.addEventListener("click", () => { if (window.__dxbi && window.__dxbi.whoIsWatching) window.__dxbi.whoIsWatching.open(); });
    const layout = document.createElement("button");
    layout.className = "dxtv-row dxtv-settings-entry";
    layout.innerHTML = entryRow("Customise Home", "Move, hide or rename Home's rows, whichever addon they come from", "Open");
    layout.addEventListener("click", () => { if (window.__dxbi && window.__dxbi.homeLayout) window.__dxbi.homeLayout.open(); });
    const support = document.createElement("button");
    support.className = "dxtv-row dxtv-settings-entry";
    support.innerHTML = entryRow("Support Hank", "Hank is free. If you enjoy it, you can buy its developer a coffee", "Open");
    support.addEventListener("click", donate);
    const about = document.createElement("button");
    about.className = "dxtv-row dxtv-settings-entry";
    about.innerHTML = entryRow("About Hank", "Version, terms, privacy and licences", "Open");
    about.addEventListener("click", () => tv.about());
    content.prepend(entry, who, layout, server, problem, support, about);
  }

  // ---------------------------------------------------------------------------
  // Playback: every stream plays in the app's native player. Stremio's own player screen stays
  // underneath, silent, so its watch progress (Continue Watching, watched marks) keeps working.
  // ---------------------------------------------------------------------------
  let handoff = null; // { hash, video id } of the stream the native player has

  // Stremio's in-page video never plays while the native player has the stream
  const realPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (handoff && /^#\/player\//.test(location.hash)) {
      this.muted = true;
      try { this.pause(); } catch (_) { /* not ready */ }
      return Promise.resolve();
    }
    return realPlay.apply(this, arguments);
  };

  function silenceWebPlayer() {
    document.querySelectorAll('[class*="player-container"] video').forEach((v) => {
      v.muted = true;
      if (!v.paused) v.pause();
    });
  }

  // Into dx.bi's own log, which Report a problem sends: what the native player was given and how it
  // ended (on its own the console isn't in a report, so a stream that wouldn't play left no trace)
  function note(text) {
    try {
      const dx = window.__dxbi;
      if (dx && typeof dx.note === "function") dx.note(`[TV] ${text}`);
      else console.info("[Hank TV]", text);
    } catch (_) { /* never in the way */ }
  }

  // What kind of stream, for the log: no address, only what helps tell why one didn't play
  function describeStream(stream, url, torrent, headers) {
    const name = String((stream.behaviorHints && stream.behaviorHints.filename) || (url || "").split("?")[0].split("/").pop() || "");
    const ext = (name.match(/\.(mkv|mp4|m4v|avi|webm|ts|m3u8|mpd|mov)$/i) || [])[1] || "?";
    let host = "?";
    try { host = new URL(url).host; } catch (_) { /* no address yet */ }
    const tags = [
      torrent ? "torrent" : /^(127\.0\.0\.1|localhost)/.test(host) ? "local" : "http",
      `file .${ext.toLowerCase()}`,
      `host ${host}`,
      Object.keys(headers || {}).length ? `headers ${Object.keys(headers).join("/")}` : "",
      stream.behaviorHints && stream.behaviorHints.notWebReady ? "notWebReady" : "",
      /\b(hevc|x265|h\.?265)\b/i.test(`${stream.title || ""} ${stream.name || ""} ${name}`) ? "hevc" : "",
      /\b(dv|dovi|dolby.?vision)\b/i.test(`${stream.title || ""} ${stream.name || ""} ${name}`) ? "dv" : "",
      /\b(dts|truehd|atmos)\b/i.test(`${stream.title || ""} ${stream.name || ""} ${name}`) ? "dts/truehd" : "",
    ];
    return tags.filter(Boolean).join(", ");
  }

  function dispatch(action) {
    const d = core().dispatch;
    if (!d) return;
    try { d(action, "player"); } catch (err) { console.warn("[Hank TV] dispatch failed", err); }
  }

  async function playerState() {
    const get = core().getState;
    if (!get) return null;
    try { return await get("player"); } catch (_) { return null; }
  }

  function subtitleLabel(lang) {
    // (OpenSubtitles' own code, which Intl doesn't know)
    if (/^pob$/i.test(lang || "")) return t("Portuguese (Brazil)");
    // (named in Hank's own language: the native player lists them)
    const ui = window.__dxbi && window.__dxbi.language ? window.__dxbi.language() : "en";
    try { return new Intl.DisplayNames([ui], { type: "language" }).of(lang) || lang; } catch (_) { return lang; }
  }

  // Stremio's own settings (Settings → Player): the languages to start a video in
  async function profileSettings() {
    try {
      const ctx = await core().getState("ctx");
      return (ctx && ctx.profile && ctx.profile.settings) || {};
    } catch (_) {
      return {};
    }
  }

  // One language, however it's written: "por" and "pt" are both Portuguese (and OpenSubtitles'
  // Brazilian Portuguese "pob" counts as Portuguese too)
  function sameLanguage(a, b) {
    if (!a || !b) return false;
    const norm = (x) => { x = String(x).toLowerCase(); return /^(pob|pb|pt-br)$/.test(x) ? "por" : x; };
    a = norm(a); b = norm(b);
    return a === b || subtitleLabel(a).toLowerCase() === subtitleLabel(b).toLowerCase();
  }

  // The subtitle language a video starts in: Stremio's (Settings → Player), unless dx.bi's
  // "Subtitles when a video starts" is Off
  async function startSubtitleLanguage() {
    const dx = window.__dxbi;
    if (dx && dx.settings && dx.settings.subtitlesStart === "off") return "";
    return (await profileSettings()).subtitlesLanguage || "";
  }

  // Subtitle addons answer a moment after the player opens, one after another, and the TV's player
  // only gets what had arrived by the hand-off (the desktop's list keeps filling in). Wait (up to
  // [ms]) for one in the start language, and for the list to stop growing, so a slower addon's
  // languages (a Bulgarian-only addon, say) make it into the subtitles menu too
  async function subtitlesSoon(state, language, hash, ms) {
    const subs = (s) => (s && s.subtitles || []).filter((x) => x && x.url);
    const has = (s) => !language || subs(s).some((x) => sameLanguage(x.lang, language));
    const until = Date.now() + ms;
    let count = subs(state).length;
    let changed = Date.now();
    while (Date.now() < until && location.hash === hash) {
      // (settled: the start language is there and nothing new came for a while)
      // (none at all after 2 s: no subtitle addons to wait for)
      if (has(state) && count > 0 && Date.now() - changed >= 1500) break;
      if (count === 0 && Date.now() - changed >= 2000) break;
      await new Promise((r) => setTimeout(r, 250));
      const next = await playerState();
      if (next) state = next;
      const n = subs(state).length;
      if (n !== count) { count = n; changed = Date.now(); }
    }
    return state;
  }

  // Addons can offer hundreds of subtitle files: keep up to three in the start language and English
  // and two in every other language (so every language is there, as on the desktop: a cap on the
  // total used to drop whole languages), the start language and English first. The first in the
  // start language is marked to switch on as the video starts
  async function pickSubtitles(list, language) {
    const preferred = language || (await profileSettings()).subtitlesLanguage || "";
    const rank = (lang) => (sameLanguage(lang, preferred) ? 0 : /^(eng|en)$/.test(lang) ? 1 : 2);
    const count = {};
    const out = [];
    let started = false;
    for (const sub of list.filter((x) => x && x.url).sort((a, b) => rank(a.lang || "") - rank(b.lang || ""))) {
      const lang = sub.lang || "";
      if ((count[lang] || 0) >= (rank(lang) < 2 ? 3 : 2)) continue;
      count[lang] = (count[lang] || 0) + 1;
      // "English", "English 2", "English 3"
      // (where it came from: the stream's own, or a subtitle addon's search by title, which may not fit this release)
      const pick = { url: sub.url, lang, label: subtitleLabel(lang) + (count[lang] > 1 ? ` ${count[lang]}` : ""), source: sub.source || "addon" };
      if (language && !started && sameLanguage(lang, language)) pick.start = started = true;
      out.push(pick);
      if (out.length >= 120) break;
    }
    return out;
  }

  // Whether Stremio's streaming server (on this TV, or a computer picked in Settings) is answering
  async function streamingServerUp() {
    // An iPhone: Stremio's page (https) isn't allowed to reach a server at an http:// address, so
    // Stremio always thinks it's offline there. The app asks the server itself
    if (bridge.serverUp) {
      const url = (await profileSettings()).streamingServerUrl;
      try { return !!url && !!(await bridge.serverUp(TOKEN, url)); } catch (_) { return false; }
    }
    try {
      const s = await core().getState("streaming_server");
      return !!(s && s.settings && s.settings.type === "Ready");
    } catch (_) {
      return false;
    }
  }

  // The audio and subtitle languages picked in Hank's player, per series, so its next episodes start
  // in them ("" for subtitles: turned off). { [metaId]: { audio, sub, t } }, the newest 300 series,
  // for each viewer (Who's watching?) on its own
  const tracksMemory = {
    key() {
      const dx = window.__dxbi;
      return dx && dx.viewers ? `dxbi.${dx.viewers.key("tracks")}` : "dxbi.tracks";
    },
    all() {
      try { return JSON.parse(localStorage.getItem(this.key()) || "{}") || {}; } catch (_) { return {}; }
    },
    get(metaId) {
      return (metaId && this.all()[metaId]) || null;
    },
    // picked: what the player says was chosen (null/undefined: left as it was)
    keep(metaId, audio, sub) {
      if (!metaId || (typeof audio !== "string" && typeof sub !== "string")) return;
      const all = this.all();
      const was = all[metaId] || {};
      all[metaId] = { audio: typeof audio === "string" && audio ? audio : was.audio, sub: typeof sub === "string" ? sub : was.sub, t: Date.now() };
      const ids = Object.keys(all).sort((a, b) => (all[b].t || 0) - (all[a].t || 0));
      for (const id of ids.slice(300)) delete all[id];
      try { localStorage.setItem(this.key(), JSON.stringify(all)); } catch (_) { /* storage full: just not remembered */ }
    },
  };

  // Scrobble hooks (dx.bi's scrobble.emit): start, pause and stop for Hank's own player
  const scrobbleEmit = (action, media, progress) => {
    const dx = window.__dxbi;
    if (dx && dx.scrobble) dx.scrobble.emit(action, media, progress);
  };
  const percent = (timeMs, durationMs) => (durationMs > 0 ? (timeMs / durationMs) * 100 : 0);

  async function startHandoff() {
    const hash = location.hash;
    if (!/^#\/player\//.test(hash) || (handoff && handoff.hash === hash)) return;
    handoff = { hash, pending: true };
    let state = null;
    // With no streaming server online, torrents play on the TV itself: nothing to wait for
    const serverUp = await streamingServerUp();
    // The player screen fills in over a moment: wait until the stream is known, and give the
    // title's details (name, episode, saved position) a few seconds more to arrive
    let known = 0;
    for (let i = 0; i < 60 && location.hash === hash; i++) {
      state = await playerState();
      const stream = state && state.selected && state.selected.stream;
      if (stream && stream.ytId) break;
      const streamKnown = stream && (stream.url || (state.stream && state.stream.type === "Ready") || stream.infoHash || stream.externalUrl);
      if (streamKnown) {
        known++;
        const metaReady = state.metaItem && state.metaItem.type !== "Loading";
        // A torrent's address comes from the streaming server, which can take a while to answer:
        // wait for it (up to ~10 s) before saying there's no server
        const waitingForServer = serverUp && !stream.url && stream.infoHash && !(state.stream && /^(Ready|Err)$/.test(state.stream.type));
        if ((metaReady && state.libraryItem !== undefined && !waitingForServer) || known >= (waitingForServer ? 40 : 12)) break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (location.hash !== hash || !state || !state.selected) { handoff = null; return; }
    const stream = state.selected.stream || {};
    // Trailers are YouTube videos, which Stremio plays through a streaming server (none on a TV).
    // dx.bi's trailer player shows them; only one whose owner forbids embedding goes to the YouTube app
    if (stream.ytId) {
      const youtube = () => native.openExternal(`https://www.youtube.com/watch?v=${encodeURIComponent(stream.ytId)}`);
      const dx = window.__dxbi;
      const meta = state.metaItem && state.metaItem.type === "Ready" ? state.metaItem.content : {};
      handoff = null;
      if (dx && dx.openTrailer) dx.openTrailer({ id: stream.ytId, start: 0, title: meta.name || t("Trailer"), logo: meta.logo, onFail: youtube });
      else youtube();
      history.back();
      return;
    }
    silenceWebPlayer();
    // Kids profiles: the plugin's block only covers the page, and this app's player would open over it
    const kidsPath = state.selected.metaRequest && state.selected.metaRequest.path;
    const restrict = window.__dxbi && window.__dxbi.restrict;
    if (restrict && restrict.kidsAge() && !(kidsPath && await restrict.decide(kidsPath.type, kidsPath.id).catch(() => false))) { handoff = null; return; }

    const ready = state.stream && state.stream.type === "Ready" && state.stream.content;
    // (for a torrent, Stremio gives a streaming server address even when none is running)
    let url = (ready && ready.url && (serverUp || !stream.infoHash) ? ready.url : null) || stream.url || null;
    // A torrent and no streaming server. dx.bi TV can download it itself, but only when that's switched
    // on in dx.bi settings (off by default: debrid, or a computer's streaming server, is the usual way);
    // otherwise the choice is offered for this stream
    let torrent = false;
    // (an iPhone can't download torrents itself: without a streaming server they can't play)
    // (an iPhone's page can't reach the server, so Stremio may not have made its address: made here)
    const server = bridge.serverUp && stream.infoHash ? (await profileSettings()).streamingServerUrl : "";
    if (!url && server && serverUp) {
      const trackers = [...(stream.announce || []), ...(stream.sources || [])].filter((x) => /^tracker:/.test(x)).map((x) => `tr=${encodeURIComponent(x.replace(/^tracker:/, ""))}`);
      url = `${server.replace(/\/?$/, "/")}${encodeURIComponent(stream.infoHash)}/${Number.isInteger(stream.fileIdx) ? stream.fileIdx : -1}${trackers.length ? `?${trackers.join("&")}` : ""}`;
    }
    if (!url && stream.infoHash && !bridge.torrentUrl) {
      handoff = null;
      if (location.hash === hash) history.back();
      toast(server
        ? t("Couldn't reach your streaming server ({server}). Check that Hank is running there, and that this iPhone is on the same network (or the same VPN, like Tailscale).", { server: server.replace(/^https?:\/\/|\/$/g, "") })
        : t("This is a torrent, and it needs a streaming server: set one in Settings, or pick a debrid stream."), 9000);
      return;
    }
    if (!url && stream.infoHash) {
      let onTv = playHereOnce === hash || readSettings(PLUGIN.replace(/\.plugin\.js$/, "")).tvTorrents === true;
      playHereOnce = null;
      // The phone app's screens cover the page, so the question below would be asked where nobody
      // can see it (the video just never started): the app asks instead
      if (!onTv && PHONE) {
        const choice = await native.askTorrent();
        if ((choice === 0 || choice === 1) && location.hash === hash) {
          onTv = true;
          if (choice === 1) native.saveSetting(PLUGIN.replace(/\.plugin\.js$/, ""), "tvTorrents", "true");
        } else {
          handoff = null;
          if (location.hash === hash) history.back();
          if (choice === null) toast(t("This is a torrent, and it needs a streaming server. Pick a debrid stream, set a streaming server in Profile → Playback, or turn on Hank settings → Player → Play torrents on this phone."), 9000);
          return;
        }
      }
      if (!onTv) {
        const choice = await dialog({
          title: t("This stream needs a streaming server"),
          message: t("It's a torrent, and this TV has no streaming server. Use the one in Hank or Stremio on a computer on your network, or let this TV download it itself (it connects to other people sharing the file).\n\nDebrid streams play without either. To always play torrents on this TV: Hank settings → Play torrents on this TV."),
          buttons: [t("Find one on my network"), t("Play it on this TV"), t("Cancel")],
        });
        if (choice === 1 && location.hash === hash) onTv = true;
        else {
          handoff = null;
          if (location.hash === hash) history.back();
          if (choice === 0) findServer(() => { playHereOnce = hash; location.hash = hash; });
          return;
        }
      }
      // (an addon's "sources" reach the player as "announce")
      const trackers = [...(stream.announce || []), ...(stream.sources || [])].filter((x) => /^tracker:/.test(x)).map((x) => x.replace(/^tracker:/, ""));
      const name = (stream.behaviorHints && stream.behaviorHints.filename) || "";
      url = native.torrentUrl(JSON.stringify({ infoHash: stream.infoHash, fileIdx: Number.isInteger(stream.fileIdx) ? stream.fileIdx : -1, trackers, name })) || null;
      torrent = !!url;
      if (!url) {
        handoff = null;
        history.back();
        toast(t("Couldn't start the torrent. Try another stream."), 5000);
        return;
      }
    }
    if (!url && stream.externalUrl) {
      handoff = null;
      // A link to another of Stremio's own pages ("detail/movie/tt…", stremio:///detail/…): that page,
      // in place of this player screen. It used to go to Android as an outside link and open nothing
      const inside = /^(?:stremio:\/\/\/?|#?\/?)((?:detail|discover|library|search|addons)\/.*)$/.exec(stream.externalUrl);
      if (inside) location.replace(`#/${inside[1]}`);
      else {
        native.openExternal(stream.externalUrl);
        history.back();
      }
      return;
    }
    if (!url) { handoff = null; return; }

    const meta = state.metaItem && state.metaItem.type === "Ready" ? state.metaItem.content : (state.metaItem && state.metaItem.content) || {};
    const videoId = state.selected.streamRequest && state.selected.streamRequest.path && state.selected.streamRequest.path.id;
    const video = (meta.videos || []).find((v) => v.id === videoId);
    const lib = state.libraryItem && state.libraryItem.state;
    const resumeMs = lib && lib.video_id === videoId && lib.timeOffset > 0 ? lib.timeOffset : 0;
    const headers = (stream.behaviorHints && stream.behaviorHints.proxyHeaders && stream.behaviorHints.proxyHeaders.request) || {};
    const episode = video && video.season != null ? t("S{season} E{episode}", { season: video.season, episode: video.episode }) + (video.title || video.name ? ` · ${video.title || video.name}` : "") : "";

    const profile = await profileSettings();
    // A series: the languages picked in its earlier episodes come first
    const seriesId = video && video.season != null ? meta.id || (state.selected.metaRequest && state.selected.metaRequest.path && state.selected.metaRequest.path.id) : null;
    const kept = tracksMemory.get(seriesId);
    const subtitleLanguage = kept && typeof kept.sub === "string" ? kept.sub : await startSubtitleLanguage();
    const audioLanguage = (kept && kept.audio) || profile.audioLanguage || "";
    // Skip intro / recap / credits: the times dx.bi has for this episode (looked up while the player
    // gets ready, never holding it up for long). Meanwhile the subtitle addons get a moment to answer
    const metaPath = state.selected.metaRequest && state.selected.metaRequest.path;
    const dx = window.__dxbi;
    const [withSubtitles, skips] = await Promise.all([
      subtitlesSoon(state, subtitleLanguage, hash, 4000),
      dx && dx.skipSegments && videoId
        ? Promise.race([dx.skipSegments(meta.type || (metaPath && metaPath.type), meta.id || (metaPath && metaPath.id), videoId).catch(() => []), new Promise((r) => setTimeout(() => r([]), 4000))])
        : [],
    ]);
    if (location.hash !== hash) { handoff = null; return; }
    // the stream's own subtitle files first, then the subtitle addons'
    const subtitles = await pickSubtitles([
      ...(stream.subtitles || []).map((s) => ({ ...s, source: "stream" })),
      ...(withSubtitles.subtitles || []).map((s) => ({ ...s, source: "addon" })),
    ], subtitleLanguage);
    // (where the end credits start, in seconds: stopped past there counts as finished)
    const credits = (skips || []).find((s) => s && s.type === "credits");
    const media = metaPath && metaPath.id ? { type: metaPath.type, metaId: metaPath.id, videoId } : null;
    // (scrobbles start with the player's first report, which knows the length)
    handoff = { hash, videoId, seriesId, media, paused: true, scrobbled: false, started: Date.now(), creditsAt: credits && credits.start > 0 ? credits.start : 0 };
    tv.partyVideo = new NativeVideo();
    partySeen = "";
    note(`playing in Hank's player: ${describeStream(stream, url, torrent, headers)}`);
    native.play(JSON.stringify({
      hash,
      videoId,
      skips,
      torrent,
      autoSkip: (dx && dx.settings && dx.settings.autoSkip) || "off",
      clock: !(dx && dx.settings) || dx.settings.playerClock !== false,
      accent: await accentFor(meta),
      next: nextLink(state) ? { title: nextTitle(state.nextVideo), thumbnail: state.nextVideo.thumbnail || "" } : null,
      upNext: (dx && dx.settings && dx.settings.upNext) || "10",
      audioLanguage,
      sleepTimer: !(dx && dx.settings) || dx.settings.sleepTimer !== false,
      stillWatching: !(dx && dx.settings) || dx.settings.stillWatching !== false,
      // (empty: subtitles start off)
      subtitleLanguage,
      // Stremio's subtitle settings (Settings → Player), drawn the same way by the native player
      subtitleStyle: {
        size: profile.subtitlesSize,
        offset: profile.subtitlesOffset,
        bold: profile.subtitlesBold,
        text: profile.subtitlesTextColor,
        background: profile.subtitlesBackgroundColor,
        outline: profile.subtitlesOutlineColor,
        opacity: profile.subtitlesOpacity,
      },
      url,
      title: meta.name || state.title || stream.title || "Hank",
      subtitle: episode,
      startMs: resumeMs,
      headers,
      subtitles,
      background: meta.background || meta.poster || "",
      // (the lock screen's picture)
      poster: meta.poster || "",
    }));
  }

  // Watch party: the party works with a video element, so it gets this stand-in for the native player
  class NativeVideo extends EventTarget {
    constructor() {
      super();
      Object.assign(this, { time: 0, length: NaN, stopped: true, rate: 1, buffering: true, seeking: false, checked: 0 });
    }
    get currentTime() { return this.time; }
    set currentTime(s) {
      this.time = s;
      native.control({ cmd: "seek", ms: Math.round(s * 1000) });
    }
    get duration() { return this.length; }
    get paused() { return this.stopped; }
    get readyState() { return this.buffering ? 2 : 4; }
    get playbackRate() { return this.rate; }
    set playbackRate(r) {
      this.rate = r;
      native.control({ cmd: "rate", rate: r });
    }
    play() {
      native.control({ cmd: "play" });
      return Promise.resolve();
    }
    pause() { native.control({ cmd: "pause" }); }
    // The native player's latest: plays, pauses and jumps show as the events a video would fire
    update(ms, durationMs, paused, buffering, rate) {
      const now = Date.now();
      const expected = this.time + (this.stopped ? 0 : ((now - this.checked) / 1000) * this.rate);
      const jumped = this.checked && Math.abs(ms / 1000 - expected) > 1.5;
      const changed = paused !== this.stopped;
      Object.assign(this, { time: ms / 1000, length: durationMs > 0 ? durationMs / 1000 : NaN, stopped: paused, buffering, checked: now });
      this.rate = rate;
      if (jumped) {
        this.dispatchEvent(new Event("seeking"));
        this.dispatchEvent(new Event("seeked"));
      }
      if (changed) this.dispatchEvent(new Event(paused ? "pause" : "play"));
      this.dispatchEvent(new Event("timeupdate"));
    }
  }

  tv.toast = (text) => toast(text, 8000); // (Remind me)
  tv.partyToast = (text) => native.control({ cmd: "toast", text });
  tv.onPartyTick = (ms, durationMs, paused, buffering, rate) => {
    if (tv.partyVideo) tv.partyVideo.update(ms, durationMs, paused, buffering, rate);
  };
  // Who's in the party, for the player's Party button (and a stream changed by the host: the player
  // on screen closes, and the new one opens)
  let partySeen = "";
  setInterval(() => {
    if (!handoff || !handoff.started || !window.__dxbi || !window.__dxbi.partyInfo) return;
    if (handoff.hash !== location.hash) {
      handoff = null;
      native.control({ cmd: "close" });
      return;
    }
    const info = window.__dxbi.partyInfo();
    const now = JSON.stringify(info);
    if (now === partySeen) return;
    partySeen = now;
    native.control({ cmd: "party", on: !!info, code: info ? info.code : "", people: info ? info.people : [] });
  }, 1000);

  // The native player reports where it is every few seconds, and once more when it closes.
  // The phone apps: Watch stats count the time between reports while it plays (a long gap, asleep
  // or stalled, doesn't)
  let playingSince = 0;
  tv.onProgress = (timeMs, durationMs, paused) => {
    if (!handoff || !/^#\/player\//.test(location.hash)) return;
    const now = Date.now();
    const dx = window.__dxbi;
    if (window.__dxbiEngine && !paused && playingSince && now - playingSince < 15000 && dx && dx.statsPlayed) dx.statsPlayed((now - playingSince) / 1000);
    playingSince = paused ? 0 : now;
    if (!!paused !== handoff.paused) {
      handoff.paused = !!paused;
      if (!paused) handoff.scrobbled = true;
      if (handoff.scrobbled) scrobbleEmit(paused ? "pause" : "start", handoff.media, percent(timeMs, durationMs));
    }
    silenceWebPlayer();
    dispatch({ action: "Player", args: { action: "TimeChanged", args: { time: Math.max(0, Math.round(timeMs)), duration: Math.max(0, Math.round(durationMs)), device: "dxbi-tv" } } });
    dispatch({ action: "Player", args: { action: "PausedChanged", args: { paused: !!paused } } });
  };

  // The title's own colour for the player's seek bar when dx.bi has one quickly, else the accent
  async function accentFor(meta) {
    const dx = window.__dxbi;
    const colour = dx && dx.titleColourOf
      ? await Promise.race([dx.titleColourOf(meta.background || meta.poster), new Promise((r) => setTimeout(r, 900))]).catch(() => "")
      : "";
    return colour || getComputedStyle(document.documentElement).getPropertyValue("--dx-accent").trim();
  }

  const nextTitle = (v) => t("S{season} · E{episode}", { season: v.season, episode: v.episode }) + (v.title || v.name ? ` · ${v.title || v.name}` : "");

  // The next episode's list of streams, or its own player screen
  function nextLink(state) {
    const links = state && state.nextVideo && state.nextVideo.deepLinks;
    return links && (links.player || links.metaDetailsStreams);
  }

  // Straight into the next episode with the same release, as on a computer, when one is found quickly
  async function nextLinkFor(state) {
    const dx = window.__dxbi;
    const sel = state && state.selected;
    const mp = sel && sel.metaRequest && sel.metaRequest.path;
    if (dx && dx.findStream && mp && state.nextVideo) {
      const media = { type: mp.type, metaId: mp.id, videoId: state.nextVideo.id, hints: dx.streamHints(sel.stream) };
      const found = await Promise.race([dx.findStream(media, () => true), new Promise((r) => setTimeout(r, 8000))]).catch(() => null);
      if (found && found.link) return found.link.startsWith("#") ? found.link : `#${found.link}`;
    }
    return nextLink(state);
  }

  // An episode: its watched tag (on its own: the season's others stay as they are). A film: marked
  // watched unless the 70% rule already did (that would count it watched twice)
  async function markFinished(videoId) {
    const state = await playerState();
    const meta = (state && state.metaItem && state.metaItem.content) || {};
    const video = videoId && (meta.videos || []).find((v) => v.id === videoId);
    const lib = state && state.libraryItem && state.libraryItem.state;
    if (video) dispatch({ action: "Player", args: { action: "MarkVideoAsWatched", args: [video, true] } });
    else if (meta.id && meta.type === "movie" && !(lib && lib.flaggedWatched)) {
      try { core().dispatch({ action: "Ctx", args: { action: "LibraryItemMarkAsWatched", args: { id: meta.id, is_watched: true } } }); } catch (_) { /* not this time */ }
    }
  }

  // How long a video is, in ms, as Stremio knows it: from when it was last played, else its runtime
  // ("45 min", "1h 30min"), else the length of the episode last played; 0 when none of those
  async function knownDurationMs(videoId) {
    const state = await playerState();
    const lib = state && state.libraryItem && state.libraryItem.state;
    if (lib && lib.duration > 0 && lib.video_id === videoId) return lib.duration;
    const meta = (state && state.metaItem && state.metaItem.content) || {};
    const video = videoId && (meta.videos || []).find((v) => v.id === videoId);
    const runtime = String((video && video.runtime) || meta.runtime || "");
    const h = /(\d+)\s*h/i.exec(runtime), m = /(\d+)\s*m/i.exec(runtime);
    const ms = ((h ? +h[1] * 60 : 0) + (m ? +m[1] : 0)) * 60000;
    return ms || (lib && lib.duration > 0 ? lib.duration : 0);
  }

  // picked: { audioLang, subLang }, the languages chosen in the player (missing: none chosen)
  async function closeHandoff(timeMs, durationMs, ended, error, next, picked) {
    tv.partyVideo = null;
    // (the page is still on the failed release's player: Hank notes it didn't play on this device)
    if (error && handoff && window.__dxbi && window.__dxbi.streamFailed) window.__dxbi.streamFailed();
    if (handoff) {
      tracksMemory.keep(handoff.seriesId, picked && picked.audioLang, picked && picked.subLang);
      if (handoff.scrobbled) scrobbleEmit("stop", handoff.media, ended ? 100 : percent(timeMs, durationMs));
      handoff.paused = true; // (the last progress report below isn't a pause)
    }
    if (handoff && /^#\/player\//.test(location.hash)) {
      // Infuse (iPhone) says where it got to but not how long the video is: Stremio's own idea of it.
      // None known: no progress, rather than a made-up one
      if (timeMs > 0 && !(durationMs > 0)) durationMs = await knownDurationMs(handoff.videoId);
      if (!(durationMs > 0)) timeMs = 0;
      else if (timeMs > durationMs) timeMs = timeMs > durationMs * 1.5 ? 0 : durationMs;
      if (timeMs > 0) tv.onProgress(timeMs, durationMs, true);
      if (ended) dispatch({ action: "Player", args: { action: "Ended" } });
      // The phone apps: finished (played to the end, or closed past the end credits) is marked
      // watched, as Mark as watched does. Stremio only marks a video it saw 70% of playing, so one
      // with its intro skipped, or closed in the credits, moved Continue Watching on without it
      const finished = ended || (durationMs > 0 && timeMs >= durationMs * 0.9) || (handoff.creditsAt > 0 && timeMs >= handoff.creditsAt * 1000);
      const phone = !!window.__dxbiEngine;
      const videoId = handoff.videoId;
      if (phone && finished) {
        // Stremio moves Continue Watching on to the next episode as the player closes, when it's
        // past 90%: closed in the credits before that, it's told it got there
        if (durationMs > 0 && timeMs < durationMs * 0.9) tv.onProgress(Math.ceil(durationMs * 0.95), durationMs, true);
        await markFinished(videoId);
      }
      handoff = null;
      const link = next && await nextLinkFor(await playerState());
      note(`player closed at ${Math.round(timeMs / 1000)}/${Math.round(durationMs / 1000)} s${ended ? ", ended" : ""}${next ? ", next" : ""}${error ? `, error: ${error}` : ""}`);
      if (link) location.replace(link);
      else history.back();
      // The phone apps: its series page picks the next episode (or the one it closed on), once the
      // page has left the player (a page it goes back to may load the old one first)
      if (phone && window.__dxbiEngine.afterPlaying && !(link && /^#\/player\//.test(link))) {
        setTimeout(() => window.__dxbiEngine.afterPlaying(videoId, finished), 1200);
      }
    } else {
      if (error) note(`player closed (page had moved on), error: ${error}`);
      handoff = null;
    }
    // A stream dx.bi picked by itself: on to the next best before asking the viewer to choose
    const dx = window.__dxbi;
    if (error && dx && dx.quickPlayNext) {
      await new Promise((r) => setTimeout(r, 500));
      const label = dx.quickPlayNext();
      if (label) return toast(t("That stream didn't play. Trying {label}.", { label }), 5000);
    }
    if (error) toast(t("This stream couldn't play: {reason}. Try another one.", { reason: error }), 7000);
  }

  // The native player closed: the app keeps how (see PlaybackBus) until the page takes it
  let resuming = false;
  tv.playerClosed = () => {
    if (resuming) return; // picked up once the restarted page is back on the player screen
    const raw = native.takePendingClose();
    if (!raw) return;
    try {
      const c = JSON.parse(raw);
      closeHandoff(c.timeMs, c.durationMs, c.ended, c.error, c.next, c);
    } catch (err) {
      console.warn("[Hank TV] couldn't read how the player closed", err);
    }
  };

  // Android restarted the page while a video played (TVs short of memory): go back to that video's
  // player screen, silently, so its watch progress is still recorded, and finish up if it has closed
  async function resumePlayback() {
    let target = null;
    try {
      const active = native.activePlayback();
      const closed = active ? null : native.takePendingClose();
      const info = JSON.parse(active || closed || "null");
      if (info && /^#\/player\//.test(info.hash || "")) target = { info, closed };
    } catch (_) { /* nothing to pick up */ }
    if (!target) return;
    const { info, closed } = target;
    resuming = true;
    handoff = { hash: info.hash, videoId: info.videoId || null, started: Date.now(), resumed: true };
    if (location.hash !== info.hash) location.hash = info.hash;
    // Stremio needs a moment to load the player screen before it takes progress
    for (let i = 0; i < 60 && location.hash === info.hash; i++) {
      const state = await playerState();
      if (state && state.selected) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    silenceWebPlayer();
    resuming = false;
    if (closed) {
      closeHandoff(info.timeMs, info.durationMs, info.ended, info.error, info.next, info);
    } else {
      tv.playerClosed(); // it may have closed while we waited
    }
  }

  // ---------------------------------------------------------------------------
  // The remote's Back button: closes what's open, otherwise goes back a screen.
  // Returns false on Home, where the app decides (it leaves).
  // ---------------------------------------------------------------------------
  tv.back = () => {
    if (openModal) { closeModal(); return true; }
    const pad = document.querySelector(".dxe-modal.is-pin [data-act=close]"); // (over Who's watching)
    if (pad) { pad.click(); return true; }
    const who = window.__dxbi && window.__dxbi.whoIsWatching;
    if (who && who.el) { who.back(); return true; }
    const sheet = document.querySelector(".dxe-modal");
    if (sheet) {
      const close = sheet.querySelector("[data-act=close]");
      if (close) close.click(); else sheet.remove();
      return true;
    }
    if (window.__dxbi && typeof window.__dxbi.closeTrailer === "function" && window.__dxbi.closeTrailer()) return true;
    if (window.__dxbi && typeof window.__dxbi.closeParty === "function" && window.__dxbi.closeParty()) return true;
    if (window.__dxbi && typeof window.__dxbi.closePreview === "function" && window.__dxbi.closePreview()) return true;
    // Stremio's own dialogs (addon install, promotions…) close with their × button
    const stremioModal = document.querySelector('[class*="modal-container"]');
    if (stremioModal) {
      const close = stremioModal.querySelector('[class*="close-button"]');
      if (close) { close.click(); return true; }
    }
    // (an open popup menu: the profile menu's is only marked by its direction class, so it was
    // missed and Back left the remote stuck in it)
    const menu = document.querySelector('[class*="menu-container"][class*="open"], [class*="popup-menu-container"], [class*="menu-container"][class*="menu-direction"]');
    if (menu) {
      const toggle = menu.parentElement;
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      // the remote carries on from the button that opened it
      setTimeout(() => { if (toggle && toggle.isConnected) toggle.focus({ preventScroll: true }); }, 60);
      return true;
    }
    const route = (location.hash || "#/").replace(/^#\/?/, "").split(/[/?]/)[0];
    if (!route || route === "board") return false;
    history.back();
    return true;
  };

  // ---------------------------------------------------------------------------
  // Load the built-in dx.bi plugin once the page is up, the way Stremio Enhanced does
  // ---------------------------------------------------------------------------
  function loadPlugin() {
    if (document.getElementById(PLUGIN)) return;
    const source = native.pluginSource();
    if (!source) return;
    const base = PLUGIN.replace(/\.plugin\.js$/, "");
    const script = document.createElement("script");
    script.id = PLUGIN;
    script.textContent = `(function () {
      const StremioEnhancedAPI = {
        logger: {
          info: (m) => window.StremioEnhancedAPI.info(${JSON.stringify(base)}, m),
          warn: (m) => window.StremioEnhancedAPI.warn(${JSON.stringify(base)}, m),
          error: (m) => window.StremioEnhancedAPI.error(${JSON.stringify(base)}, m),
        },
        getSetting: (key) => window.StremioEnhancedAPI.getSetting(${JSON.stringify(base)}, key),
        saveSetting: (key, value) => window.StremioEnhancedAPI.saveSetting(${JSON.stringify(base)}, key, value),
        registerSettings: (schema) => window.StremioEnhancedAPI.registerSettings(${JSON.stringify(base)}, schema),
        onSettingsSaved: (cb) => window.StremioEnhancedAPI.onSettingsSaved(${JSON.stringify(base)}, cb),
        showAlert: window.StremioEnhancedAPI.showAlert,
        showPrompt: (t, m, d) => window.StremioEnhancedAPI.showPrompt(${JSON.stringify(base)}, t, m, d),
      };
      try {
        ${source}
      } catch (err) {
        console.error("[Hank TV] plugin crashed", err);
      }
    })();`;
    document.body.append(script);
  }

  // Text boxes (Search, an episode list's search): the TV's keyboard opened the moment the
  // selection reached one and took over the arrows, so the remote seemed stuck. A box is just a
  // stop on the way until OK is pressed on it; then the keyboard opens.
  // (only for the remote: a tap on a phone or tablet has no OK to press, so it types straight away)
  const typable = (t) => t && t.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|color|file|range|hidden)$/.test(t.type);
  let lastTouch = 0;
  window.addEventListener("pointerdown", () => { lastTouch = Date.now(); }, true);
  window.addEventListener("focusin", (e) => {
    const t = e.target;
    if (!typable(t) || t.readOnly || t.dataset.dxtvTyping || t.closest(".dxtv-modal")) return;
    if (Date.now() - lastTouch < 1000) return;
    t.readOnly = true;
    t.dataset.dxtvLocked = "1";
  }, true);
  window.addEventListener("focusout", (e) => {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.dxtvLocked) {
      t.readOnly = false;
      delete t.dataset.dxtvLocked;
    }
    delete t.dataset.dxtvTyping;
  }, true);
  window.addEventListener("keydown", (e) => {
    const t = e.target;
    if (e.key !== "Enter" || !typable(t) || !t.dataset.dxtvLocked) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    t.blur();
    t.dataset.dxtvTyping = "1";
    t.focus();
    t.click(); // what makes Android bring up its keyboard
  }, true);

  // An actor's or director's name on a title opens Search with the name filled in. Stremio then
  // puts the cursor in the search box, and the TV's keyboard covered the results: the results get
  // the remote instead (Up still reaches the box to type)
  let searchWatch = 0;
  function resultsFirst() {
    clearInterval(searchWatch);
    const since = Date.now();
    searchWatch = setInterval(() => {
      if (!/^#\/search\?search=./.test(location.hash) || Date.now() - since > 4000) {
        clearInterval(searchWatch);
        return;
      }
      const field = document.activeElement;
      const first = document.querySelector('#app [class*="search-content"] [class*="meta-item-container"] a[href], #app [class*="search-content"] [class*="meta-item-container"] [tabindex]');
      if (field && field.tagName === "INPUT") field.blur();
      if (first) {
        first.focus({ preventScroll: true });
        clearInterval(searchWatch);
      }
    }, 100);
  }

  function onRoute() {
    ensureSettingsEntry();
    if (/^#\/player\//.test(location.hash)) startHandoff();
    if (/^#\/search\?search=./.test(location.hash) && document.activeElement && document.activeElement.tagName !== "INPUT") resultsFirst();
  }

  window.addEventListener("hashchange", onRoute);
  const start = () => {
    ensureStyle();
    loadPlugin();
    resumePlayback();
    onRoute();
    new MutationObserver(ensureSettingsEntry).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start);
})();
