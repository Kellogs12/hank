  // ---------------------------------------------------------------------------
  // Player: ±10s, centred title, play/pause feedback
  // ---------------------------------------------------------------------------

  // Hover labels for Stremio's player buttons that have none, by the icon they show
  // The icon a Stremio button draws ("speed", "video-scale-crop"…), read from React: its class names are hashed
  function stremioIconName(button) {
    const svg = button.querySelector(":scope > svg");
    const key = svg && Object.keys(svg).find((k) => k.startsWith("__reactFiber"));
    let f = key ? svg[key] : null;
    for (let n = 0; f && n < 4 && typeof f.memoizedProps?.name !== "string"; n++) f = f.return;
    return f ? f.memoizedProps.name : null;
  }

  const STREMIO_BUTTON_LABELS = {
    "chevron-back": "Back",
    network: "Statistics",
    speed: "Playback speed",
    cast: "Cast",
    subtitles: "Subtitles",
    "audio-tracks": "Audio",
    episodes: "Episodes",
    "more-horizontal": "More options",
    "more-vertical": "More",
  };

  const player = {
    video: null,
    flashTimer: null,

    root() {
      return document.querySelector('[class*="player-container"]');
    },

    ensure() {
      if (!settings.playerExtras || currentRoute() !== "player") {
        this.detach();
        if (document.body.hasAttribute("data-dx-ptitle")) document.body.removeAttribute("data-dx-ptitle");
        return;
      }
      const root = this.root();
      if (!root) return;
      const row = root.querySelector('[class*="control-bar-buttons-container"]');
      if (row && !row.querySelector(":scope > .dx-seek-back")) {
        row.append(this.seekButton(-1), this.seekButton(1));
      }
      // Next Episode (series only) — uses Stremio's own "play next" shortcut
      const parts = (location.hash || "").split("/");
      // (hidden on a finale, where Stremio has no next episode and the shortcut does nothing)
      const isSeries = decodeURIComponent(parts[5] || "") === "series" && nextEpisode.has();
      const next = row && row.querySelector(":scope > .dx-next");
      if (row && isSeries && !next) {
        const b = document.createElement("div");
        b.className = "dx-seek dx-next";
        b.title = t("Next episode");
        b.setAttribute("role", "button");
        b.innerHTML = ICONS.nextEp;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          pressNextEpisode();
        });
        row.append(b);
      } else if (next && !isSeries) {
        next.remove();
      }

      this.ensureExternal(row);
      this.ensurePip(row);
      sleepTimer.ensureButton(row);
      castTo.ensureButton(row);
      this.labelButtons(root);

      // (Stremio's current site has a player-title; the public release dx.bi builds itself, a plain
      // title straight in the top bar: [class^="title-"], as "subtitles…" also contains "title")
      const source = root.querySelector('[class*="player-title"]:not([class*="container"])') || root.querySelector('[class*="nav-bar-layer"] > [class^="title-"]');
      const text = (source && source.textContent.trim()) || "";
      if (row && text) {
        // The title sits in the gap Stremio leaves between its left and right buttons, so it
        // shortens (and hides when there's no room) instead of running under them
        const gap = row.querySelector(':scope > [class*="spacing"]') || row;
        let title = row.querySelector(".dx-player-title");
        if (title && title.parentElement !== gap) title.remove(), (title = null);
        if (!title) {
          title = document.createElement("div");
          title.className = "dx-player-title";
          gap.append(title);
        }
        if (title.dataset.text !== text) {
          title.dataset.text = text;
          const cut = text.indexOf(" - ");
          const main = cut > 0 ? text.slice(0, cut) : text;
          const rest = cut > 0 ? text.slice(cut + 3) : "";
          title.innerHTML = `<b>${esc(main)}</b>${rest ? `<span>${esc(rest)}</span>` : ""}`;
        }
      }
      // the theme hides Stremio's own title while ours shows (a flag, not body:has(), which would
      // make the browser re-check the whole page whenever anything is added to it)
      const hasTitle = !!(row && row.querySelector(".dx-player-title"));
      if (hasTitle !== document.body.hasAttribute("data-dx-ptitle")) document.body.toggleAttribute("data-dx-ptitle", hasTitle);

      if (!root.querySelector(":scope > .dx-player-flash")) {
        const flash = document.createElement("div");
        flash.className = "dx-player-flash";
        root.append(flash);
      }

      const video = root.querySelector("video");
      if (video !== this.video) {
        this.detach();
        if (video) {
          this.video = video;
          video.addEventListener("play", this.onPlay);
          video.addEventListener("pause", this.onPause);
          this.watchdog = setInterval(this.checkStall, 1000);
        }
        subtitlesStart.apply().catch(() => { /* core busy */ });
        subtitlesStart.watch(video);
        miniPlayer.watch(video);
      }
      miniPlayer.ensure(root);
    },

    // Stremio only names Play, Next, Mute and Fit/Crop on hover. Give its other player buttons a
    // label too, read from the icon each one draws (its class names are hashed, its order changes).
    labelButtons(root) {
      const buttons = root.querySelectorAll('[class*="control-bar-button"], [class*="player-button"]');
      for (const b of buttons) {
        if (b.title || b.dataset.dxLabel) continue;
        const name = stremioIconName(b);
        // Stremio's Cast button needs Chrome's Google Cast; in the dx.bi app and on TV it does nothing
        if (name === "cast" && (IN_APP || IN_TV)) b.dataset.dxReplaced = "1";
        const label = name && STREMIO_BUTTON_LABELS[name];
        b.dataset.dxLabel = label || "-";
        if (label) b.title = t(label);
      }
    },

    ensurePip(row) {
      const existing = row && row.querySelector(":scope > .dx-pip");
      if (!row || !settings.pip || !document.pictureInPictureEnabled) {
        if (existing) existing.remove();
        return;
      }
      if (existing) return;
      const b = document.createElement("div");
      b.className = "dx-seek dx-pip";
      b.title = t("Picture-in-picture");
      b.setAttribute("role", "button");
      b.innerHTML = ICONS.pip;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        togglePip();
      });
      row.insertBefore(b, row.querySelector(":scope > .dx-external") || row.querySelector(":scope > .dx-player-title") || null);
    },

    // Hand the stream to mpv/VLC through Stremio Enhanced's launcher (it finds the player itself)
    externalPaths: null,

    ensureExternal(row) {
      const existing = row && row.querySelector(":scope > .dx-external");
      const launcher = window.StremioEnhancedAPI;
      if (!row || !settings.externalPlayer || !launcher || typeof launcher.launchExternalPlayer !== "function") {
        if (existing) existing.remove();
        return;
      }
      if (existing) return;
      if (!this.externalPaths) {
        this.externalPaths = Promise.resolve(launcher.getExternalPlayerPaths?.()).catch(() => null);
        this.externalPaths.then(() => scheduleSync());
        return;
      }
      this.externalPaths.then((paths) => {
        const which = paths && (paths.mpv ? "mpv" : paths.vlc ? "vlc" : null);
        if (!which || row.querySelector(":scope > .dx-external") || !row.isConnected) return;
        const b = document.createElement("div");
        b.className = "dx-seek dx-external";
        b.title = t("Open in {app}", { app: which === "mpv" ? "mpv" : "VLC" });
        b.setAttribute("role", "button");
        b.innerHTML = ICONS.external;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openExternal(which);
        });
        const title = row.querySelector(":scope > .dx-player-title");
        row.insertBefore(b, title || null);
      });
    },

    async streamUrl() {
      let url = null;
      try {
        const s = await core().getState("player");
        const stream = s && s.stream;
        url = stream && stream.type === "Ready" && stream.content && stream.content.url;
        if (!url && s && s.selected && s.selected.stream) url = s.selected.stream.url;
      } catch (_) { /* player state not available */ }
      return url && /^https?:\/\//.test(url) ? url : null;
    },

    async openExternal(which) {
      const url = await this.streamUrl();
      if (!url) {
        playerToast(t("Couldn't get this stream's address"));
        return;
      }
      // Pause here first so Stremio keeps your place, then let the other player take over
      this.root()?.querySelector("video")?.pause();
      const name = which === "mpv" ? "mpv" : "VLC";
      const result = await window.StremioEnhancedAPI.launchExternalPlayer(which, url).catch((err) => ({ success: false, error: String(err) }));
      playerToast(t(result && result.success ? "Opening in {app}…" : "Couldn't open {app}", { app: name }));
    },

    seekButton(dir) {
      const b = document.createElement("div");
      b.className = `dx-seek ${dir < 0 ? "dx-seek-back" : "dx-seek-fwd"}`;
      b.title = dir < 0 ? t("Back 10 seconds") : t("Forward 10 seconds");
      b.setAttribute("role", "button");
      b.innerHTML = dir < 0 ? ICONS.rewind10 : ICONS.forward10;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const code = dir < 0 ? "ArrowLeft" : "ArrowRight";
        document.dispatchEvent(new KeyboardEvent("keydown", { key: code, code, bubbles: true }));
        document.dispatchEvent(new KeyboardEvent("keyup", { key: code, code, bubbles: true }));
        this.flash(dir < 0 ? ICONS.rewind10 : ICONS.forward10);
      });
      return b;
    },

    flash(icon) {
      const el = this.root()?.querySelector(":scope > .dx-player-flash");
      if (!el) return;
      el.innerHTML = icon;
      el.classList.remove("is-on");
      void el.offsetWidth;
      el.classList.add("is-on");
    },

    onPlay: () => {
      if (player.video && player.video.currentTime > 0.5) {
        player.flash(ICONS.play);
        sfx.play("play");
      }
    },

    onPause: () => {
      if (player.video && !player.video.ended && !player.video.seeking) {
        player.flash(ICONS.pause);
        sfx.play("pause");
      }
    },

    // Chromium's decoder sometimes freezes with seconds of video already loaded (seen with
    // HEVC/Dolby Vision through Stremio's converter): the picture sits on "buffering" forever.
    // A tiny seek restarts it, so do that once it has been stuck for a few seconds.
    stuckSince: 0,
    watchdog: null,

    checkStall() {
      const v = player.video;
      if (!v || !v.isConnected || v.ended || v.seeking || v.readyState >= 3 || v.readyState < 1) {
        player.stuckSince = 0;
        return;
      }
      let ahead = 0;
      for (let i = 0; i < v.buffered.length; i++) {
        if (v.buffered.start(i) <= v.currentTime + 0.3 && v.buffered.end(i) > v.currentTime) ahead = v.buffered.end(i) - v.currentTime;
      }
      if (ahead < 2) {
        player.stuckSince = 0;
        return;
      }
      if (!player.stuckSince) player.stuckSince = Date.now();
      else if (Date.now() - player.stuckSince > 3000) {
        player.stuckSince = 0;
        log("playback stalled with", ahead.toFixed(1), "s loaded: nudging");
        v.currentTime = v.currentTime + 0.05;
      }
    },

    detach() {
      if (this.video) {
        this.video.removeEventListener("play", this.onPlay);
        this.video.removeEventListener("pause", this.onPause);
      }
      clearInterval(this.watchdog);
      this.watchdog = null;
      this.stuckSince = 0;
      this.video = null;
    },
  };

