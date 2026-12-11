  // ---------------------------------------------------------------------------
  // Filler guide for long anime (community lists from animefillerlist.com)
  // ---------------------------------------------------------------------------

  const AFL = "https://www.animefillerlist.com";
  const FILLER_TTL = 7 * 86400 * 1000;

  function normTitle(s) {
    return String(s || "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\b(the|tv|season|series)\b/g, " ").replace(/\s+/g, " ").trim();
  }

  function similarity(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const grams = (s) => {
      const out = new Map();
      const t = s.replace(/ /g, "");
      for (let i = 0; i < t.length - 1; i++) {
        const g = t.slice(i, i + 2);
        out.set(g, (out.get(g) || 0) + 1);
      }
      return out;
    };
    const ga = grams(a);
    const gb = grams(b);
    let hit = 0;
    let total = 0;
    for (const [g, n] of ga) {
      hit += Math.min(n, gb.get(g) || 0);
      total += n;
    }
    for (const n of gb.values()) total += n;
    return total ? (2 * hit) / total : 0;
  }

  const filler = {
    shows: null,
    cache: new Map(),

    readLocal(key) {
      try {
        const raw = JSON.parse(localStorage.getItem(key) || "null");
        return raw && Date.now() - raw.t < FILLER_TTL ? raw.v : undefined;
      } catch (_) {
        return undefined;
      }
    },

    writeLocal(key, v) {
      try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch (_) { /* memory copy still works */ }
    },

    async showList() {
      if (this.shows) return this.shows;
      const cached = this.readLocal("dxbi.afl.shows");
      if (cached) return (this.shows = cached);
      const r = await fetch(`${AFL}/shows`, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) return [];
      const html = await r.text();
      const list = [];
      for (const m of html.matchAll(/href="\/shows\/([a-z0-9-]+)">([^<]+)</g)) {
        const raw = m[2].replace(/&amp;/g, "&").replace(/&#039;/g, "'").trim();
        const alt = /\(([^)]+)\)/.exec(raw);
        list.push([m[1], normTitle(raw), alt ? normTitle(alt[1]) : ""]);
      }
      this.writeLocal("dxbi.afl.shows", list);
      return (this.shows = list);
    },

    // Strict title match: a wrong show would mark the wrong episodes as filler
    async match(names) {
      const list = await this.showList();
      let best = null;
      for (const name of names) {
        const n = normTitle(name);
        if (!n) continue;
        for (const [slug, title, alt] of list) {
          const score = Math.max(similarity(n, title), similarity(n, alt), similarity(n, slug.replace(/-/g, " ")));
          if (!best || score > best.score) best = { slug, score };
        }
      }
      return best && best.score >= 0.88 ? best.slug : null;
    },

    async forShow(metaId, names) {
      if (this.cache.has(metaId)) return this.cache.get(metaId);
      const key = "dxbi.afl." + metaId;
      let data = this.readLocal(key);
      if (data === undefined) {
        data = null;
        const slug = await this.match(names).catch(() => null);
        if (slug) {
          const r = await fetch(`${AFL}/shows/${slug}`, { signal: AbortSignal.timeout(12000) }).catch(() => null);
          if (r && r.ok) {
            const html = await r.text();
            const kinds = {};
            for (const m of html.matchAll(/<tr class="([^"]*)"[^>]*>\s*<td class="Number">(\d+)<\/td>/g)) {
              const cls = m[1];
              kinds[m[2]] = /mixed/.test(cls) ? "m" : /filler/.test(cls) ? "f" : "c";
            }
            const fillerCount = Object.values(kinds).filter((k) => k === "f").length;
            if (Object.keys(kinds).length) data = { slug, kinds, filler: fillerCount };
          }
        }
        this.writeLocal(key, data);
      }
      this.cache.set(metaId, data);
      return data;
    },

    // Absolute episode number (1, 2, 3 … across seasons) for a video of a series
    absolute(videos, videoId) {
      const list = (videos || []).filter((v) => (v.season || 0) > 0).sort((a, b) => (a.season - b.season) || (a.episode - b.episode));
      const i = list.findIndex((v) => v.id === videoId);
      return i < 0 ? null : i + 1;
    },

    isAnime(metaId, meta) {
      if (/^(kitsu|mal|anilist|anidb):/.test(metaId)) return true;
      const genres = (meta && (meta.genres || [])).map((g) => String(g).toLowerCase());
      return genres.includes("anime") || (genres.includes("animation") && /japan/i.test(String((meta && meta.country) || "")));
    },

    kind(data, abs) {
      return data && abs ? data.kinds[String(abs)] || null : null;
    },

    // Episode list tags on the detail page
    tagged: null,

    async ensureDetail() {
      if (!settings.fillerGuide || currentRoute() !== "detail") return;
      const parts = (location.hash || "").split("/");
      const type = decodeURIComponent(parts[2] || "");
      const metaId = decodeURIComponent(parts[3] || "");
      if (type !== "series" || !metaId) return;
      // only when the episode list changed (sync runs on every page update)
      const rows = dpage.videoRows();
      const sig = `${location.hash}|${dpage.seasonText()}|${rows.length}|${rows[0] ? rows[0].textContent.slice(0, 40) : ""}`;
      if (sig === this.tagged || this.busy) return;
      this.busy = true;
      try {
        // remember the page only once we had a definite answer (data loaded, anime or not)
        if (await this.tagEpisodes(metaId)) this.tagged = sig;
      } finally {
        this.busy = false;
      }
    },

    async tagEpisodes(metaId) {
      const { getState } = core();
      if (!getState) return false;
      let s;
      try { s = await getState("meta_details"); } catch (_) { return false; }
      const meta = s && s.metaItem && s.metaItem.content && s.metaItem.content.type === "Ready" ? s.metaItem.content.content : null;
      if (!meta || meta.id !== metaId) return false;
      if (!this.isAnime(metaId, meta)) return true;
      const data = await this.forShow(metaId, [meta.name].concat(meta.aliases || []));
      if (!data) return true;
      // Episode rows only show "N. Title", so match them to Stremio's episode data by number and
      // title, using the selected season to tell apart episodes with the same number
      const seasonMatch = /(\d+)/.exec(dpage.seasonText());
      const season = seasonMatch ? parseInt(seasonMatch[1], 10) : null;
      const videos = (meta.videos || []).filter((v) => (v.season || 0) > 0);
      dpage.videoRows().forEach((a) => {
        const titleEl = dpage.videoTitle(a);
        const num = /^\s*(\d+)\./.exec((titleEl && titleEl.textContent) || "");
        if (!num) return;
        const episode = parseInt(num[1], 10);
        const title = a.getAttribute("title") || "";
        const same = videos.filter((v) => v.episode === episode);
        const video = same.find((v) => (v.title || v.name) === title && (season === null || v.season === season)) ||
          same.find((v) => season !== null && v.season === season) ||
          (same.length === 1 ? same[0] : null);
        if (!video) return;
        const kind = this.kind(data, this.absolute(meta.videos, video.id));
        const holder = titleEl || a;
        const tag = holder.querySelector(":scope > .dxe-filler");
        a.classList.toggle("dxe-is-filler", kind === "f");
        if (kind === "f" || kind === "m") {
          if (!tag) {
            const chip = document.createElement("span");
            chip.className = "dxe-filler" + (kind === "m" ? " is-mixed" : "");
            chip.textContent = t(kind === "m" ? "Mixed" : "Filler");
            chip.title = t("From animefillerlist.com");
            holder.append(chip);
          }
        } else if (tag) {
          tag.remove();
        }
      });
      return true;
    },
  };

