  // ---------------------------------------------------------------------------
  // Trailer in the hover card (muted by default; YouTube via Cinemeta's trailer ids)
  // ---------------------------------------------------------------------------

  const trailer = {
    timer: null,
    frame: null,
    token: 0,
    muted: true,

    async idFor(info, meta) {
      if (meta && meta.trailer !== undefined) return meta.trailer;
      const imdbId = isImdb(info.id) ? info.id : meta && meta.imdbId;
      if (!imdbId || (info.type !== "movie" && info.type !== "series")) return null;
      const key = `${info.type}:${imdbId}`;
      const cached = readCached(key);
      if (cached && cached.trailer !== undefined) return cached.trailer;
      try {
        const r = await fetch(`https://v3-cinemeta.strem.io/meta/${info.type}/${imdbId}.json`, { signal: AbortSignal.timeout(8000) });
        const full = r.ok ? ((await r.json()) || {}).meta : null;
        const slim = slimMeta(full);
        if (slim) writeCached(key, slim);
        return slim ? slim.trailer : null;
      } catch (_) {
        return null;
      }
    },

    // The trailer loads (hidden, muted) as soon as the card opens, and shows at the chosen delay or as
    // soon as YouTube is really playing, whichever is later. It used to start loading only after the
    // delay, so YouTube's own start-up (a few seconds) made every choice feel the same, and the late
    // details arriving restarted the countdown from zero.
    schedule(el, info, meta, token) {
      if (!settings.trailers || calm()) return;
      // (already on its way for this card: the late details don't start it again)
      if (token === this.token && (this.timer || this.frame)) return;
      this.warm();
      this.stop();
      this.token = token;
      this.showAt = performance.now() + (Number(settings.trailerDelay) || 0) * 1000;
      this.timer = setTimeout(async () => {
        const id = await this.idFor(info, meta);
        // (the card can still be opening when the trailer's id comes back: it waits for it, briefly)
        for (let i = 0; i < 20 && id && token === preview.token && !el.classList.contains("is-open"); i++) await new Promise((r) => setTimeout(r, 50));
        this.timer = null;
        if (!id || token !== preview.token || !el.classList.contains("is-open")) return;
        this.start(el, id);
      }, 0);
    },

    // YouTube's servers, connected to ahead of the first trailer (a few hundred ms off its start)
    warm() {
      if (this.warmed) return;
      this.warmed = true;
      for (const href of ["https://www.youtube-nocookie.com", "https://www.youtube.com", "https://i.ytimg.com", "https://www.google.com"]) {
        const link = document.createElement("link");
        link.rel = "preconnect";
        link.href = href;
        link.crossOrigin = "";
        document.head.append(link);
      }
    },

    start(el, id) {
      const media = el.querySelector(".dx-preview-media");
      if (!media || media.querySelector(".dxe-trailer")) return;
      const box = document.createElement("div");
      box.className = "dxe-trailer";
      const frame = document.createElement("iframe");
      frame.allow = "autoplay; encrypted-media";
      frame.tabIndex = -1;
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&playsinline=1&rel=0&loop=1&playlist=${encodeURIComponent(id)}&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
      const sound = document.createElement("button");
      sound.className = "dxe-trailer-sound";
      sound.setAttribute("aria-label", t("Trailer sound"));
      sound.innerHTML = this.muted ? ICONS.muted : ICONS.sound;
      sound.addEventListener("click", (e) => {
        e.stopPropagation();
        this.muted = !this.muted;
        sound.innerHTML = this.muted ? ICONS.muted : ICONS.sound;
        this.command(this.muted ? "mute" : "unMute");
      });
      const full = document.createElement("button");
      full.className = "dxe-trailer-full";
      full.setAttribute("aria-label", t("Watch trailer full screen"));
      full.dataset.tip = t("Full screen");
      full.innerHTML = ICONS.expand;
      box.append(frame);
      media.append(box, full, sound);
      this.frame = frame;
      this.id = id;
      this.time = 0;
      frame.addEventListener("load", () => {
        try { frame.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch (_) { /* gone */ }
      });
    },

    command(func, args = []) {
      try { this.frame && this.frame.contentWindow.postMessage(JSON.stringify({ event: "command", func, args }), "*"); } catch (_) { /* gone */ }
    },

    // (played hidden while it waited for the chosen delay: shown from the beginning)
    seekStart() {
      this.command("seekTo", [0, true]);
      this.time = 0;
    },

    // Carry on watching the hover card's trailer full screen, from the same moment, with sound
    fullscreen(previewEl) {
      if (!this.id) return;
      const media = previewEl && previewEl.querySelector(".dx-preview-media");
      const info = {
        id: this.id,
        start: Math.max(0, Math.floor(this.time || 0)),
        title: (media && media.querySelector(".dx-preview-name")?.textContent) || "",
        logo: (media && media.querySelector("img")?.getAttribute("src")) || "",
        href: (media && media.dataset.href) || "",
      };
      preview.close(true);
      theatre.open(info);
    },

    // Fade the trailer in only once it really plays (never show YouTube's spinner or errors)
    onMessage: (e) => {
      const t = trailer;
      if (!t.frame || e.source !== t.frame.contentWindow) return;
      let d;
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (_) { return; }
      const state = d && d.info && (typeof d.info === "object" ? d.info.playerState : d.info);
      if (d && d.info && typeof d.info === "object" && typeof d.info.currentTime === "number") t.time = d.info.currentTime;
      if (d && d.event === "onError") t.stop();
      if (state === 1 && !t.revealTimer && !(t.frame && t.frame.closest(".dxe-trailer.is-playing"))) {
        // YouTube shows its own controls for the first moments of playback: reveal after they fade,
        // and not before the delay chosen in settings (from the trailer's start, rewound to it)
        const frame = t.frame;
        const wait = Math.max(2800, (t.showAt || 0) - performance.now());
        t.revealTimer = setTimeout(() => {
          t.revealTimer = null;
          const box = frame.isConnected && frame.closest(".dxe-trailer");
          if (!box || t.frame !== frame || box.classList.contains("is-playing")) return;
          if (wait > 3200) t.seekStart();
          box.classList.add("is-playing");
          box.parentElement && box.parentElement.classList.add("has-trailer");
          if (!t.muted) t.command("unMute");
        }, wait);
      }
    },

    stop() {
      clearTimeout(this.timer);
      this.timer = null;
      clearTimeout(this.revealTimer);
      this.revealTimer = null;
      if (this.frame) {
        const box = this.frame.closest(".dxe-trailer");
        const media = box && box.parentElement;
        if (media) {
          media.classList.remove("has-trailer");
          media.querySelector(".dxe-trailer-sound")?.remove();
          media.querySelector(".dxe-trailer-full")?.remove();
        }
        if (box) box.remove();
      }
      this.frame = null;
    },
  };


