  // ---------------------------------------------------------------------------
  // Anime scores for kitsu:/mal: titles, which have no IMDb rating. Ids seen within a short window
  // are fetched together (one Kitsu or AniList request per batch) and cached like Cinemeta data.
  // ---------------------------------------------------------------------------

  const animeScore = {
    waiting: { kitsu: new Map(), mal: new Map() },
    timer: null,

    parse(id) {
      const m = /^(kitsu|mal):(\d+)$/.exec(id || "");
      return m ? { source: m[1], num: m[2] } : null;
    },

    get(id) {
      const p = this.parse(id);
      if (!p) return Promise.resolve(null);
      const key = `anime:${p.source}:${p.num}`;
      const cached = readCached(key);
      if (cached !== undefined) return Promise.resolve(cached);
      const bucket = this.waiting[p.source];
      if (!bucket.has(p.num)) {
        let resolve;
        const promise = new Promise((r) => { resolve = r; });
        bucket.set(p.num, { promise, resolve });
      }
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), 120);
      return bucket.get(p.num).promise;
    },

    flush() {
      for (const source of ["kitsu", "mal"]) {
        const bucket = this.waiting[source];
        while (bucket.size) {
          const batch = [...bucket.entries()].slice(0, 20);
          batch.forEach(([num]) => bucket.delete(num));
          this.fetchBatch(source, batch);
        }
      }
    },

    async fetchBatch(source, batch) {
      const scores = new Map();
      try {
        if (source === "kitsu") {
          const ids = batch.map(([num]) => num).join(",");
          const r = await fetch(`https://kitsu.app/api/edge/anime?filter[id]=${ids}&fields[anime]=averageRating&page[limit]=20`, { signal: AbortSignal.timeout(10000) });
          const j = r.ok ? await r.json() : null;
          for (const item of (j && j.data) || []) scores.set(String(item.id), parseFloat(item.attributes && item.attributes.averageRating) / 10);
        } else {
          const query = "{" + batch.map(([num]) => `m${num}:Media(idMal:${num},type:ANIME){averageScore}`).join(" ") + "}";
          const r = await fetch("https://graphql.anilist.co", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ query }),
            signal: AbortSignal.timeout(10000),
          });
          const j = r.ok || r.status === 404 ? await r.json() : null;
          for (const [alias, media] of Object.entries((j && j.data) || {})) {
            if (media && media.averageScore) scores.set(alias.slice(1), media.averageScore / 10);
          }
        }
      } catch (_) { /* offline or rate limited: try again next time */ }
      const label = source === "kitsu" ? "Kitsu" : "AniList";
      for (const [num, job] of batch) {
        const value = scores.get(num);
        const result = value ? { label, value } : null;
        if (scores.size || value) writeCached(`anime:${source}:${num}`, result);
        job.resolve(result);
      }
    },
  };

