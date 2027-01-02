  // ---------------------------------------------------------------------------
  // Because you watched: popular titles sharing genres with the last thing this viewer watched.
  // Cinemeta needs no key, and works out which titles match from public lists, so nothing about
  // the viewer's library leaves the device beyond the id of that one title.
  // ---------------------------------------------------------------------------
  const forYou = {
    el: null,
    built: null,
    loading: null,
    MAX: 20,
    KEEP: 6 * 3600e3,
    BASE: "https://v3-cinemeta.strem.io",

    seed() {
      return stremioLibrary()
        .filter((i) => /^tt/.test(i._id) && (i.type === "movie" || i.type === "series") && i.state && i.state.lastWatched)
        .sort((a, b) => Date.parse(b.state.lastWatched) - Date.parse(a.state.lastWatched))[0] || null;
    },

    // Titles on both genre lists come first: they're the closest match
    pick(lists, skip) {
      const hits = new Map();
      for (const list of lists) for (const m of list) {
        if (!m || !m.id || skip.has(m.id)) continue;
        const hit = hits.get(m.id) || { m, n: 0 };
        hit.n += 1;
        hits.set(m.id, hit);
      }
      return [...hits.values()].sort((a, b) => b.n - a.n).slice(0, this.MAX).map((h) => h.m);
    },

    // With a TMDB key: TMDB's real "people who watched this also watched" list
    async recommended(seed) {
      const token = settings.tmdbKey.trim();
      if (!token) return null;
      const bearer = token.startsWith("eyJ");
      const get = (path) => fetch(`https://api.themoviedb.org/3${path}${bearer ? "" : `${path.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(token)}`}`, {
        headers: bearer ? { authorization: `Bearer ${token}` } : {},
        signal: AbortSignal.timeout(10000),
      }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const kind = seed.type === "movie" ? "movie" : "tv";
      const found = await get(`/find/${encodeURIComponent(seed._id)}?external_source=imdb_id`);
      const first = found && found[`${kind}_results`] && found[`${kind}_results`][0];
      if (!first) return null;
      const recs = await get(`/${kind}/${first.id}/recommendations`);
      const results = ((recs && recs.results) || []).slice(0, this.MAX + 10);
      if (!results.length) return null;
      const ids = await Promise.all(results.map((r) => get(`/${kind}/${r.id}/external_ids`)));
      return results.map((r, i) => ({ id: ids[i] && ids[i].imdb_id, name: r.title || r.name, poster: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : "" })).filter((m) => m.id);
    },

    // Titles like this one. [also]: ids to leave out as well
    async similar(seed, also = []) {
      const json = (path) => fetch(`${this.BASE}${path}`, { signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const real = await this.recommended(seed).catch(() => null);
      const meta = real && real.length ? null : await json(`/meta/${seed.type}/${encodeURIComponent(seed._id)}.json`);
      const genres = ((meta && meta.meta && (meta.meta.genres || meta.meta.genre)) || []).slice(0, 2);
      const lists = await Promise.all(genres.map((g) => json(`/catalog/${seed.type}/top/genre=${encodeURIComponent(g)}.json`)));
      const skip = new Set([seed._id, ...also, ...(store.get(viewers.key("hidden"), null) || []).map((x) => String(x.key).split(":").slice(1).join(":"))]);
      return this.pick(real && real.length ? [real] : lists.map((l) => (l && l.metas) || []), skip).map((m) => ({ _id: m.id, type: seed.type, name: m.name, poster: m.poster }));
    },

    async load(seed, sig) {
      const list = await this.similar(seed, stremioLibrary().map((i) => i._id));
      try { localStorage.setItem("dxbi.forYou", JSON.stringify({ sig, t: Date.now(), name: seed.name, list })); } catch (_) { /* full */ }
      this.built = null;
      this.loading = null;
      scheduleSync();
    },

    saved(sig) {
      try {
        const data = JSON.parse(localStorage.getItem("dxbi.forYou") || "null");
        return data && data.sig === sig && Date.now() - data.t < this.KEEP ? data : null;
      } catch (_) { return null; }
    },

    ensure() {
      const content = document.querySelector('[class*="board-content-"]:not([class*="board-content-container"])');
      const off = !settings.forYou || lite.on || viewers.current().kids;
      if (off) this.remove();
      if (off || !content || currentRoute() !== "board") return;
      const seed = this.seed();
      if (!seed) return this.remove();
      const sig = `${viewers.current().id}|${seed._id}`;
      const data = this.saved(sig);
      if (!data) {
        if (this.loading !== sig) {
          this.loading = sig;
          this.load(seed, sig).catch((err) => log("for you failed", err && err.message));
        }
        return;
      }
      if (!data.list.length) return this.remove();
      if (this.built !== sig || !this.el) {
        const looks = myList.looks();
        if (!looks) return;
        this.remove();
        this.el = myList.row([t("Because you watched {title}", { title: data.name }), data.list], looks);
        this.el.classList.add("dxe-foryou");
        this.el.querySelector('[class*="see-all-container"]')?.remove();
        this.built = sig;
      }
      const after = myList.els[myList.els.length - 1] || content.querySelector(':scope > [class*="continue-watching-row"]') || content.querySelector(":scope > .dxe-airing") || content.querySelector(":scope > .dx-hero");
      if (after ? after.nextElementSibling !== this.el : content.firstElementChild !== this.el) {
        if (after) after.after(this.el);
        else content.prepend(this.el);
      }
    },

    remove() {
      if (this.el) this.el.remove();
      this.el = null;
      this.built = null;
    },
  };

