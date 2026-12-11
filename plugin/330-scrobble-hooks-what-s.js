  // ---------------------------------------------------------------------------
  // Scrobble hooks: what's playing, for trackers to follow (Trakt, AniList, MAL; none yet).
  // dx.bi.scrobble.on(fn) gets { action: "start" | "pause" | "stop", type, metaId, videoId, progress }
  // (progress 0–100). The web and desktop player report here; Hank's own players (TV, phone,
  // iPhone) through dxbi-tv.js
  // ---------------------------------------------------------------------------
  const scrobble = {
    listeners: new Set(),
    video: null,
    hash: null,
    media: null,
    started: false,
    progress: 0,

    on(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    },

    emit(action, media, progress) {
      if (!media || !media.metaId) return;
      const e = { action, type: media.type, metaId: media.metaId, videoId: media.videoId || null, progress: Math.round(Math.max(0, Math.min(100, progress || 0)) * 10) / 10 };
      for (const fn of this.listeners) {
        try { fn(e); } catch (err) { console.warn("[Hank] a scrobble listener failed", err); }
      }
    },

    // Called on every sync. (Hank's own players hand the web player a silent copy: dxbi-tv.js reports those)
    ensure() {
      const video = !window.__dxbiTv && currentRoute() === "player" ? document.querySelector('[class*="player-container"] video') : null;
      if (video === this.video && (!video || this.hash === location.hash)) return;
      if (this.started) this.emit("stop", this.media, this.progress);
      if (this.video) for (const t of ["playing", "pause", "ended", "timeupdate"]) this.video.removeEventListener(t, this.onEvent);
      this.video = video;
      this.hash = location.hash;
      this.media = null;
      this.started = false;
      this.progress = 0;
      if (!video) return;
      for (const t of ["playing", "pause", "ended", "timeupdate"]) video.addEventListener(t, this.onEvent);
      this.loadMedia(location.hash);
    },

    async loadMedia(hash) {
      const { getState } = core();
      for (let i = 0; i < 20 && getState && this.hash === hash && !this.media; i++) {
        try {
          const sel = (await getState("player"))?.selected;
          const mp = sel?.metaRequest?.path;
          if (mp && mp.id && this.hash === hash) this.media = { type: mp.type, metaId: mp.id, videoId: sel.streamRequest?.path?.id || null };
        } catch (_) { /* not ready yet */ }
        if (!this.media) await new Promise((r) => setTimeout(r, 500));
      }
      // it was already playing before Stremio said what it is
      if (this.media && this.video && !this.video.paused) this.onEvent({ type: "playing" });
    },

    onEvent: (e) => {
      const self = scrobble;
      const v = self.video;
      if (!v) return;
      if (v.duration > 0) self.progress = (v.currentTime / v.duration) * 100;
      if (e.type === "timeupdate" || !self.media) return;
      if (e.type === "playing" && !self.started) {
        self.started = true;
        self.emit("start", self.media, self.progress);
      } else if (e.type === "playing" && self.paused) {
        self.emit("start", self.media, self.progress);
      } else if (e.type === "pause" && self.started && !v.ended) {
        self.emit("pause", self.media, self.progress);
      } else if (e.type === "ended" && self.started) {
        self.started = false;
        self.emit("stop", self.media, 100);
      }
      self.paused = e.type === "pause";
    },
  };

  const stats = {
    data: null,
    video: null,
    last: 0,
    media: null,
    mediaHash: null,
    unsaved: 0,

    empty() {
      return { v: 1, since: Date.now(), days: {}, hours: {}, titles: {}, genres: {} };
    },

    load() {
      const saved = store.get(viewers.key("stats"), null);
      this.data = saved && saved.v === 1 ? saved : this.empty();
    },

    ensure() {
      if (!this.data) this.load();
      const video = settings.watchStats && currentRoute() === "player" ? document.querySelector('[class*="player-container"] video') : null;
      if (video !== this.video) {
        if (this.video) {
          for (const t of ["timeupdate", "pause", "seeking"]) this.video.removeEventListener(t, this.onEvent);
          this.flush();
        }
        this.video = video;
        this.last = 0;
        if (video) for (const t of ["timeupdate", "pause", "seeking"]) video.addEventListener(t, this.onEvent);
      }
      if (video && this.mediaHash !== location.hash) this.loadMedia();
    },

    async loadMedia() {
      const hash = (this.mediaHash = location.hash);
      this.media = null;
      const { getState } = core();
      for (let i = 0; i < 20 && getState && !this.media; i++) {
        try {
          const s = await getState("player");
          const sel = s && s.selected;
          const mp = sel && (sel.metaRequest || sel.streamRequest) && (sel.metaRequest || sel.streamRequest).path;
          const meta = s && s.metaItem && s.metaItem.type === "Ready" ? s.metaItem.content : null;
          if (mp && meta) {
            const links = Array.isArray(meta.links) ? meta.links : [];
            const genres = (meta.genres && meta.genres.length ? meta.genres : links.filter((l) => l && l.category === "Genres").map((l) => l.name)).slice(0, 3);
            this.media = { id: mp.id, type: mp.type, name: String(meta.name || "").slice(0, 80), poster: typeof meta.poster === "string" ? meta.poster.slice(0, 300) : "", genres };
          }
        } catch (_) { /* not ready yet */ }
        if (this.mediaHash !== hash) return;
        if (!this.media) await new Promise((r) => setTimeout(r, 500));
      }
    },

    onEvent: (e) => stats.tick(e.type),

    tick(type) {
      const v = this.video;
      const now = performance.now();
      if (type !== "timeupdate" || !v || v.paused || v.seeking) {
        this.last = 0;
        return;
      }
      // Count wall-clock time between updates while playing; gaps over 3s (stalls, sleep) don't count
      if (this.last && now - this.last < 3000 && v.readyState >= 3) this.add((now - this.last) / 1000);
      this.last = now;
    },

    add(sec) {
      const d = this.data;
      const date = new Date();
      const day = dayKey(date);
      d.days[day] = (d.days[day] || 0) + sec;
      const hour = deviceClock.wall(date).h;
      d.hours[hour] = (d.hours[hour] || 0) + sec;
      const m = this.media;
      if (m) {
        const year = String(date.getFullYear());
        const t = d.titles[m.id] || (d.titles[m.id] = { n: m.name, type: m.type, p: m.poster, s: 0, y: {} });
        t.n = m.name || t.n;
        t.p = m.poster || t.p;
        t.s += sec;
        t.y[year] = (t.y[year] || 0) + sec;
        t.last = Date.now();
        for (const g of m.genres) {
          const entry = d.genres[g] || (d.genres[g] = {});
          entry[year] = (entry[year] || 0) + sec;
        }
      }
      this.unsaved += sec;
      if (this.unsaved >= 30) this.flush();
    },

    flush() {
      if (!this.data || !this.unsaved) return;
      this.unsaved = 0;
      const d = this.data;
      // keep it compact: about two years of days, and the 400 most watched titles
      const days = Object.keys(d.days).sort();
      for (const k of days.slice(0, Math.max(0, days.length - 800))) delete d.days[k];
      const titles = Object.entries(d.titles);
      if (titles.length > 400) {
        titles.sort((a, b) => b[1].s - a[1].s);
        for (const [id] of titles.slice(400)) delete d.titles[id];
      }
      store.set(viewers.key("stats"), d);
    },

    sumDays(from, to) {
      let s = 0;
      for (const [k, v] of Object.entries(this.data.days)) if (k >= from && k <= to) s += v;
      return s;
    },

    // What Your stats shows (the panel here, and the phone app's own screen)
    summary() {
      if (!this.data) this.load();
      const d = this.data;
      const now = new Date();
      const year = String(now.getFullYear());
      const today = dayKey(now);
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
      const tiles = [
        [t("Today"), this.sumDays(today, today)],
        [t("This week"), this.sumDays(dayKey(weekStart), today)],
        [t("This month"), this.sumDays(`${year}-${String(now.getMonth() + 1).padStart(2, "0")}-01`, today)],
        [year, this.sumDays(`${year}-01-01`, today)],
      ];
      // last 30 days
      const bars = [];
      for (let i = 29; i >= 0; i--) {
        const day = new Date(now);
        day.setDate(now.getDate() - i);
        bars.push({ day, sec: d.days[dayKey(day)] || 0 });
      }
      const top = Object.entries(d.titles).map(([id, t]) => ({ id, ...t, ys: (t.y && t.y[year]) || 0 })).filter((t) => t.ys > 0).sort((a, b) => b.ys - a.ys).slice(0, 6);
      const genres = Object.entries(d.genres).map(([g, y]) => [g, y[year] || 0]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const hourPeak = Object.entries(d.hours).sort((a, b) => b[1] - a[1])[0];
      const weekday = {};
      for (const [k, v] of Object.entries(d.days)) {
        if (!k.startsWith(year)) continue;
        const wd = new Date(k + "T12:00:00").toLocaleDateString(undefined, { weekday: "long" });
        weekday[wd] = (weekday[wd] || 0) + v;
      }
      const dayPeak = Object.entries(weekday).sort((a, b) => b[1] - a[1])[0];
      const watched = stremioLibrary().filter((i) => i.state.lastWatched);
      return {
        year, tiles, streak: this.streaks(), bars, top, genres, hourPeak, dayPeak,
        movies: watched.filter((i) => i.type === "movie").length,
        series: watched.filter((i) => i.type === "series").length,
        total: Object.values(d.days).reduce((s, v) => s + v, 0),
      };
    },

    // Time watched in the app's own player (on a TV or phone the page's video isn't the one playing)
    played(sec) {
      if (!settings.watchStats || !(sec > 0)) return;
      if (!this.data) this.load();
      if (this.mediaHash !== location.hash) this.loadMedia();
      this.add(sec);
    },

    streaks() {
      const days = new Set(Object.keys(this.data.days).filter((k) => this.data.days[k] >= 60));
      let best = 0;
      let run = 0;
      let prev = null;
      for (const k of [...days].sort()) {
        const d = new Date(k + "T12:00:00");
        run = prev && (d - prev) / 86400000 < 1.5 ? run + 1 : 1;
        best = Math.max(best, run);
        prev = d;
      }
      let current = 0;
      const cursor = new Date();
      if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1); // today not watched yet still keeps yesterday's streak
      while (days.has(dayKey(cursor))) {
        current++;
        cursor.setDate(cursor.getDate() - 1);
      }
      return { current, best };
    },
  };

  // Stremio's own record of what you've watched (titles, not hours), for the "all time" part
  function stremioLibrary() {
    try {
      const raw = JSON.parse(localStorage.getItem("library_recent") || "null");
      const items = raw && raw.items ? Object.values(raw.items) : [];
      return items.filter((i) => i && i._id && i.state && viewerLibrary.mine(i._id));
    } catch (_) {
      return [];
    }
  }

