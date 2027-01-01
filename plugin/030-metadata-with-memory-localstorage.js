  // ---------------------------------------------------------------------------
  // Metadata (Cinemeta) with memory + localStorage cache and a small fetch queue
  // ---------------------------------------------------------------------------

  const META_TTL = 3 * 24 * 60 * 60 * 1000;
  const META_PREFIX = "dxbi.meta.";
  const memory = new Map();
  const inflight = new Map();
  const queue = [];
  let active = 0;

  function readCached(key) {
    if (memory.has(key)) return memory.get(key);
    try {
      const raw = localStorage.getItem(META_PREFIX + key);
      if (!raw) return undefined;
      const entry = JSON.parse(raw);
      if (Date.now() - entry.t > META_TTL) return undefined;
      memory.set(key, entry.m);
      return entry.m;
    } catch (_) {
      return undefined;
    }
  }

  let writes = 0;
  function writeCached(key, meta) {
    memory.set(key, meta);
    if (memory.size > 1500) memory.delete(memory.keys().next().value);
    try {
      localStorage.setItem(META_PREFIX + key, JSON.stringify({ t: Date.now(), m: meta }));
      if (++writes % 50 === 0) pruneCache(900);
    } catch (_) {
      pruneCache(0);
    }
  }

  // The other caches kept per title (each entry has its time in `t`); they only ever grow otherwise
  const CACHE_PREFIXES = [META_PREFIX, "dxbi.age:", "dxbi.eps.", "dxbi.tmdb2imdb.", "dxbi.afl."];

  // Keep the caches bounded: drop expired metadata, then the oldest of each cache beyond `limit`
  function pruneCache(limit) {
    try {
      const byPrefix = new Map(CACHE_PREFIXES.map((p) => [p, []]));
      for (const k of Object.keys(localStorage)) {
        const prefix = CACHE_PREFIXES.find((p) => k.startsWith(p));
        if (!prefix) continue;
        let t = 0;
        try { t = JSON.parse(localStorage.getItem(k)).t || 0; } catch (_) { /* corrupt entry */ }
        if (prefix === META_PREFIX && Date.now() - t > META_TTL) localStorage.removeItem(k);
        else byPrefix.get(prefix).push([k, t]);
      }
      for (const entries of byPrefix.values()) {
        const keep = limit || Math.floor(entries.length / 2);
        entries.sort((a, b) => a[1] - b[1]);
        entries.slice(0, Math.max(0, entries.length - keep)).forEach(([k]) => localStorage.removeItem(k));
      }
    } catch (_) { /* ignore */ }
  }

  // The AniList entry that is this title: same name (ignoring case, punctuation and accents), a
  // film for a film and a series for a series, starting within a year of it. Null when unsure.
  function anilistMatch(list, name, year, type) {
    const norm = (x) => String(x || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const want = norm(name);
    if (!want) return null;
    const film = type === "movie";
    return (list || []).find((m) => {
      if (!m || !m.id) return false;
      if (film ? m.format !== "MOVIE" : !["TV", "TV_SHORT", "ONA"].includes(m.format)) return false;
      const y = m.startDate && m.startDate.year;
      if (year && y && Math.abs(y - year) > 1) return false;
      const names = [m.title && m.title.english, m.title && m.title.romaji, ...(m.synonyms || [])].map(norm);
      return names.includes(want);
    }) || null;
  }

  // IMDb's stand-in for a title nobody has described yet isn't a description
  function synopsis(meta) {
    const text = String(meta?.description || "").trim();
    return /^(plot unknown|add a plot)\W*$/i.test(text) ? "" : text;
  }

  function slimMeta(meta) {
    if (!meta) return null;
    return {
      name: meta.name,
      type: meta.type,
      imdbRating: meta.imdbRating,
      releaseInfo: meta.releaseInfo || meta.year,
      runtime: meta.runtime,
      genres: (meta.genres || meta.genre || []).slice(0, 4),
      seasons: Array.isArray(meta.videos) ? new Set(meta.videos.map((v) => v.season).filter((n) => n > 0)).size : 0,
      description: meta.description ? String(meta.description).slice(0, 420) : "",
      logo: meta.logo,
      background: meta.background,
      trailer: (meta.trailerStreams && meta.trailerStreams[0] && meta.trailerStreams[0].ytId) || (meta.trailers && meta.trailers[0] && meta.trailers[0].source) || null,
    };
  }

  function getMeta(type, id) {
    if (!isImdb(id) || (type !== "movie" && type !== "series")) return Promise.resolve(null);
    const key = `${type}:${id}`;
    const cached = readCached(key);
    if (cached !== undefined) return Promise.resolve(cached);
    if (inflight.has(key)) return inflight.get(key);
    const p = new Promise((resolve) => {
      queue.push({ type, id, key, resolve });
      pump();
    });
    inflight.set(key, p);
    return p;
  }

  function pump() {
    while (active < 4 && queue.length) {
      const job = queue.shift();
      active++;
      fetch(`https://v3-cinemeta.strem.io/meta/${job.type}/${job.id}.json`, { signal: AbortSignal.timeout(10000) })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          const meta = slimMeta(j && j.meta);
          if (meta) writeCached(job.key, meta);
          job.resolve(meta);
        })
        .catch(() => job.resolve(null))
        .finally(() => {
          active--;
          inflight.delete(job.key);
          pump();
        });
    }
  }

