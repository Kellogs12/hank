  // ---------------------------------------------------------------------------
  // Stream stats: what's playing and how well it's arriving, for every kind of stream. Takes over
  // Stremio's own Statistics menu (D), which only covers torrents. Never shows stream links, keys,
  // file paths or peer addresses: only the source's site name.
  // ---------------------------------------------------------------------------

  const CODEC_NAMES = {
    h264: "H.264", hevc: "HEVC", av1: "AV1", vp9: "VP9", vp8: "VP8", mpeg2video: "MPEG-2", mpeg4: "MPEG-4",
    aac: "AAC", ac3: "Dolby Digital", eac3: "Dolby Digital Plus", truehd: "Dolby TrueHD", dts: "DTS",
    flac: "FLAC", opus: "Opus", mp3: "MP3", vorbis: "Vorbis",
  };
  // Debrid services, found in the stream's host or in an addon's resolve link (".../resolve/realdebrid/...")
  const DEBRID_SERVICES = /real-?debrid|all-?debrid|premiumize|debrid-?link|torbox|offcloud|easy-?debrid/i;
  const DEBRID_NAMES = { realdebrid: "Real-Debrid", alldebrid: "AllDebrid", premiumize: "Premiumize", debridlink: "Debrid-Link", torbox: "TorBox", offcloud: "Offcloud", easydebrid: "EasyDebrid" };
  const STATS_HISTORY = 60; // seconds of speed in the graph

  function formatRate(bytesPerSec) {
    if (!(bytesPerSec >= 0)) return "–";
    if (bytesPerSec >= 1e6) return `${(bytesPerSec / 1e6).toFixed(bytesPerSec >= 1e8 ? 0 : 1)} MB/s`;
    return `${Math.round(bytesPerSec / 1e3)} KB/s`;
  }

  function formatBytes(bytes) {
    if (!(bytes >= 0)) return "–";
    if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
    return `${(bytes / 1e6).toFixed(bytes >= 1e8 ? 0 : 1)} MB`;
  }

  const streamInfo = {
    el: null,
    btn: null,
    timer: null,
    video: null,
    videoAt: 0,
    probes: new Map(),   // media URL -> probe (null while asking, false when it failed)
    history: [],         // per second: { rate (bytes/s), estimated }
    last: null,          // previous sample, for rates
    bytes: 0,            // converter bytes seen since the last sample
    observer: null,
    busy: false,

    // Always read the player's video from the page: switching streams in the player (next
    // episode) swaps it, and a remembered element can be the old one for a moment
    refresh() {
      const video = currentRoute() === "player" ? document.querySelector('[class*="player-container"] video') : null;
      if (video !== this.video) {
        this.video = video;
        this.videoAt = performance.now();
        this.history = [];
        this.last = null;
        this.bytes = 0;
      }
      return video;
    },

    ensure() {
      if (!this.refresh()) this.close();
      this.ensureButton();
    },

    // Replaces Stremio's torrent-only Statistics button (tagged by player.labelButtons)
    ensureButton() {
      const row = document.querySelector('[class*="player-container"] [class*="control-bar-buttons-container"]');
      if (!row) return;
      const stock = row.querySelector('[data-dx-label="Statistics"]');
      const existing = row.querySelector(":scope > .dx-stats-btn");
      if (!settings.streamStats) {
        if (existing) existing.remove();
        if (stock) delete stock.dataset.dxReplaced;
        this.close();
        return;
      }
      if (stock) stock.dataset.dxReplaced = "";
      if (existing) {
        existing.classList.toggle("is-on", !!this.el);
        return;
      }
      const b = document.createElement("div");
      b.className = "dx-seek dx-stats-btn";
      b.title = t("Stream stats (D)");
      b.setAttribute("role", "button");
      b.innerHTML = ICONS.chart;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggle();
      });
      row.insertBefore(b, row.querySelector(":scope > .dx-tune-btn") || row.querySelector(":scope > .dx-enh-btn") || row.querySelector(":scope > .dx-player-title") || null);
      this.btn = b;
    },

    onKey: (e) => {
      if (!settings.streamStats || currentRoute() !== "player" || e.code !== "KeyD" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || keys.typing(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      streamInfo.toggle();
    },

    toggle() {
      if (this.el) this.close();
      else this.open();
    },

    open() {
      const root = document.querySelector('[class*="player-container"]');
      if (!root || !this.refresh()) return;
      ensureExtrasStyle();
      tune.close();
      const el = document.createElement("div");
      el.className = "dxt-panel is-stats";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-label", t("Stream stats"));
      for (const type of ["pointerdown", "mousedown", "mouseup", "dblclick", "wheel", "touchstart"]) el.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (e.target.closest("[data-act=close]")) this.close();
      });
      root.append(el);
      this.el = el;
      // converter segments carry their size when the browser is allowed to see it
      try {
        this.observer = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) if (/\/hlsv2\//.test(e.name)) this.bytes += e.encodedBodySize || e.transferSize || 0;
        });
        this.observer.observe({ type: "resource" });
      } catch (_) { /* rates fall back to the buffer */ }
      this.tick();
      this.timer = setInterval(() => this.tick(), 1000);
      requestAnimationFrame(() => el.classList.add("is-open"));
      this.ensureButton();
      window.addEventListener("pointerdown", this.onOutside, true);
    },

    close() {
      clearInterval(this.timer);
      this.timer = null;
      if (this.observer) this.observer.disconnect();
      this.observer = null;
      window.removeEventListener("pointerdown", this.onOutside, true);
      if (this.el) this.el.remove();
      this.el = null;
      if (this.btn) this.btn.classList.remove("is-on");
    },

    onOutside: (e) => {
      if (streamInfo.el && !streamInfo.el.contains(e.target) && !e.target.closest(".dx-stats-btn")) streamInfo.close();
    },

    // Where this stream comes from. `media` is the real stream address (only ever used for requests)
    async source() {
      let stream = null;
      try {
        const s = await core().getState("player");
        stream = s && s.selected && s.selected.stream;
      } catch (_) { /* player state not ready */ }
      const v = this.video;
      const src = (v && (v.currentSrc || v.src)) || "";
      let media = null;
      let direct = false;
      try {
        if (/\/hlsv2\//.test(src)) media = new URL(src).searchParams.get("mediaURL");
        else if (/^https?:/i.test(src)) {
          media = src;
          direct = true;
        } else if (lastConverter && lastConverter.at >= this.videoAt - 15000) media = new URL(lastConverter.url).searchParams.get("mediaURL");
      } catch (_) { /* not a URL */ }
      let host = "";
      let path = "";
      try {
        if (media) ({ hostname: host, pathname: path } = new URL(media));
      } catch (_) { /* ignore */ }
      const debrid = (DEBRID_SERVICES.exec(`${host} ${path}`) || [""])[0].replace("-", "").toLowerCase();
      const torrent = stream && typeof stream.infoHash === "string" && /^[0-9a-f]{40}$/i.test(stream.infoHash)
        ? { ih: stream.infoHash.toLowerCase(), idx: Number.isInteger(stream.fileIdx) ? stream.fileIdx : null }
        : null;
      const kind = torrent ? "torrent" : debrid ? "debrid" : /^(127\.0\.0\.1|localhost|\[::1\])$/.test(host) ? "local" : media ? "direct" : "unknown";
      const site = debrid ? DEBRID_NAMES[debrid] : host.split(".").slice(-2).join(".");
      return { kind, torrent, media, direct, site, server: scrub.serverBase() };
    },

    probe(server, media) {
      if (!media) return null;
      if (!this.probes.has(media)) {
        if (this.probes.size > 20) this.probes.clear();
        this.probes.set(media, null);
        fetch(`${server}/hlsv2/probe?${new URLSearchParams([["mediaURL", media]])}`, { signal: AbortSignal.timeout(20000) })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => this.probes.set(media, j && Array.isArray(j.streams) ? j : false))
          .catch(() => this.probes.set(media, false));
      }
      return this.probes.get(media);
    },

    // Torrent numbers from the streaming server (per file, which leaves out peer addresses)
    async torrentStats(server, { ih, idx }) {
      try {
        const r = await fetch(`${server}/${ih}${idx === null ? "" : `/${idx}`}/stats.json`, { signal: AbortSignal.timeout(4000) });
        if (!r.ok) return null;
        const j = await r.json();
        const n = (x) => (typeof x === "number" && isFinite(x) ? x : null);
        return { peers: n(j.peers), cap: n(j.opts && j.opts.connections) || n(j.swarmSize), down: n(j.downloadSpeed), downloaded: n(j.downloaded), progress: n(j.streamProgress), length: n(j.streamLen) };
      } catch (_) {
        return null;
      }
    },

    async tick() {
      if (!this.el || this.busy) return;
      const v = this.refresh();
      if (!v) {
        this.close();
        return;
      }
      this.busy = true;
      try {
        const src = await this.source();
        const probe = this.probe(src.server, src.media);
        const torrent = src.torrent ? await this.torrentStats(src.server, src.torrent) : null;
        const now = performance.now();
        const t = v.currentTime;
        let ahead = 0;
        for (let i = 0; i < v.buffered.length; i++) {
          if (v.buffered.start(i) <= t + 0.5 && v.buffered.end(i) > t) ahead = v.buffered.end(i) - t;
        }
        const q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
        const bitrate = probe && probe.format ? (probe.streams.find((s) => s.track === "video") || {}).formatBitRate || 0 : 0;
        // Speed: the server's own figure for torrents, measured bytes when the browser shows them,
        // otherwise how fast the buffer grows (in seconds of video) times the bitrate
        let rate = null;
        let estimated = false;
        if (torrent && torrent.down !== null) rate = torrent.down;
        else if (this.last) {
          const dt = (now - this.last.at) / 1000;
          if (this.bytes > 0) rate = this.bytes / dt;
          else if (bitrate && dt > 0) {
            const loaded = Math.max(0, ahead - this.last.ahead + (t - this.last.t));
            rate = (loaded / dt) * (bitrate / 8);
            estimated = true;
          }
        }
        this.bytes = 0;
        if (rate !== null) {
          this.history.push({ rate, estimated });
          if (this.history.length > STATS_HISTORY) this.history.shift();
        }
        const dropped = q ? q.droppedVideoFrames : 0;
        const recent = this.last && q ? dropped - this.last.dropped : 0;
        this.last = { at: now, ahead, t, dropped };
        this.render({ v, src, probe, torrent, ahead, q, recent, rate, estimated, bitrate });
      } finally {
        this.busy = false;
      }
    },

    graph() {
      const h = this.history;
      if (h.length < 2) return '<div class="dxs-graph is-empty"></div>';
      const peak = Math.max(...h.map((x) => x.rate), 1);
      const pts = h.map((x, i) => `${((i + STATS_HISTORY - h.length) / (STATS_HISTORY - 1)) * 100},${(40 - (x.rate / peak) * 36).toFixed(1)}`);
      const first = pts[0].split(",")[0];
      return `<svg class="dxs-graph" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
          <polygon points="${first},40 ${pts.join(" ")} 100,40"/>
          <polyline points="${pts.join(" ")}"/>
        </svg>`;
    },

    render(s) {
      if (!this.el) return;
      const row = (label, value, note) => (value ? `<div class="dxs-row"><span>${esc(t(label))}</span><b>${esc(value)}${note ? `<small>${esc(note)}</small>` : ""}</b></div>` : "");
      const { v, src, probe, torrent, q } = s;
      const video = probe ? probe.streams.find((x) => x.track === "video") : null;
      const audio = probe ? probe.streams.filter((x) => x.track === "audio") : [];
      const codec = (c) => CODEC_NAMES[c] || (c ? c.toUpperCase() : "");
      const container = probe && probe.format ? ([[/matroska|webm/, "Matroska"], [/mp4|mov/, "MP4"], [/mpegts/, "MPEG-TS"], [/avi/, "AVI"]].find(([re]) => re.test(probe.format.name)) || [null, probe.format.name])[1] : "";
      const hdr = video ? (video.isDoVi ? "Dolby Vision" : video.isHdr ? "HDR" : "SDR") : "";
      const resolution = video && video.width ? `${video.width} × ${video.height}${video.frameRate ? ` · ${Math.round(video.frameRate * 100) / 100} fps` : ""}` : "";
      const decoded = v.videoWidth ? `${v.videoWidth} × ${v.videoHeight}` : "";
      const mpvHw = window.__dxbiMpv ? window.__dxbiMpv.get("hwdec-current") : null;
      const mode = t(window.__dxbiMpv ? "Played by mpv" : src.direct ? "Direct play" : convert.active() ? "Converted to H.264" : "Through the streaming server");
      const modeNote = window.__dxbiMpv ? (mpvHw && mpvHw !== "no" ? t("hardware decoding ({decoder})", { decoder: mpvHw }) : t("software decoding"))
        : src.direct ? "" : t(convert.active() ? "by the streaming server, for this PC" : "repackaged so the player can open it");
      const upscale = (enhance.video === v || window.__dxbiMpv) && enhance.mode !== "off" ? t(ENHANCE_LABEL[enhance.mode] || "") : "";
      const dropped = q ? t("{dropped} of {total}", { dropped: q.droppedVideoFrames.toLocaleString(), total: q.totalVideoFrames.toLocaleString() }) : "";
      const source = { torrent: t("Torrent"), debrid: t("Debrid ({service})", { service: src.site }), local: t("This computer"), direct: src.site, unknown: "" }[src.kind];
      const speed = s.rate === null ? (probe === null ? t("Measuring…") : "") : `${s.estimated ? "≈ " : ""}${formatRate(s.rate)}`;
      const speedNote = s.rate === null ? "" : t(torrent && torrent.progress >= 1 ? "the whole file is already here" : s.ahead >= 25 && !torrent ? "buffer full, loading as needed" : s.estimated ? "from how fast the buffer fills" : "");
      const info = probe === null ? `<p class="dxt-note">${esc(t("Reading the file…"))}</p>` : probe === false ? `<p class="dxt-note">${esc(t("The streaming server couldn't read this file's details."))}</p>` : "";
      this.el.innerHTML = `
        <div class="dxs-head"><b>${esc(t("Stream stats"))}</b><button class="dxs-close" data-act="close" aria-label="${esc(t("Close"))}">${ICONS.close}</button></div>
        <div class="dxt-sec">
          <div class="dxt-label">${esc(t("Video"))}</div>
          ${info}
          ${row("Resolution", resolution, decoded && video && decoded !== `${video.width} × ${video.height}` ? t("playing at {size}", { size: decoded }) : "")}
          ${row("Codec", video ? `${codec(video.codec)} · ${hdr}` : "")}
          ${row("Bitrate", s.bitrate ? `${(s.bitrate / 1e6).toFixed(1)} Mb/s` : "")}
          ${row("Container", container)}
        </div>
        ${audio.length ? `<div class="dxt-sec">
          <div class="dxt-label">${esc(t("Audio"))}</div>
          ${audio.slice(0, 3).map((a, i) => row(a.language && a.language !== "und" ? languageName(a.language) : t("Track {n}", { n: i + 1 }), `${codec(a.codec)}${a.channelLayout ? ` · ${a.channelLayout.replace(/\(.*\)/, "")}` : a.channels ? ` · ${a.channels} ch` : ""}`)).join("")}
          ${audio.length > 3 ? `<p class="dxt-note">${esc(t(audio.length === 4 ? "+1 more track" : "+{n} more tracks", { n: audio.length - 3 }))}</p>` : ""}
        </div>` : ""}
        <div class="dxt-sec">
          <div class="dxt-label">${esc(t("Playback"))}</div>
          ${row("Mode", mode, modeNote)}
          ${row("Upscaling", upscale)}
          ${row("Buffered", t("{seconds} s ahead", { seconds: s.ahead.toFixed(1) }))}
          ${row("Dropped frames", dropped, s.recent > 0 ? t("{n} just now", { n: s.recent }) : "")}
        </div>
        <div class="dxt-sec">
          <div class="dxt-label">${esc(t("Network"))}<span>${esc(speed)}</span></div>
          ${this.graph()}
          ${speedNote ? `<p class="dxt-note">${esc(speedNote)}</p>` : ""}
          ${row("Source", source)}
          ${torrent ? row("Peers", torrent.peers !== null ? (!torrent.cap ? t("{n} connected", { n: torrent.peers }) : torrent.cap < 200 ? t("{n} connected (limit {limit}: Settings → Streaming → Torrent profile → Fast or Ultra fast raises it)", { n: torrent.peers, limit: torrent.cap }) : t("{n} connected (limit {limit})", { n: torrent.peers, limit: torrent.cap })) : "") : ""}
          ${torrent && torrent.progress !== null ? row("Ready", t("{percent}% of the file", { percent: Math.floor(torrent.progress * 100) }), torrent.downloaded ? t("{size} downloaded this time", { size: formatBytes(torrent.downloaded) }) : "") : ""}
        </div>`;
    },
  };

