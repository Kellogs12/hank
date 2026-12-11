  // ---------------------------------------------------------------------------
  // Seek bar: Netflix-style hover preview (thumbnail + time), hover fill, time remaining
  // ---------------------------------------------------------------------------

  function formatClock(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
  }

  // Stremio plays most streams through its local converter, so the <video> only sees a blob: URL.
  // Watch the network log for the converter's address — it carries the real stream URL.
  let lastConverter = null;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (/\/hlsv2\/[^/]+\//.test(e.name)) lastConverter = { url: e.name, at: e.startTime };
      }
    }).observe({ type: "resource", buffered: true });
  } catch (_) { /* no PerformanceObserver: previews fall back to direct streams only */ }

  const PREVIEW_MIN_AHEAD = 10; // seconds of film loaded before seek previews run during playback
  const scrub = {
    slider: null,
    ui: null,
    hovering: false,
    timer: null,
    frames: new Map(),   // seconds -> ImageBitmap (320px wide)
    grid: [],            // background positions still to fetch
    want: null,          // what the cursor is pointing at (seconds, bucketed)
    busy: false,
    abort: null,
    key: "",             // which stream the cache belongs to
    sessionStart: 0,
    pauseUntil: 0,
    BUCKET: 10,          // hover frames are cached per 10 seconds
    GRID: 64,            // background strip: 64 frames across the whole film

    ensure() {
      if (currentRoute() !== "player") { this.teardown(); return; }
      const root = document.querySelector('[class*="player-container"]');
      const seek = root && root.querySelector('[class*="seek-bar-container"]');
      const slider = seek && seek.querySelector('[class*="slider-container"]');
      if (!slider) return;
      if (slider !== this.slider || !this.ui || !this.ui.isConnected) {
        this.detachUi();
        this.attach(slider);
      }
      if (!this.sessionStart) this.sessionStart = performance.now();
      // Netflix counts down: switch Stremio's right-hand clock to "time remaining" once per playback
      if (settings.remainingTime) {
        const clock = seek.querySelector(':scope > [class*="button-container"]');
        if (clock && !clock.dataset.dxRemaining) {
          clock.dataset.dxRemaining = "1";
          clock.click();
        }
      }
      this.checkStream();
    },

    video() {
      return document.querySelector('[class*="player-container"] video');
    },

    attach(slider) {
      this.slider = slider;
      const ui = document.createElement("div");
      ui.className = "dx-scrub";
      ui.innerHTML = `
        <div class="dx-scrub-fill"></div>
        <div class="dx-scrub-tip">
          <div class="dx-scrub-frame"><canvas width="320" height="180"></canvas></div>
          <div class="dx-scrub-time"></div>
        </div>`;
      slider.append(ui);
      this.ui = ui;
      this.canvas = ui.querySelector("canvas");
      slider.addEventListener("pointerenter", this.onEnter);
      slider.addEventListener("pointerleave", this.onLeave);
      window.addEventListener("pointermove", this.onMove, { passive: true });
    },

    detachUi() {
      if (this.slider) {
        this.slider.removeEventListener("pointerenter", this.onEnter);
        this.slider.removeEventListener("pointerleave", this.onLeave);
      }
      window.removeEventListener("pointermove", this.onMove);
      if (this.ui) this.ui.remove();
      this.slider = null;
      this.ui = null;
      this.hovering = false;
    },

    teardown() {
      clearTimeout(this.timer);
      clearTimeout(this.pumpTimer);
      this.detachUi();
      this.resetCache();
      this.key = "";
      this.sessionStart = 0;
      if (this.watched) {
        this.watched.removeEventListener("waiting", this.onWaiting);
        this.watched = null;
      }
    },

    resetCache() {
      if (this.abort) this.abort.abort();
      this.abort = null;
      for (const bmp of this.frames.values()) bmp.close && bmp.close();
      this.frames.clear();
      this.grid = [];
      this.want = null;
      this.busy = false;
    },

    // ---- where to get frames ---------------------------------------------------
    // Returns { server, from } for Stremio's thumbnail endpoint, or null.
    source() {
      const v = this.video();
      const src = (v && (v.currentSrc || v.src)) || "";
      const fromConverter = (url) => {
        try {
          const u = new URL(url);
          const media = u.searchParams.get("mediaURL");
          return media ? { server: u.origin, from: media } : null;
        } catch (_) { return null; }
      };
      if (/\/hlsv2\//.test(src)) return fromConverter(src);
      if (/^https?:/i.test(src)) return { server: this.serverBase(), from: src };
      // blob: — use the converter request made for this playback
      if (lastConverter && lastConverter.at >= this.sessionStart - 15000) return fromConverter(lastConverter.url);
      return null;
    },

    serverBase() {
      if (lastConverter) {
        try { return new URL(lastConverter.url).origin; } catch (_) { /* fall through */ }
      }
      return streamingServerUrl();
    },

    // New stream (or episode)? Start a fresh cache and background strip.
    checkStream() {
      if (!settings.seekPreviews) return;
      const v = this.video();
      const src = this.source();
      if (!v || !src || !isFinite(v.duration) || !v.duration) return;
      const key = src.from;
      if (key === this.key) return;
      this.resetCache();
      this.key = key;
      this.src = src;
      if (this.watched !== v) {
        if (this.watched) this.watched.removeEventListener("waiting", this.onWaiting);
        v.addEventListener("waiting", this.onWaiting);
        this.watched = v;
      }
      // background strip, coarse to fine (bit-reversed order): 2, then 4, 8, 16… evenly spread frames,
      // so every part of the timeline gets a nearby preview early
      const step = v.duration / this.GRID;
      const bits = Math.log2(this.GRID);
      const reverse = (i) => parseInt(i.toString(2).padStart(bits, "0").split("").reverse().join(""), 2);
      this.grid = Array.from({ length: this.GRID }, (_, i) => Math.round((reverse(i) + 0.5) * step));
      this.pauseUntil = performance.now() + 8000; // let playback settle first
      this.schedulePump(8000);
    },

    onWaiting: () => {
      // the movie is buffering — back off so previews never compete with playback
      scrub.pauseUntil = performance.now() + 10000;
    },

    loadedAhead(v) {
      for (let i = 0; i < v.buffered.length; i++) {
        if (v.buffered.start(i) <= v.currentTime + 0.5 && v.buffered.end(i) > v.currentTime) return v.buffered.end(i) - v.currentTime;
      }
      return 0;
    },

    schedulePump(ms) {
      clearTimeout(this.pumpTimer);
      this.pumpTimer = setTimeout(() => this.pump(), ms);
    },

    async pump() {
      if (this.busy || !this.src || !settings.seekPreviews) return;
      const v = this.video();
      let at = null;
      let priority = false;
      if (this.want !== null && !this.frames.has(this.want)) {
        at = this.want;
        priority = true;
      } else if (this.grid.length) {
        // every preview makes the server open the stream again, so only with plenty loaded ahead
        // (not while the server converts: on a Mac each preview needs the same video hardware, and
        // the converter fell behind, draining the buffer to a stall every 40 s: #110)
        const smooth = v && !v.paused && !convert.active() && v.readyState >= 3 && !v.seeking && this.loadedAhead(v) >= PREVIEW_MIN_AHEAD;
        const idle = v && v.paused;
        if (performance.now() < this.pauseUntil || !(smooth || idle) || document.hidden) {
          this.schedulePump(2000);
          return;
        }
        at = this.grid.shift();
      }
      if (at === null) return;
      this.busy = true;
      this.priorityRunning = priority;
      const key = this.key;
      this.abort = new AbortController();
      try {
        const url = `${this.src.server}/thumb.jpg?from=${encodeURIComponent(this.src.from)}&at=${at}`;
        const res = await fetch(url, { signal: AbortSignal.any ? AbortSignal.any([this.abort.signal, AbortSignal.timeout(20000)]) : this.abort.signal });
        if (!res.ok) throw new Error("thumb " + res.status);
        const bmp = await createImageBitmap(await res.blob(), { resizeWidth: 320, resizeQuality: "medium" });
        if (key !== this.key) { bmp.close(); return; }
        this.frames.set(at, bmp);
        if (this.want !== null && this.hovering) this.paintFor(this.want);
      } catch (_) {
        if (!priority && key === this.key) this.grid.push(at); // retry later
      } finally {
        this.busy = false;
        this.abort = null;
        this.priorityRunning = false;
        const hoverWaiting = this.want !== null && !this.frames.has(this.want);
        if (key === this.key) this.schedulePump(priority || hoverWaiting ? 0 : 600);
      }
    },

    // ---- hover ---------------------------------------------------------------------
    onEnter: () => { scrub.hovering = true; },
    onLeave: () => {
      scrub.hovering = false;
      if (!document.documentElement.className.includes("active-slider-within")) scrub.hide();
    },

    onMove: (e) => {
      const self = scrub;
      if (!self.slider || !self.ui) return;
      const dragging = document.documentElement.className.includes("active-slider-within");
      if (!self.hovering && !dragging) return;
      // same maths Stremio uses to turn the cursor into a time, so everything lines up exactly
      const r = self.slider.getBoundingClientRect();
      const onBar = e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 16 && e.clientY <= r.bottom + 16;
      if (!onBar && !dragging) {
        self.hovering = false;
        self.hide();
        return;
      }
      const frac = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
      self.show(frac, r);
    },

    hide() {
      if (this.ui) this.ui.classList.remove("is-on");
      clearTimeout(this.timer);
      this.want = null;
    },

    show(frac, rect) {
      const v = this.video();
      const duration = v && isFinite(v.duration) ? v.duration : null;
      if (!duration) { this.hide(); return; }
      const t = frac * duration;
      const ui = this.ui;
      ui.classList.add("is-on");

      // lighter fill from the playhead to the cursor — only ahead of the playhead
      const played = Math.min(1, (v.currentTime || 0) / duration);
      const fill = ui.firstElementChild;
      fill.style.left = (played * 100) + "%";
      fill.style.width = (Math.max(0, frac - played) * 100) + "%";

      // tooltip follows the cursor but never leaves the player
      const tip = ui.querySelector(".dx-scrub-tip");
      const playerRect = this.slider.closest('[class*="player-container"]').getBoundingClientRect();
      const half = tip.offsetWidth / 2 || 130;
      const x = rect.left + frac * rect.width;
      const clamped = Math.min(Math.max(x, playerRect.left + half + 12), playerRect.right - half - 12);
      tip.style.left = (clamped - rect.left) + "px";
      ui.querySelector(".dx-scrub-time").textContent = formatClock(t);

      if (!settings.seekPreviews) { ui.classList.remove("has-frame"); return; }
      this.checkStream();
      const bucket = Math.round(t / this.BUCKET) * this.BUCKET;
      this.paintFor(bucket);
      if (!this.frames.has(bucket)) {
        clearTimeout(this.timer);
        // ask for the exact frame once the cursor settles; meanwhile the nearest one is shown
        this.timer = setTimeout(() => {
          this.want = bucket;
          // a background frame is downloading — cancel it so what you point at comes first
          if (this.busy && !this.priorityRunning && this.abort) this.abort.abort();
          else this.pump();
        }, 180);
      }
    },

    // Show the exact frame if we have it, otherwise the closest one we have
    paintFor(t) {
      if (!this.frames.size) {
        if (this.ui) {
          this.ui.classList.remove("has-frame");
          this.ui.classList.toggle("is-loading", !!this.src);
        }
        return;
      }
      let best = null;
      let bestD = Infinity;
      for (const k of this.frames.keys()) {
        const d = Math.abs(k - t);
        if (d < bestD) { bestD = d; best = k; }
      }
      const v = this.video();
      const near = v && isFinite(v.duration) ? Math.max(v.duration * 0.035, 90) : 600;
      if (best === null || bestD > near) {
        // nothing close yet — show the frame box with a loading shimmer while the exact frame comes in
        this.ui.classList.remove("has-frame");
        this.ui.classList.toggle("is-loading", !!this.src);
        return;
      }
      this.paint(this.frames.get(best));
    },

    paint(bmp) {
      if (!this.ui || !bmp) return;
      const c = this.canvas;
      if (c.width !== bmp.width || c.height !== bmp.height) {
        c.width = bmp.width;
        c.height = bmp.height;
      }
      c.getContext("2d").drawImage(bmp, 0, 0);
      this.ui.classList.remove("is-loading");
      this.ui.classList.add("has-frame");
    },
  };

