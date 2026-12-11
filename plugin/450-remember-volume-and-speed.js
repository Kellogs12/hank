  // ---------------------------------------------------------------------------
  // Remember volume and speed between streams (per viewer)
  // ---------------------------------------------------------------------------

  const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

  const playback = {
    video: null,
    applied: null,
    quietUntil: 0,

    ensure() {
      const video = settings.rememberPlayback && currentRoute() === "player" ? document.querySelector('[class*="player-container"] video') : null;
      if (video !== this.video) {
        if (this.video) for (const t of ["volumechange", "ratechange", "playing"]) this.video.removeEventListener(t, this.onEvent);
        this.video = video;
        this.applied = null;
        this.fit = null;
        if (video) for (const t of ["volumechange", "ratechange", "playing"]) video.addEventListener(t, this.onEvent);
      }
      // a quick stream can start playing before the listener above is attached
      if (video && video.paused === false && this.applied !== location.hash) this.handle("playing");
      // Stremio's Fit / Crop / Stretch fires no event, so notice it here. It keeps a choice per
      // title; this keeps the viewer's last one. `fit` is null until this stream's one is applied.
      const fit = video && video.style.objectFit;
      if (this.fit && this.FITS.includes(fit) && fit !== this.fit && performance.now() >= this.quietUntil) {
        this.fit = fit;
        store.set(viewers.key("playback"), { ...store.get(viewers.key("playback"), {}), fit });
      }
    },

    FITS: ["contain", "cover", "fill"],
    fit: null,

    // Step Stremio's own button round until it shows the saved fit, so its state and icon follow
    applyFit(v, want, tries = 2) {
      if (v !== this.video) return;
      const btn = [...document.querySelectorAll('#app [class*="player-container"] [class*="control-bar-button"]')]
        .find((b) => /^video-scale-/.test(stremioIconName(b) || ""));
      if (v.style.objectFit === want || !tries || !btn || /disabled/.test(btn.className)) {
        this.fit = v.style.objectFit || "contain";
        return;
      }
      btn.click();
      setTimeout(() => this.applyFit(v, want, tries - 1), 150);
    },

    onEvent: (e) => playback.handle(e.type),

    partyActive() {
      try { return !!(watchParty.party && watchParty.party.active); } catch (_) { return false; }
    },

    handle(type) {
      const v = this.video;
      if (!v) return;
      if (type === "playing" && this.applied !== location.hash) {
        // Once per stream, as soon as it really plays (Stremio sets its own values while loading)
        this.applied = location.hash;
        const saved = store.get(viewers.key("playback"), null);
        this.fit = null;
        if (saved && this.FITS.includes(saved.fit)) this.applyFit(v, saved.fit);
        else this.fit = v.style.objectFit || "contain";
        if (!saved) return;
        this.quietUntil = performance.now() + 1500;
        // mpv supports Stremio's 200% boost; real browser videos are limited to 100%.
        if (typeof saved.volume === "number") v.volume = Math.min(v.classList.contains("dx-mpv-video") ? 2 : 1, Math.max(0, saved.volume));
        if (typeof saved.muted === "boolean") v.muted = saved.muted;
        // the watch party keeps everyone at normal speed
        if (SPEEDS.includes(saved.rate) && !this.partyActive()) v.playbackRate = saved.rate;
        return;
      }
      if (type === "playing" || performance.now() < this.quietUntil) return;
      const saved = { ...store.get(viewers.key("playback"), {}) };
      if (type === "volumechange") {
        saved.volume = Math.round(v.volume * 100) / 100;
        saved.muted = v.muted;
      } else if (type === "ratechange") {
        // ignore the watch party's tiny catch-up adjustments (0.97×, 1.02×…)
        if (!SPEEDS.includes(v.playbackRate) || this.partyActive()) return;
        saved.rate = v.playbackRate;
      }
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => store.set(viewers.key("playback"), saved), 600);
    },
  };

