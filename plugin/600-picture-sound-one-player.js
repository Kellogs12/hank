  // ---------------------------------------------------------------------------
  // Picture & sound: one player button for zoom / black-bar removal, Dialogue boost and Night
  // mode, click-the-line subtitle sync and a second subtitle language
  // ---------------------------------------------------------------------------

  const NO_CROP = { t: 0, r: 0, b: 0, l: 0 };

  // Where the picture is inside the player: `frame` is the whole video frame (it reaches past the
  // edges when zoomed or cropped), `visible` the part you can see. Follows Stremio's own
  // Fit / Crop / Stretch button (object-fit) and dx.bi's zoom (object-view-box).
  function pictureBox(v) {
    const box = v.getBoundingClientRect();
    const host = v.parentElement.getBoundingClientRect();
    const vw = v.videoWidth || 16;
    const vh = v.videoHeight || 9;
    const c = frame.video === v ? frame.crop() : NO_CROP;
    const cw = vw * (1 - c.l - c.r);
    const ch = vh * (1 - c.t - c.b);
    const fit = v.style.objectFit || getComputedStyle(v).objectFit;
    let sx = Math.min(box.width / cw, box.height / ch);
    let sy = sx;
    if (fit === "cover") sx = sy = Math.max(box.width / cw, box.height / ch);
    else if (fit === "fill") { sx = box.width / cw; sy = box.height / ch; }
    const shownLeft = box.left - host.left + (box.width - cw * sx) / 2;
    const shownTop = box.top - host.top + (box.height - ch * sy) / 2;
    const left = Math.max(0, shownLeft);
    const top = Math.max(0, shownTop);
    return {
      frame: { left: shownLeft - c.l * vw * sx, top: shownTop - c.t * vh * sy, w: vw * sx, h: vh * sy },
      visible: { left, top, w: Math.min(host.width, shownLeft + cw * sx) - left, h: Math.min(host.height, shownTop + ch * sy) - top },
    };
  }

  // Can we read this video's pixels (and so its sound)? Streams from other sites without CORS
  // can't be: the picture can't be measured and Web Audio would only hear silence.
  function readableVideo(v) {
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      const ctx = c.getContext("2d");
      ctx.drawImage(v, 0, 0, 1, 1);
      ctx.getImageData(0, 0, 1, 1);
      return true;
    } catch (_) {
      return false;
    }
  }

  // ---- Zoom, and removing black bars that are part of the video itself (a 2.39:1 film in a 16:9
  // file on an ultrawide screen). The video element crops with object-view-box, so Stremio's
  // subtitles stay on screen and its Fit / Crop / Stretch still applies to what's left.
  const ZOOMS = { off: "Off", auto: "Remove black bars", "1.1": "110%", "1.25": "125%", "1.33": "133%" };

  const frame = {
    video: null,
    mode: "off",
    seen: null,        // smallest bars measured so far, as fractions { tb, lr }
    samples: 0,
    timer: null,
    unreadable: new WeakSet(),

    ensure(video) {
      if (video !== this.video) {
        if (this.video) this.video.style.removeProperty("object-view-box");
        this.video = video;
        this.mpvApplied = null;
        this.seen = null;
        this.samples = 0;
        clearTimeout(this.timer);
        this.timer = null;
      }
      if (!video) return;
      this.mode = settings.pictureSound ? tune.prefs().zoom : "off";
      if (this.mode === "auto" && !this.timer && !this.unreadable.has(video)) this.schedule(1200);
      this.apply();
    },

    crop() {
      if (this.mode === "auto") {
        // two looks before trusting it: the first frame might just be a dark scene
        if (!this.seen || this.samples < 2) return NO_CROP;
        const clean = (f) => (f >= 0.02 ? Math.max(0, f - 0.003) : 0);
        const tb = clean(this.seen.tb);
        const lr = clean(this.seen.lr);
        return { t: tb, r: lr, b: tb, l: lr };
      }
      const z = parseFloat(this.mode);
      if (!(z > 1)) return NO_CROP;
      const f = (1 - 1 / z) / 2;
      return { t: f, r: f, b: f, l: f };
    },

    apply() {
      const v = this.video;
      if (!v) return;
      if (window.__dxbiMpv) { this.applyMpv(); return; }
      const c = this.crop();
      const pc = (f) => `${(f * 100).toFixed(2)}%`;
      const value = c.t || c.r || c.b || c.l ? `inset(${pc(c.t)} ${pc(c.r)} ${pc(c.b)} ${pc(c.l)})` : "";
      if (v.dataset.dxViewBox === value) return;
      v.dataset.dxViewBox = value;
      if (value) v.style.setProperty("object-view-box", value);
      else v.style.removeProperty("object-view-box");
      if (enhance.video === v) enhance.render(true);
      sub2.place();
    },

    // The dx.bi app's mpv player: zoom with video-zoom, black bars with video-crop (source pixels)
    applyMpv() {
      const mpv = window.__dxbiMpv;
      const z = parseFloat(this.mode);
      const c = this.mode === "auto" ? this.crop() : NO_CROP;
      const vp = mpv.get("video-params") || {};
      let crop = "";
      if ((c.t || c.l) && vp.w && vp.h) {
        const x = Math.round(vp.w * c.l), y = Math.round(vp.h * c.t);
        crop = `${vp.w - x - Math.round(vp.w * c.r)}x${vp.h - y - Math.round(vp.h * c.b)}+${x}+${y}`;
      }
      const key = `${z > 1 ? z : 0}|${crop}`;
      if (this.mpvApplied === key) return;
      this.mpvApplied = key;
      mpv.set("video-zoom", z > 1 ? Math.log2(z) : 0);
      mpv.set("video-crop", crop);
      sub2.place();
    },

    schedule(ms) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.timer = null;
        this.detect();
      }, ms);
    },

    detect() {
      const v = this.video;
      if (!v || this.mode !== "auto" || !v.isConnected) return;
      if (window.__dxbiMpv && v.readyState >= 2 && !v.paused && !document.hidden) {
        window.__dxbiMpv.measureBars().then((found) => this.measured(found)).catch(() => this.schedule(5000));
        return;
      }
      if (v.readyState >= 2 && !v.paused && v.videoWidth && !document.hidden) {
        const found = this.measure(v);
        if (found === false) {
          this.unreadable.add(v);
          playerToast(t("Black bars can't be measured on this stream"));
          return;
        }
        if (found) {
          // letterbox bars are even: trust the thinner side, and the thinnest seen so far, so a
          // dark sky or floor never gets cut off
          const tb = Math.min(found.t, found.b);
          const lr = Math.min(found.l, found.r);
          this.seen = this.seen ? { tb: Math.min(this.seen.tb, tb), lr: Math.min(this.seen.lr, lr) } : { tb, lr };
          this.samples++;
          this.apply();
        }
      }
      // look often at first, then now and then
      this.schedule(this.samples < 6 ? 2500 : 30000);
    },

    // A measurement from the app's mpv player (same rules as the browser one above)
    measured(found) {
      if (this.mode !== "auto" || !this.video) return;
      if (found) {
        const tb = Math.min(found.t, found.b);
        const lr = Math.min(found.l, found.r);
        this.seen = this.seen ? { tb: Math.min(this.seen.tb, tb), lr: Math.min(this.seen.lr, lr) } : { tb, lr };
        this.samples++;
        this.apply();
      }
      this.schedule(this.samples < 6 ? 2500 : 30000);
    },

    measure(v) {
      const w = 320;
      const h = Math.max(2, Math.round((w * v.videoHeight) / v.videoWidth));
      const c = this.canvas || (this.canvas = document.createElement("canvas"));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const ctx = c.getContext("2d", { willReadFrequently: true });
      let data;
      try {
        ctx.drawImage(v, 0, 0, w, h);
        data = ctx.getImageData(0, 0, w, h).data;
      } catch (_) {
        return false;
      }
      // a line counts as picture when a few of its pixels are clearly brighter than black
      const lit = (i) => data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722 > 28;
      const row = (y) => { let n = 0; for (let x = 0; x < w; x++) if (lit((y * w + x) * 4)) n++; return n > w * 0.02; };
      const col = (x) => { let n = 0; for (let y = 0; y < h; y++) if (lit((y * w + x) * 4)) n++; return n > h * 0.02; };
      let t = 0;
      while (t < h && !row(t)) t++;
      if (t >= h) return null; // a black frame tells us nothing
      let b = 0;
      while (b < h && !row(h - 1 - b)) b++;
      let l = 0;
      while (l < w && !col(l)) l++;
      let r = 0;
      while (r < w && !col(w - 1 - r)) r++;
      // mostly dark frames can't be trusted either
      if (h - t - b < h * 0.35 || w - l - r < w * 0.35) return null;
      return { t: t / h, b: b / h, l: l / w, r: r / w };
    },
  };

  // ---- Dialogue boost and Night mode through Web Audio. Surround sound is folded down to stereo
  // with the centre (dialogue) channel raised; Night mode also evens out loud and quiet scenes.
  // Nothing is touched until one of them is chosen.
  const SOUND_MODES = {
    normal: { centre: 0.707, surround: 0.707, low: 0, presence: 0, threshold: 0, ratio: 1, makeup: 1 },
    dialogue: { centre: 1.2, surround: 0.5, low: -3, presence: 5, threshold: -26, ratio: 3, makeup: 1.4 },
    night: { centre: 1.2, surround: 0.45, low: -6, presence: 4, threshold: -42, ratio: 8, makeup: 2.4 },
  };
  // Speech EQ (lows down, presence up) and compression, as in SOUND_MODES; mpv folds surround to stereo
  const MPV_SOUND = {
    normal: "",
    dialogue: "lavfi=[lowshelf=f=200:g=-3,equalizer=f=2500:t=q:w=1:g=5,acompressor=threshold=-26dB:ratio=3:makeup=1.4]",
    night: "lavfi=[lowshelf=f=200:g=-6,equalizer=f=2500:t=q:w=1:g=4,acompressor=threshold=-42dB:ratio=8:makeup=2.4,alimiter=limit=0.95]",
  };
  const SOUND_LABEL = { normal: "Normal", dialogue: "Dialogue boost", night: "Night mode" };

  const sound = {
    ctx: null,
    unreadable: new WeakSet(),
    waiting: false,

    ensure(video) {
      if (!video) return;
      const mode = settings.pictureSound ? tune.prefs().audio : "normal";
      if (window.__dxbiMpv) {
        // The dx.bi app's mpv player: the same sound modes as mpv audio filters
        if (this.mpvMode === mode) return;
        this.mpvMode = mode;
        window.__dxbiMpv.set("af", MPV_SOUND[mode] || "");
        return;
      }
      // kept on the element: a video can be connected to Web Audio only once, even across reloads
      let g = video.__dxSound || null;
      if (!g && mode === "normal") return;
      if (!g) g = this.build(video);
      if (g) this.set(g, mode);
    },

    build(v) {
      if (this.unreadable.has(v)) return null;
      if (v.readyState < 2) return null; // try again once it has a frame to check
      if (!readableVideo(v)) {
        this.unreadable.add(v);
        playerToast(t("Sound modes aren't available for this stream"));
        return null;
      }
      try {
        if (!this.ctx) this.ctx = window.__dxbiAudio || (window.__dxbiAudio = new AudioContext({ latencyHint: "playback" }));
      } catch (_) {
        return null;
      }
      const ctx = this.ctx;
      // Connecting the video while the context is suspended would silence it: wait for a click
      if (ctx.state !== "running") {
        ctx.resume().catch(() => {});
        if (!this.waiting) {
          this.waiting = true;
          const wake = () => {
            this.waiting = false;
            ctx.resume().then(() => scheduleSync()).catch(() => {});
          };
          window.addEventListener("pointerdown", wake, { once: true, capture: true });
          window.addEventListener("keydown", wake, { once: true, capture: true });
        }
        return null;
      }
      let src;
      try {
        src = ctx.createMediaElementSource(v);
      } catch (_) {
        this.unreadable.add(v);
        return null;
      }
      // 5.1 arrives as L R C LFE SL SR; stereo only fills L and R, the rest stay silent
      const split = ctx.createChannelSplitter(6);
      const merge = ctx.createChannelMerger(2);
      src.connect(split);
      const route = (from, to, gain) => {
        const n = ctx.createGain();
        n.gain.value = gain;
        split.connect(n, from);
        n.connect(merge, 0, to);
        return n;
      };
      route(0, 0, 1);
      route(1, 1, 1);
      const centre = [route(2, 0, 0.707), route(2, 1, 0.707)];
      const surround = [route(4, 0, 0.707), route(5, 1, 0.707)];
      const low = ctx.createBiquadFilter();
      low.type = "lowshelf";
      low.frequency.value = 200;
      const presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 2500;
      presence.Q.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.knee.value = 12;
      comp.attack.value = 0.005;
      comp.release.value = 0.3;
      const makeup = ctx.createGain();
      // a brick wall at the end so the extra loudness never clips
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.1;
      merge.connect(low).connect(presence).connect(comp).connect(makeup).connect(limiter).connect(ctx.destination);
      const g = { ctx, centre, surround, low, presence, comp, makeup, mode: null };
      v.__dxSound = g;
      return g;
    },

    set(g, mode) {
      if (g.mode === mode) return;
      g.mode = mode;
      const p = SOUND_MODES[mode] || SOUND_MODES.normal;
      const t = g.ctx.currentTime;
      const glide = (param, value) => param.setTargetAtTime(value, t, 0.08);
      for (const n of g.centre) glide(n.gain, p.centre);
      for (const n of g.surround) glide(n.gain, p.surround);
      glide(g.low.gain, p.low);
      glide(g.presence.gain, p.presence);
      g.comp.threshold.setValueAtTime(p.threshold, t);
      g.comp.ratio.setValueAtTime(p.ratio, t);
      glide(g.makeup.gain, p.makeup);
    },
  };

  // Stremio guesses untyped SRTs from a leading "1\n". Windows often leaves the MIME
  // empty (or calls them text/plain), so BOMs and other first cue numbers get rejected.
  // Supply the MIME from the extension and leave the bytes, import and selection to Stremio.
  function onSubtitleDrop(e) {
    if (currentRoute() !== "player") return;
    const files = e.dataTransfer?.files;
    const file = files?.[0];
    const type = file && (/\.srt$/i.test(file.name) ? "application/x-subrip" : /\.vtt$/i.test(file.name) ? "text/vtt" : null);
    if (!type || file.type === type) return;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(new File([file], file.name, { type, lastModified: file.lastModified }));
      for (let i = 1; i < files.length; i++) transfer.items.add(files[i]);
      // Keep the original drop: Stremio also uses it to dismiss its drag overlay.
      Object.defineProperty(e, "dataTransfer", { value: transfer });
    } catch (err) { log("subtitle drop", err); }
  }

  // ---- Subtitle files: Stremio's server turns any addon subtitle into WebVTT
  function parseCues(text) {
    const time = (str) => {
      const m = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/.exec(str || "");
      return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, "0") / 1000 : NaN;
    };
    const cues = [];
    for (const block of String(text).replace(/\r/g, "").split(/\n{2,}/)) {
      const lines = block.split("\n");
      const i = lines.findIndex((l) => l.includes("-->"));
      if (i < 0) continue;
      const [a, b] = lines[i].split("-->");
      const start = time(a);
      const end = time(b);
      const body = lines.slice(i + 1).join("\n").replace(/<[^>]+>/g, "").replace(/\{\\[^}]*\}/g, "").trim();
      if (isFinite(start) && isFinite(end) && body) cues.push({ start, end, text: body });
    }
    return cues.sort((x, y) => x.start - y.start);
  }

  // Last cue that started at or before t (binary search), -1 when none has
  function cueIndex(cues, t) {
    let lo = 0;
    let hi = cues.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (cues[mid].start <= t) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return found;
  }

  const subtitleFiles = {
    cache: new Map(), // addon subtitle URL → Promise<cues | null>

    load(url, fallback) {
      if (!this.cache.has(url)) {
        const viaServer = url.includes("/subtitles.vtt?") ? url : `${streamingServerUrl()}/subtitles.vtt?from=${encodeURIComponent(url)}`;
        const get = (u) => fetch(u, { signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
        const p = get(viaServer).catch(() => get(fallback || url)).then(parseCues).catch(() => null);
        this.cache.set(url, p);
        if (this.cache.size > 16) this.cache.delete(this.cache.keys().next().value);
      }
      return this.cache.get(url);
    },

    // The subtitles Stremio is showing, their delay (ms, later is positive) and every other choice.
    // The player's own state is the live truth; the core's saved stream state is only a fallback
    // (it can name a track that isn't switched on).
    async current() {
      const st = stremioVideoState();
      if (st) {
        const list = Array.isArray(st.extraSubtitlesTracks) ? st.extraSubtitlesTracks : [];
        const entry = st.selectedExtraSubtitlesTrackId ? list.find((x) => x.id === st.selectedExtraSubtitlesTrackId) || null : null;
        const track = entry ? { id: entry.id, embedded: false } : st.selectedSubtitlesTrackId ? { id: st.selectedSubtitlesTrackId, embedded: true } : null;
        return { track, entry, delay: Number(st.extraSubtitlesDelay) || 0, list };
      }
      const s = await core().getState("player").catch(() => null);
      const ss = (s && s.streamState) || {};
      const list = (s && Array.isArray(s.subtitles) && s.subtitles) || [];
      const track = ss.subtitleTrack || null;
      const entry = track && !track.embedded ? list.find((x) => x.id === track.id) : null;
      return { track, entry, delay: Number(ss.subtitleDelay) || 0, list };
    },
  };

  // Stremio keeps the player's state and handlers inside its React component
  function stremioPlayerFiber() {
    const root = document.querySelector('[class*="player-container"]');
    const key = root && Object.keys(root).find((k) => k.startsWith("__reactFiber"));
    let f = key ? root[key] : null;
    while (f && typeof f.type !== "function") f = f.return;
    if (!f) return null;
    // a DOM node can point at the previous render's copy: use the one in the committed tree
    let top = f;
    while (top.return) top = top.return;
    return top.stateNode && top.stateNode.current === top ? f : f.alternate || f;
  }

  // The <video> wrapper's state: selected subtitles, their delay, every subtitle choice, HDR…
  function stremioVideoState() {
    const f = stremioPlayerFiber();
    for (let h = f && f.memoizedState, n = 0; h && n < 500; h = h.next, n++) {
      const v = h.memoizedState;
      if (v && typeof v === "object" && !Array.isArray(v) && "selectedExtraSubtitlesTrackId" in v && "extraSubtitlesTracks" in v) return v;
    }
    return null;
  }

  // The subtitle delay setter is the handler that records `subtitleDelay` for the stream
  function stremioPlayerHandler(test) {
    const f = stremioPlayerFiber();
    for (const fiber of [f, f && f.alternate]) {
      for (let h = fiber && fiber.memoizedState, n = 0; h && n < 500; h = h.next, n++) {
        const value = Array.isArray(h.memoizedState) ? h.memoizedState[0] : h.memoizedState;
        if (typeof value === "function" && test(String(value))) return value;
      }
    }
    return null;
  }

  function setSubtitleDelay(ms) {
    const fn = stremioPlayerHandler((src) => src.includes("subtitleDelay:"));
    if (!fn) return false;
    fn(Math.round(ms / 50) * 50);
    return true;
  }

  const formatDelay = (ms) => `${ms > 0 ? "+" : ms < 0 ? "−" : ""}${Math.round(Math.abs(ms) / 10) / 100} s`;

  // ---- A second subtitle language above the picture (for learning a language, or a friend)
  const SUB_LANGS = { fre: "fra", ger: "deu", dut: "nld", chi: "zho", per: "fas", cze: "ces", gre: "ell", rum: "ron", baq: "eus", arm: "hye", geo: "kat", ice: "isl", mac: "mkd", may: "msa", bur: "mya", slo: "slk", alb: "sqi", wel: "cym", tib: "bod", pob: "pt-BR", scc: "srp", scr: "hrv" };
  let langNames = null;
  function languageName(code) {
    try {
      langNames = langNames || new Intl.DisplayNames(["en"], { type: "language" });
      const name = langNames.of(SUB_LANGS[code] || code);
      if (name && name !== code) return name;
    } catch (_) { /* unknown code */ }
    return code;
  }

  const sub2 = {
    el: null,
    video: null,
    cues: null,
    url: null,
    timer: null,
    delay: 0,
    shown: "",

    async ensure(video) {
      const lang = settings.pictureSound ? tune.prefs().sub2 : "";
      if (!video || !lang) { this.stop(); return; }
      if (video !== this.video) { this.stop(); this.video = video; }
      const now = await subtitleFiles.current();
      this.delay = now.delay;
      const pick = now.list.find((x) => x.lang === lang && (!now.track || x.id !== now.track.id));
      if (!pick) { this.clear(); return; }
      if (pick.url !== this.url) {
        this.url = pick.url;
        this.cues = null;
        const cues = await subtitleFiles.load(pick.url, pick.fallbackUrl);
        if (this.url !== pick.url) return;
        this.cues = cues;
      }
      if (!this.el || !this.el.isConnected) {
        this.el = document.createElement("div");
        this.el.className = "dx-sub2";
        video.parentElement.append(this.el);
        this.place();
      }
      if (!this.timer) this.timer = setInterval(() => this.draw(), 120);
    },

    draw() {
      const v = this.video;
      if (!v || !v.isConnected || !this.el) { this.stop(); return; }
      let text = "";
      if (this.cues) {
        // moves with Stremio's subtitle delay, like the main subtitles
        const t = v.currentTime - this.delay / 1000;
        const i = cueIndex(this.cues, t);
        for (let j = i; j >= 0 && j > i - 3; j--) {
          if (this.cues[j].end > t) { text = this.cues[j].text; break; }
        }
      }
      if (text === this.shown) return;
      this.shown = text;
      this.place();
      this.el.replaceChildren();
      if (text) {
        const span = document.createElement("span");
        span.textContent = text;
        this.el.append(span);
      }
    },

    // Just inside the top of the picture
    place() {
      const v = this.video;
      if (!this.el || !v || !v.isConnected) return;
      const box = pictureBox(v).visible;
      this.el.style.left = Math.round(box.left) + "px";
      this.el.style.width = Math.round(box.w) + "px";
      this.el.style.top = Math.round(box.top + box.h * 0.05) + "px";
    },

    clear() {
      this.shown = "";
      if (this.el) this.el.replaceChildren();
    },

    stop() {
      clearInterval(this.timer);
      this.timer = null;
      if (this.el) this.el.remove();
      this.el = null;
      this.video = null;
      this.cues = null;
      this.url = null;
      this.shown = "";
    },
  };

  // ---- HDR videos: an html class lets dimmed subtitles apply (see EXTRAS_CSS)
  const hdrVideo = {
    src: null,
    hdr: false,

    check(v) {
      const want = settings.hdrSubtitles === "dim" && !!v;
      if (want && v.currentSrc !== this.src && v.readyState >= 2) {
        this.src = v.currentSrc;
        this.hdr = false;
        try {
          const f = new VideoFrame(v);
          this.hdr = f.colorSpace && (f.colorSpace.transfer === "pq" || f.colorSpace.transfer === "hlg");
          f.close();
        } catch (_) { this.src = null; /* no frame yet, or not readable */ }
      }
      document.documentElement.classList.toggle("dx-hdr-subs", want && this.hdr);
    },
  };

  // ---- The panel
  const tune = {
    el: null,
    btn: null,
    video: null,
    syncTimer: null,

    prefs() {
      const p = store.get(viewers.key("tune"), null) || {};
      return { zoom: ZOOMS[p.zoom] ? p.zoom : "off", audio: SOUND_MODES[p.audio] ? p.audio : "normal", sub2: typeof p.sub2 === "string" ? p.sub2 : "" };
    },

    save(change) {
      store.set(viewers.key("tune"), { ...this.prefs(), ...change });
    },

    ensure() {
      const video = currentRoute() === "player" ? document.querySelector('[class*="player-container"] video') : null;
      if (video !== this.video) {
        this.video = video;
        if (!video) this.close();
      }
      frame.ensure(video);
      // Stremio's Fit / Crop / Stretch: redraw the upscaled picture even while paused
      const fit = video ? video.style.objectFit : "";
      if (fit !== this.fit) {
        this.fit = fit;
        if (video && enhance.video === video) enhance.render(true);
        sub2.place();
      }
      sound.ensure(video);
      sub2.ensure(video).catch(() => { /* player state not ready */ });
      hdrVideo.check(video);
      this.ensureButton();
    },

    ensureButton() {
      const row = document.querySelector('[class*="player-container"] [class*="control-bar-buttons-container"]');
      const existing = row && row.querySelector(":scope > .dx-tune-btn");
      if (!row || !settings.pictureSound) {
        if (existing) existing.remove();
        if (!settings.pictureSound) this.close();
        return;
      }
      if (existing) {
        const p = this.prefs();
        existing.classList.toggle("is-on", p.zoom !== "off" || p.audio !== "normal" || !!p.sub2);
        return;
      }
      const b = document.createElement("div");
      b.className = "dx-seek dx-tune-btn";
      b.title = t("Picture & sound");
      b.setAttribute("role", "button");
      b.innerHTML = ICONS.tune;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (this.el) this.close();
        else this.open();
      });
      row.insertBefore(b, row.querySelector(":scope > .dx-enh-btn") || row.querySelector(":scope > .dx-player-title") || null);
      this.btn = b;
    },

    open() {
      const root = document.querySelector('[class*="player-container"]');
      if (!root) return;
      ensureExtrasStyle();
      streamInfo.close();
      const el = document.createElement("div");
      el.className = "dxt-panel";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-label", t("Picture & sound"));
      // keep Stremio from pausing, seeking or changing volume behind the panel
      for (const type of ["pointerdown", "mousedown", "mouseup", "dblclick", "wheel", "touchstart"]) el.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onClick(e);
      });
      el.addEventListener("change", (e) => {
        if (e.target.matches(".dxt-select")) {
          this.save({ sub2: e.target.value });
          sub2.stop();
          this.ensure();
          this.render();
          playerToast(e.target.value ? t("Second subtitles: {language}", { language: languageName(e.target.value) }) : t("Second subtitles off"));
        }
      });
      root.append(el);
      this.el = el;
      this.render();
      requestAnimationFrame(() => el.classList.add("is-open"));
      this.syncTimer = setInterval(() => this.renderSync(), 500);
      window.addEventListener("pointerdown", this.onOutside, true);
      window.addEventListener("keydown", this.onKey, true);
    },

    close() {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
      window.removeEventListener("pointerdown", this.onOutside, true);
      window.removeEventListener("keydown", this.onKey, true);
      if (this.el) this.el.remove();
      this.el = null;
    },

    onOutside: (e) => {
      if (tune.el && !tune.el.contains(e.target) && !e.target.closest(".dx-tune-btn")) tune.close();
    },

    onKey: (e) => {
      if (tune.el && e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        tune.close();
      }
    },

    chips(group, entries, current) {
      return `<div class="dxt-opts">${entries.map(([value, label]) => `<button class="dxt-opt${value === current ? " is-on" : ""}" data-${group}="${esc(value)}">${esc(t(label))}</button>`).join("")}</div>`;
    },

    async render() {
      const el = this.el;
      if (!el) return;
      const p = this.prefs();
      const now = await subtitleFiles.current();
      if (this.el !== el) return;
      const langs = [...new Set(now.list.map((x) => x.lang).filter(Boolean))]
        .map((code) => [code, languageName(code)])
        .sort((a, b) => a[1].localeCompare(b[1]));
      const zoomNote = p.zoom === "auto"
        ? t(frame.unreadable.has(this.video) ? "This stream can't be measured." : frame.samples < 2 ? "Measuring the picture…" : frame.crop().t || frame.crop().l ? "Black bars removed." : "No black bars found in the picture.")
        : t("The player's Fit / Crop / Stretch button still works on top.");
      const soundNote = t(sound.unreadable.has(this.video)
        ? "Not available for this stream."
        : { normal: "As the stream comes.", dialogue: "Raises voices and the centre speaker, and softens booming lows.", night: "Evens out loud and quiet scenes so you can keep the volume down." }[p.audio]);
      el.innerHTML = `
        <div class="dxt-sec">
          <div class="dxt-label">${esc(t("Picture"))}</div>
          ${this.chips("zoom", Object.entries(ZOOMS), p.zoom)}
          <p class="dxt-note">${esc(zoomNote)}</p>
        </div>
        <div class="dxt-sec">
          <div class="dxt-label">${esc(t("Sound"))}</div>
          ${this.chips("audio", Object.entries(SOUND_LABEL), p.audio)}
          <p class="dxt-note">${esc(soundNote)}</p>
        </div>
        <div class="dxt-sec">
          <div class="dxt-label">${esc(t("Subtitle sync"))} <span class="dxt-delay"></span></div>
          <div class="dxt-sync"></div>
        </div>
        <div class="dxt-sec">
          <div class="dxt-label">${esc(t("Second subtitles"))}</div>
          <select class="dxt-select" aria-label="${esc(t("Second subtitles"))}">
            <option value="">${esc(t("Off"))}</option>
            ${langs.map(([code, name]) => `<option value="${esc(code)}"${code === p.sub2 ? " selected" : ""}>${esc(name)}</option>`).join("")}
          </select>
          <p class="dxt-note">${esc(t(langs.length ? "Shown at the top of the picture, alongside the subtitles you picked." : "No subtitles were found for this video."))}</p>
        </div>`;
      this.syncKey = "";
      this.renderSync();
    },

    // The lines around now: click the one you just heard and the subtitles move to match
    async renderSync() {
      const el = this.el && this.el.querySelector(".dxt-sync");
      const v = this.video;
      if (!el || !v) return;
      const now = await subtitleFiles.current();
      const label = this.el && this.el.querySelector(".dxt-delay");
      if (label) label.textContent = now.delay ? formatDelay(now.delay) : "";
      let html;
      let key;
      if (!now.track) {
        key = "none";
        html = `<p class="dxt-note">${esc(t("Turn subtitles on from the subtitles menu first."))}</p>`;
      } else if (!now.entry) {
        key = "embedded";
        html = `<p class="dxt-note">${esc(t("These subtitles are part of the video file; Stremio can only shift subtitles that come from addons."))}</p>`;
      } else {
        const cues = await subtitleFiles.load(now.entry.url, now.entry.fallbackUrl);
        if (!cues || !cues.length) {
          key = "nofile";
          html = `<p class="dxt-note">${esc(t("Couldn't read these subtitles."))}</p>`;
        } else {
          const at = v.currentTime - now.delay / 1000;
          const i = cueIndex(cues, at);
          const from = Math.max(0, i - 3);
          const rows = cues.slice(from, Math.max(from, i) + 4);
          key = `${now.entry.url}|${from}|${now.delay}|${i}`;
          html = `<div class="dxt-lines">${rows.map((c, k) => {
            const idx = from + k;
            const state = idx === i && c.end > at ? " is-now" : idx > i ? " is-next" : "";
            return `<button class="dxt-line${state}" data-start="${c.start}"><span>${esc(c.text.replace(/\n/g, " ").slice(0, 90))}</span></button>`;
          }).join("")}</div>
          <p class="dxt-note">${esc(t("Click the line you just heard."))}</p>
          <div class="dxt-steps">
            <button class="dxt-opt" data-nudge="-250">−0.25 s</button>
            <button class="dxt-opt" data-nudge="0">${esc(t("Reset"))}</button>
            <button class="dxt-opt" data-nudge="250">+0.25 s</button>
          </div>`;
        }
      }
      if (key === this.syncKey || !this.el) return;
      this.syncKey = key;
      el.innerHTML = html;
    },

    async onClick(e) {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.dataset.zoom) {
        this.save({ zoom: btn.dataset.zoom });
        frame.seen = null;
        frame.samples = 0;
        this.ensure();
        playerToast(t("Picture: {mode}", { mode: t(ZOOMS[btn.dataset.zoom]) }));
        this.render();
        if (btn.dataset.zoom === "auto") setTimeout(() => this.render(), 6500);
      } else if (btn.dataset.audio) {
        this.save({ audio: btn.dataset.audio });
        if (sound.ctx) sound.ctx.resume().catch(() => {});
        this.ensure();
        playerToast(t("Sound: {mode}", { mode: t(SOUND_LABEL[btn.dataset.audio]) }));
        this.render();
      } else if (btn.dataset.start || btn.dataset.nudge) {
        const v = this.video;
        const now = await subtitleFiles.current();
        let ms;
        if (btn.dataset.start) {
          // you click a moment after the line was said
          ms = (v.currentTime - 0.5 - parseFloat(btn.dataset.start)) * 1000;
        } else {
          ms = btn.dataset.nudge === "0" ? 0 : now.delay + parseInt(btn.dataset.nudge, 10);
        }
        if (!setSubtitleDelay(ms)) {
          playerToast(t("Couldn't change the subtitle delay"));
          return;
        }
        playerToast(ms ? t("Subtitles {delay}", { delay: formatDelay(Math.round(ms / 50) * 50) }) : t("Subtitle delay reset"));
        setTimeout(() => this.renderSync(), 250);
      }
    },
  };

