  // ---------------------------------------------------------------------------
  // Fast start: a stream this connection can't keep up with. After three stops to load in five minutes,
  // or 12 seconds of them in all, Hank says so, and for a week picks something smaller that's ready to play.
  // Kept per device, and apart for mobile data. Seeks and the first load don't count: whoever calls
  // wait() leaves those out (the page's own player below, PlayerActivity.kt, Playback.swift).
  // ---------------------------------------------------------------------------
  const fastStart = {
    KEY: "dxbi.tooSlow",
    KEEP: 7 * 864e5,
    hash: "",
    waits: [],
    since: 0,
    said: false,
    timer: null,
    soughtAt: 0,

    onMobileData() {
      try { return !!window.__dxbiTv?.onMobileData?.(); } catch (_) { return false; }
    },
    net() {
      return this.onMobileData() ? "mobile" : "wifi";
    },
    load() {
      try { return JSON.parse(localStorage.getItem(this.KEY) || "{}") || {}; } catch (_) { return {}; }
    },
    save(cap) {
      const all = this.load();
      if (cap) all[this.net()] = { cap, at: Date.now() };
      else delete all[this.net()];
      try { localStorage.setItem(this.KEY, JSON.stringify(all)); } catch (_) { /* full: not kept */ }
    },
    // The highest quality this connection managed lately, or Infinity
    cap() {
      const x = settings.fastStart ? this.load()[this.net()] : null;
      return x && x.cap > 0 && Date.now() - x.at < this.KEEP ? x.cap : Infinity;
    },
    // What streamChoice needs to know about this device and its connection
    limits() {
      const mobile = window.__dxbiTv?.phone && this.onMobileData() ? streamChoice.limit(settings.mobileDataQuality) : Infinity;
      return { limit: streamChoice.limit(settings.quickPlayQuality), hard: mobile, slow: this.cap() };
    },
    // Is this release (watchParty.streamHints) over what it may pick by itself now?
    tooBig(hints) {
      const { hard, slow } = this.limits();
      return (parseInt(hints && hints.quality, 10) || 0) > Math.min(hard, slow);
    },
    // Someone chose a bigger stream themselves: they know better
    chose(res) {
      if (res > this.cap()) this.save(0);
    },

    // The player stopped to load (on) or carried on
    wait(on) {
      if (!settings.fastStart) return;
      clearTimeout(this.timer);
      if (this.hash !== location.hash) Object.assign(this, { hash: location.hash, waits: [], since: 0, said: false });
      const now = Date.now();
      this.waits = this.waits.filter((w) => now - w.at < 300000);
      const waited = this.waits.reduce((sum, w) => sum + w.long, 0);
      if (on) {
        this.since = this.since || now;
        this.timer = setTimeout(() => this.slow().catch(() => {}), Math.max(0, this.since + 12000 - waited - now));
        return;
      }
      const long = this.since ? now - this.since : 0;
      this.since = 0;
      if (long < 500) return;
      this.waits.push({ at: now, long });
      if (this.waits.length >= 3) this.slow().catch(() => {});
    },

    async slow() {
      const hash = this.hash;
      if (this.said || currentRoute() !== "player" || location.hash !== hash || navigator.onLine === false) return;
      this.said = true;
      const state = await core().getState("player").catch(() => null);
      const stream = state && state.selected && state.selected.stream;
      // (a file on this device or network isn't the connection's doing)
      if (!stream || stream.ytId || location.hash !== hash || /^https?:\/\/(127\.|localhost|10\.|192\.168\.)/.test(stream.url || "")) return;
      const { res } = describeStream(String(stream.name || ""), `${stream.name || ""}\n${stream.description || stream.title || ""}`);
      const cap = res > 1080 || !res ? 1080 : res > 720 ? 720 : 0;
      // (a torrent is as fast as the people sharing it: that says nothing about the connection)
      const note = cap && (stream.url || !stream.infoHash);
      if (note) this.save(cap);
      const picks = note && (settings.quickPlay || window.__dxbiTv?.phone);
      quickPlay.say(picks
        ? t("This stream is too big for your connection. Next time, Hank picks {quality} or lower.", { quality: `${cap}p` })
        : t("This stream is loading too slowly. A smaller one may play better."));
    },

    // The page's own player (computers and browsers)
    listen() {
      if (IN_TV) return;
      const mine = (e) => e.target && e.target.closest && e.target.closest('[class*="player-container"]');
      const on = (name, fn) => document.addEventListener(name, (e) => { if (mine(e)) fn(e.target); }, true);
      on("seeking", () => { this.soughtAt = Date.now(); this.wait(false); });
      on("waiting", (v) => { if (!v.seeking && !v.paused && v.currentTime > 1 && Date.now() - this.soughtAt > 3000) this.wait(true); });
      for (const name of ["playing", "pause", "emptied"]) on(name, () => this.wait(false));
    },
  };
  fastStart.listen();

