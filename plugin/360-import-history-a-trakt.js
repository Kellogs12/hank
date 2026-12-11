  // ---------------------------------------------------------------------------
  // Import history: a Trakt or Simkl export, or a Letterboxd CSV, kept per viewer on this device.
  // Like Trakt and Simkl in tracking, it only adds: opening a title marks what was imported as watched.
  // ---------------------------------------------------------------------------

  // RFC 4180 rows: quoted fields may hold commas, quotes ("") and line breaks
  function csvRows(text) {
    const rows = [];
    let row = [], field = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); field = "";
        if (row.some((x) => x !== "")) rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field);
    if (row.some((x) => x !== "")) rows.push(row);
    return rows;
  }

  // What a file says was watched: { films: [imdb], shows: { imdb: ["season:episode"] }, lookup: [{ name, year }], skipped }
  function parseHistory(text, fileName = "") {
    const out = { films: [], shows: {}, lookup: [], skipped: 0 };
    const imdb = (ids) => (ids && /^tt\d+$/.test(ids.imdb || "") ? ids.imdb : "");
    const episode = (id, s, e) => {
      s = Number(s); e = Number(e);
      if (!id || !(s >= 0) || !(e > 0)) return false;
      (out.shows[id] = out.shows[id] || []).push(`${s}:${e}`);
      return true;
    };
    text = String(text).replace(/^﻿/, "").trim();
    if (/^[[{]/.test(text)) {
      const j = JSON.parse(text);
      // Trakt: watched-movies, watched-shows or watched-history (*.json in its export); Simkl: { movies, shows, anime }
      const list = Array.isArray(j) ? j : [...(j.movies || []), ...(j.shows || []), ...(j.anime || [])];
      for (const x of list) {
        if (!x || typeof x !== "object") { out.skipped++; continue; }
        // (a watchlist or ratings file has the same titles but none of these: nothing in it is marked)
        const watched = x.status ? x.status === "completed" || x.status === "watching" : !!(x.plays || x.watched_at || x.last_watched_at);
        if (x.episode && x.show) {
          if (!(x.watched_at && episode(imdb(x.show.ids), x.episode.season, x.episode.number))) out.skipped++;
        } else if (x.movie) {
          const id = imdb(x.movie.ids);
          if (id && watched && (!x.status || x.status === "completed")) out.films.push(id); else out.skipped++;
        } else if (x.show && Array.isArray(x.seasons)) {
          const id = imdb(x.show.ids);
          let n = 0;
          for (const s of x.seasons) for (const e of s.episodes || []) if (e.plays !== 0 && e.watched !== false && episode(id, s.number, e.number)) n++;
          if (!n) out.skipped++;
        } else out.skipped++;
      }
      return out;
    }
    const [head = [], ...rows] = csvRows(text);
    const col = (name) => head.findIndex((h) => h.trim().toLowerCase() === name);
    const [name, year, uri, id, type] = ["name", "year", "letterboxd uri", "imdb", "type"].map(col);
    if (id >= 0) {
      // Simkl's CSV (and any list with an IMDb column): films only, as it has no episodes
      for (const r of rows) {
        // (a short row, like a trailing one with a space, has no such column: skipped, not a failed import)
        const t = type >= 0 ? String(r[type] || "").toLowerCase() : "movie";
        const imdb = String(r[id] || "").trim();
        if (/^tt\d+$/.test(imdb) && /movie|film/.test(t)) out.films.push(imdb); else out.skipped++;
      }
    } else if (name >= 0 && year >= 0 && uri >= 0) {
      // Letterboxd: watched.csv, diary.csv, ratings.csv. watchlist.csv has the same columns, so its name says.
      if (/watchlist/i.test(fileName)) throw new Error(t("That's a watchlist, not what you've watched"));
      const seen = new Set();
      for (const r of rows) {
        const k = `${r[name]}|${r[year]}`;
        if (!r[name] || seen.has(k)) continue;
        seen.add(k);
        out.lookup.push({ name: r[name], year: parseInt(r[year], 10) || 0 });
      }
    } else throw new Error(t("Hank doesn't know this file. Pick a Trakt or Simkl export, or a Letterboxd CSV."));
    return out;
  }

  const importHistory = {
    busy: "",
    note: "",

    key: () => `dxbi.imported:${viewers.current().id}`,
    load(key = this.key()) {
      try { return JSON.parse(localStorage.getItem(key) || "null") || { films: [], shows: {} }; } catch (_) { return { films: [], shows: {} }; }
    },
    save(h, key = this.key()) {
      try { localStorage.setItem(key, JSON.stringify(h)); return true; } catch (_) { return false; }
    },

    // What was imported for this title, in the shape tracking.mark takes; null if nothing
    seen(id) {
      const h = this.load();
      const film = h.films.includes(id);
      const eps = h.shows[id];
      return film || eps ? { film, episodes: new Set(eps || []) } : null;
    },

    summary() {
      if (this.busy) return this.busy;
      const h = this.load();
      const eps = Object.values(h.shows).reduce((n, x) => n + x.length, 0);
      const has = h.films.length || eps;
      const films = h.films.length === 1 ? t("1 film") : t("{n} films", { n: h.films.length });
      const episodes = eps === 1 ? t("1 episode") : t("{n} episodes", { n: eps });
      return this.note || (has
        ? t("Imported: {films} and {episodes}. Each shows as watched when you open it.", { films, episodes })
        : t("From a Trakt or Simkl export, or Letterboxd's watched.csv or diary.csv"));
    },

    // Letterboxd has no IMDb ids: find each film on Cinemeta by its name and year
    async find(f) {
      const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");
      const r = await fetch(`https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(f.name)}.json`, { signal: AbortSignal.timeout(10000) });
      const metas = ((r.ok && await r.json()) || {}).metas || [];
      const named = metas.filter((m) => /^tt\d+$/.test(m.id || "") && norm(m.name) === norm(f.name));
      const year = (m) => parseInt(m.releaseInfo || m.year, 10) || 0;
      // (the two sometimes put a film a year apart)
      const hit = named.find((m) => year(m) === f.year) || (f.year ? named.find((m) => Math.abs(year(m) - f.year) === 1) : named[0]);
      return hit ? hit.id : "";
    },

    async files(list) {
      const key = this.key();
      const add = { films: [], shows: {}, skipped: 0, missed: 0 };
      try {
        for (const file of list) {
          if (file.size > 20 * 1024 * 1024) throw new Error(`${file.name} is too big to import`);
          let p;
          try { p = parseHistory(await file.text(), file.name); } catch (err) { throw new Error(err instanceof SyntaxError ? `${file.name} isn't a whole export` : err.message); }
          add.films.push(...p.films);
          for (const [id, eps] of Object.entries(p.shows)) (add.shows[id] = add.shows[id] || []).push(...eps);
          add.skipped += p.skipped;
          let done = 0;
          const queue = p.lookup.slice();
          const one = async () => {
            for (let f; (f = queue.shift());) {
              const id = await this.find(f).catch(() => "");
              if (id) add.films.push(id); else add.missed++;
              this.busy = t("Finding your Letterboxd films… {done} of {total}", { done: ++done, total: p.lookup.length });
              animeSync.render();
            }
          };
          await Promise.all([one(), one(), one(), one()]);
        }
        const h = this.load(key);
        const before = h.films.length + Object.values(h.shows).reduce((n, x) => n + x.length, 0);
        h.films = [...new Set([...h.films, ...add.films])];
        for (const [id, eps] of Object.entries(add.shows)) h.shows[id] = [...new Set([...(h.shows[id] || []), ...eps])];
        const after = h.films.length + Object.values(h.shows).reduce((n, x) => n + x.length, 0);
        if (!this.save(h, key)) throw new Error(t("There's no room left on this device to keep it."));
        tracking.pulled.clear(); // titles opened already look again
        const left = add.skipped + add.missed;
        const added = after - before;
        const parts = [added === 1 ? t("Added 1 new.") : t("Added {n} new.", { n: added })];
        if (left) parts.push(add.missed ? (left === 1 ? t("1 couldn't be matched on Cinemeta.") : t("{n} couldn't be matched on Cinemeta.", { n: left })) : (left === 1 ? t("1 couldn't be matched.") : t("{n} couldn't be matched.", { n: left })));
        parts.push(t("Each shows as watched when you open it."));
        this.note = parts.join(" ");
      } catch (err) {
        this.note = err.message || t("That file couldn't be read");
      }
      this.busy = "";
      animeSync.render();
    },

    clear() {
      try { localStorage.removeItem(this.key()); } catch (_) { /* nothing kept */ }
      this.note = "";
      animeSync.render();
    },
  };

