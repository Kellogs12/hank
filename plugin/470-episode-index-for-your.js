  // ---------------------------------------------------------------------------
  // Episode index for your library's series: powers "New episode" badges and the airing row.
  // One metadata request per series, refreshed every 6 hours.
  // ---------------------------------------------------------------------------

  const EP_TTL = 6 * 60 * 60 * 1000;

  const episodes = {
    index: new Map(), // metaId → { latest, upcoming, background, logo, name }
    version: 0,
    loading: null,
    at: 0,

    bases: null,

    // Your own addons that provide series metadata (Cinemeta, TMDB, Kitsu…), like Stremio uses them
    async metaBases() {
      if (this.bases) return this.bases;
      const out = [];
      try {
        const ctx = await core().getState("ctx");
        for (const a of (ctx && ctx.profile && ctx.profile.addons) || []) {
          const m = a.manifest || {};
          const res = (m.resources || []).find((r) => r === "meta" || (r && r.name === "meta"));
          if (!res || typeof a.transportUrl !== "string") continue;
          const prefixes = (typeof res === "object" && res.idPrefixes) || m.idPrefixes || [];
          const types = (typeof res === "object" && res.types) || m.types || [];
          if (types.includes("series") && prefixes.length) out.push({ base: a.transportUrl.replace(/\/manifest\.json$/, ""), prefixes });
        }
      } catch (_) { /* fall back to the public addons below */ }
      return (this.bases = out);
    },

    metaUrl(id, bases) {
      const own = (bases || []).find((b) => b.prefixes.some((p) => id.startsWith(p)));
      if (own) return `${own.base}/meta/series/${encodeURIComponent(id)}.json`;
      if (/^tt\d+$/.test(id)) return `https://v3-cinemeta.strem.io/meta/series/${id}.json`;
      if (/^kitsu:\d+$/.test(id)) return `https://anime-kitsu.strem.fun/meta/series/${id}.json`;
      return null;
    },

    librarySeries(bases) {
      const on = reminders.load();
      return stremioLibrary()
        // (TMDB shows count even with no TMDB addon left: fetchMeta finds them on Cinemeta)
        .filter((i) => i.type === "series" && !i.removed && !i.temp && (this.metaUrl(i._id, bases) || /^tmdb:\d+$/.test(i._id)))
        // reminded shows first, so a reminder never falls off the end
        .sort((a, b) => (+!!on[b._id] - +!!on[a._id]) || Date.parse(b.state.lastWatched || 0) - Date.parse(a.state.lastWatched || 0))
        .slice(0, 80);
    },

    refresh(force) {
      if (!force && !(settings.newEpisodes || settings.airingRow)) return;
      if (this.loading || Date.now() - this.at < 10 * 60 * 1000) return;
      this.at = Date.now();
      this.loading = (async () => {
        const bases = await this.metaBases();
        const list = this.librarySeries(bases);
        let i = 0;
        const worker = async () => {
          while (i < list.length) {
            const item = list[i++];
            const entry = await this.get(item._id, bases).catch(() => null);
            if (entry) this.index.set(item._id, { ...entry, lastWatched: item.state.lastWatched, name: item.name, poster: item.poster });
          }
        };
        await Promise.all([worker(), worker(), worker()]);
        this.version++;
        this.loading = null;
        scheduleSync();
      })();
    },

    async get(id, bases) {
      try {
        const raw = JSON.parse(localStorage.getItem("dxbi.eps." + id) || "null");
        // (entries from before the calendar needed every episode are fetched again)
        if (raw && Date.now() - raw.t < EP_TTL && raw.e && raw.e.all) return raw.e;
      } catch (_) { /* refetch */ }
      const meta = await this.fetchMeta(id, bases);
      if (!meta) return null;
      const now = Date.now();
      const vids = (meta.videos || [])
        .filter((v) => v && v.released && (v.season || 0) > 0)
        .map((v) => ({ id: v.id, t: Date.parse(v.released), s: Number(v.season), e: Number(v.episode) || 0, n: String(v.name || v.title || "").slice(0, 80), th: typeof v.thumbnail === "string" ? v.thumbnail : "" }))
        .filter((v) => isFinite(v.t));
      const past = vids.filter((v) => v.t <= now).sort((a, b) => b.t - a.t);
      const entry = {
        latest: past[0] || null,
        upcoming: vids.filter((v) => v.t > now - 12 * 3600 * 1000 && v.t <= now + 8 * 86400 * 1000).sort((a, b) => a.t - b.t).slice(0, 3),
        background: meta.background || "",
        logo: meta.logo || "",
        // every dated episode, for the Calendar
        all: vids.map(({ id: vid, t, s: se, e: ep }) => ({ id: vid, t, s: se, e: ep })),
      };
      try { localStorage.setItem("dxbi.eps." + id, JSON.stringify({ t: now, e: entry })); } catch (_) { /* full: memory copy still works */ }
      return entry;
    },

    failures: new Map(), // id → why its episodes couldn't be fetched (for problem reports)

    // The show's details from the addon it came from; when that addon is down (the TMDB addon's
    // server failed for days), from Cinemeta instead, finding the show's IMDb id on Wikidata
    async fetchMeta(id, bases) {
      const tries = [];
      const own = this.metaUrl(id, bases);
      if (own) tries.push(own);
      const tmdb = /^tmdb:(\d+)$/.exec(id);
      const kitsu = /^kitsu:\d+$/.test(id);
      if (kitsu) tries.push(`https://anime-kitsu.strem.fun/meta/series/${id}.json`);
      let why = own ? "" : "no addon for this id";
      for (const url of [...new Set(tries)]) {
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
          if (!r.ok) { why = `${new URL(url).host} ${r.status}`; continue; }
          const meta = ((await r.json()) || {}).meta;
          if (meta && Array.isArray(meta.videos) && meta.videos.length) { this.failures.delete(id); return meta; }
          why = `${new URL(url).host} gave no episodes`;
        } catch (err) {
          why = `${new URL(url).host} ${err && err.name === "TimeoutError" ? "timed out" : "unreachable"}`;
        }
      }
      if (tmdb) {
        try {
          const tt = await this.imdbForTmdb(tmdb[1]);
          if (tt) {
            const r = await fetch(`https://v3-cinemeta.strem.io/meta/series/${tt}.json`, { signal: AbortSignal.timeout(10000) });
            const meta = r.ok ? ((await r.json()) || {}).meta : null;
            if (meta && Array.isArray(meta.videos)) { this.failures.delete(id); return { ...meta, id }; }
          } else why += "; no IMDb id on Wikidata";
        } catch (_) { why += "; Cinemeta fallback failed"; }
      }
      this.failures.set(id, why || "unknown");
      return null;
    },

    // TMDB series id → IMDb id (Wikidata, cached for a month)
    async imdbForTmdb(n) {
      const key = "dxbi.tmdb2imdb." + n;
      try {
        const saved = JSON.parse(localStorage.getItem(key) || "null");
        if (saved && Date.now() - saved.t < 30 * 86400000) return saved.tt;
      } catch (_) { /* ask again */ }
      const query = `SELECT ?imdb WHERE { ?item wdt:P4983 "${String(n).replace(/\D/g, "")}" ; wdt:P345 ?imdb . } LIMIT 1`;
      const r = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, { headers: { Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`Wikidata ${r.status}`);
      const tt = ((await r.json()).results.bindings[0] || {}).imdb?.value || null;
      try { localStorage.setItem(key, JSON.stringify({ tt, t: Date.now() })); } catch (_) { /* full */ }
      return tt;
    },

    // A new episode came out after you last watched the show (within the last month)
    isNew(id) {
      const e = this.index.get(id);
      if (!e || !e.latest || !e.lastWatched) return false;
      const watched = Date.parse(e.lastWatched);
      return e.latest.t > watched && Date.now() - e.latest.t < 30 * 86400 * 1000;
    },
  };

