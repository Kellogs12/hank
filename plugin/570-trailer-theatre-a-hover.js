  // ---------------------------------------------------------------------------
  // Trailer theatre: a hover card's trailer full screen, with dx.bi's own controls
  // ---------------------------------------------------------------------------

  const theatre = {
    el: null,
    frame: null,
    state: { time: 0, duration: 0, playing: false, muted: false },
    idleTimer: null,
    tick: null,

    open({ id, start, title, logo, href, onFail }) {
      this.close();
      ensureExtrasStyle();
      this.onFail = onFail;
      // a TV has no pointer to close a player that never starts (some trailers can't be embedded)
      if (onFail) this.failTimer = setTimeout(() => { if (this.el && !this.el.classList.contains("is-playing")) this.fail(); }, 15000);
      const el = document.createElement("div");
      el.className = "dxe-theatre";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-label", t("{title} trailer", { title }));
      el.innerHTML = `
        <div class="dxe-th-video"><iframe allow="autoplay; encrypted-media; fullscreen" tabindex="-1"
          src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&mute=0&controls=0&disablekb=1&fs=0&iv_load_policy=3&cc_load_policy=0&modestbranding=1&playsinline=1&rel=0&enablejsapi=1&start=${start}&origin=${encodeURIComponent(location.origin)}"></iframe></div>
        <div class="dxe-th-shade"></div>
        <div class="dxe-th-top">
          <div class="dxe-th-kicker"><b>HANK</b>${esc(t("Trailer"))}</div>
          <button class="dxe-th-icon" data-th="close" aria-label="${esc(t("Close trailer"))}" data-tip="${esc(t("Close (Esc)"))}">${ICONS.close}</button>
        </div>
        <div class="dxe-th-bottom">
          <div class="dxe-th-title">
            ${logo ? `<img alt="${esc(title)}" src="${esc(logo)}">` : ""}
            <span${logo ? ' hidden' : ""}>${esc(title)}</span>
          </div>
          <div class="dxe-th-row">
            ${href ? `<button class="dxe-th-btn is-primary" data-th="go">${ICONS.playSmall}<span>${esc(t("Play"))}</span></button>
            <button class="dxe-th-btn" data-th="info">${ICONS.info}<span>${esc(t("More info"))}</span></button>` : ""}
            <span class="dxe-th-spacer"></span>
            <button class="dxe-th-icon" data-th="toggle" aria-label="${esc(t("Pause"))}" data-tip="${esc(t("Pause (Space)"))}">${ICONS.pause}</button>
            <button class="dxe-th-icon" data-th="mute" aria-label="${esc(t("Mute"))}" data-tip="${esc(t("Mute (M)"))}">${ICONS.sound}</button>
          </div>
          <div class="dxe-th-seek" data-th="seek"><div class="dxe-th-track"><i class="dxe-th-fill"></i><i class="dxe-th-knob"></i></div><span class="dxe-th-time">0:00</span></div>
        </div>`;
      el.querySelector(".dxe-th-title img")?.addEventListener("error", (e) => {
        e.target.remove();
        el.querySelector(".dxe-th-title span").hidden = false;
      }, { once: true });
      el.addEventListener("click", (e) => this.onClick(e, href));
      el.addEventListener("mousemove", () => this.wake());
      for (const type of ["pointerdown", "mousedown", "dblclick", "wheel", "touchstart"]) el.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
      document.body.append(el);
      this.el = el;
      this.frame = el.querySelector("iframe");
      this.state = { time: start, duration: 0, playing: false, muted: false };
      this.wantSound = true; // until the viewer mutes it themselves
      this.frame.addEventListener("load", () => {
        try { this.frame.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 2, channel: "widget" }), "*"); } catch (_) { /* gone */ }
      });
      window.addEventListener("message", this.onMessage);
      window.addEventListener("keydown", this.onKey, true);
      document.addEventListener("fullscreenchange", this.onFullscreen);
      requestAnimationFrame(() => el.classList.add("is-in"));
      // true full screen when the window isn't already
      if (!IN_TV && !document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().then(() => { this.ownFullscreen = true; }).catch(() => {});
      this.tick = setInterval(() => this.paint(), 250);
      this.wake();
    },

    close() {
      if (!this.el) return;
      const el = this.el;
      this.el = null;
      this.frame = null;
      clearInterval(this.tick);
      clearTimeout(this.idleTimer);
      clearTimeout(this.failTimer);
      window.removeEventListener("message", this.onMessage);
      window.removeEventListener("keydown", this.onKey, true);
      document.removeEventListener("fullscreenchange", this.onFullscreen);
      if (this.ownFullscreen && document.fullscreenElement === el) document.exitFullscreen().catch(() => {});
      this.ownFullscreen = false;
      el.classList.remove("is-in");
      setTimeout(() => el.remove(), 260);
    },

    fail() {
      const onFail = this.onFail;
      this.close();
      if (onFail) onFail();
      else playerToast(t("This trailer can't be played"));
    },

    // leaving full screen with the window's own controls closes the theatre too
    onFullscreen: () => {
      const t = theatre;
      if (t.ownFullscreen && !document.fullscreenElement) {
        t.ownFullscreen = false;
        t.close();
      }
    },

    command(func, args = []) {
      try { this.frame && this.frame.contentWindow.postMessage(JSON.stringify({ event: "command", func, args }), "*"); } catch (_) { /* gone */ }
    },

    onMessage: (e) => {
      const t = theatre;
      if (!t.frame || e.source !== t.frame.contentWindow) return;
      let d;
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (_) { return; }
      const info = d && d.info;
      if (d && d.event === "onError") { t.fail(); return; }
      if (!info || typeof info !== "object") return;
      if (typeof info.currentTime === "number") t.state.time = info.currentTime;
      if (typeof info.duration === "number" && info.duration > 0) t.state.duration = info.duration;
      if (typeof info.muted === "boolean") t.state.muted = info.muted;
      if (typeof info.playerState === "number") {
        t.state.playing = info.playerState === 1 || info.playerState === 3;
        if (info.playerState === 1 && t.el && !t.el.classList.contains("is-playing")) {
          t.el.classList.add("is-playing");
          // YouTube's own captions stay off; ours is a clean picture. Sound on, as the viewer asked
          t.command("unloadModule", ["captions"]);
          t.command("unloadModule", ["cc"]);
          if (t.wantSound) { t.command("unMute"); t.command("setVolume", [100]); }
        }
        // the end: hold on the last frame with the controls up, like Netflix
        if (info.playerState === 0) t.wake(true);
      }
    },

    onKey: (e) => {
      const t = theatre;
      if (!t.el) return;
      const handled = { Escape: () => t.close(), " ": () => t.toggle(), k: () => t.toggle(), m: () => t.toggleMute(), ArrowLeft: () => t.seekBy(-10), ArrowRight: () => t.seekBy(10), ...(IN_TV && { Enter: () => t.toggle(), ArrowUp: () => {}, ArrowDown: () => {} }) }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!handled) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      handled();
      t.wake();
    },

    onClick(e, href) {
      const b = e.target.closest("[data-th]");
      const act = b && b.dataset.th;
      if (act === "close") this.close();
      else if (act === "toggle") this.toggle();
      else if (act === "mute") this.toggleMute();
      else if (act === "seek") {
        const track = b.querySelector(".dxe-th-track").getBoundingClientRect();
        const f = Math.min(1, Math.max(0, (e.clientX - track.left) / track.width));
        if (this.state.duration) this.seekTo(f * this.state.duration);
      } else if (act === "go" || act === "info") {
        this.close();
        if (href) navigate(href);
      } else if (!b && e.target.closest(".dxe-th-video, .dxe-th-shade")) {
        this.toggle();
      }
      this.wake();
    },

    toggle() {
      this.command(this.state.playing ? "pauseVideo" : "playVideo");
      this.state.playing = !this.state.playing;
      this.paint();
    },

    toggleMute() {
      this.command(this.state.muted ? "unMute" : "mute");
      this.state.muted = !this.state.muted;
      this.wantSound = !this.state.muted;
      this.paint();
    },

    seekTo(time) {
      this.state.time = time;
      this.command("seekTo", [time, true]);
      this.paint();
    },

    seekBy(delta) {
      const max = this.state.duration || Infinity;
      this.seekTo(Math.min(max, Math.max(0, this.state.time + delta)));
    },

    // controls show on movement and fade after a moment of stillness
    wake(stay) {
      if (!this.el) return;
      this.el.classList.remove("is-idle");
      clearTimeout(this.idleTimer);
      if (!stay) this.idleTimer = setTimeout(() => this.el && this.state.playing && this.el.classList.add("is-idle"), 2600);
    },

    paint() {
      const el = this.el;
      if (!el) return;
      const { time, duration, playing, muted } = this.state;
      const f = duration ? Math.min(1, time / duration) : 0;
      el.style.setProperty("--dxe-th-progress", f);
      el.querySelector(".dxe-th-time").textContent = duration ? `${formatClock(time)} / ${formatClock(duration)}` : formatClock(time);
      const toggle = el.querySelector('[data-th="toggle"]');
      if (toggle.dataset.state !== String(playing)) {
        toggle.dataset.state = String(playing);
        toggle.innerHTML = playing ? ICONS.pause : ICONS.playSmall;
        toggle.setAttribute("aria-label", t(playing ? "Pause" : "Play"));
        toggle.dataset.tip = t(playing ? "Pause (Space)" : "Play (Space)");
      }
      const mute = el.querySelector('[data-th="mute"]');
      if (mute.dataset.state !== String(muted)) {
        mute.dataset.state = String(muted);
        mute.innerHTML = muted ? ICONS.muted : ICONS.sound;
        mute.setAttribute("aria-label", t(muted ? "Unmute" : "Mute"));
        mute.dataset.tip = t(muted ? "Unmute (M)" : "Mute (M)");
      }
    },
  };

