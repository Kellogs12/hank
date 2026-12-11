  // ---------------------------------------------------------------------------
  // Reviews on the title page: critics' scores by the IMDb rating, and a Reviews button with
  // Wikipedia's summary of what critics said. Wikidata and Wikipedia need no key. With a free
  // key of your own, MDBList adds fresher scores (audience, Letterboxd, Trakt…) and TMDB adds
  // audience reviews. Keys only ever go to their own service.
  // ---------------------------------------------------------------------------

  const WIKIDATA = {
    rottenTomatoes: "Q105584",
    metacritic: "Q150248",
    tomatometer: "Q108403393",
    metascore: "Q106515043",
  };

  // MDBList's sources, in the order they're shown, and how each one writes its score
  const MDBLIST_SOURCES = [
    ["tomatoes", "Rotten Tomatoes", "Critics", (r) => pct(r.value ?? r.score)],
    ["popcorn", "Rotten Tomatoes", "Audience", (r) => pct(r.value ?? r.score)],
    ["metacritic", "Metacritic", "Critics", (r) => num(r.value ?? r.score, 0)],
    ["metacriticuser", "Metacritic", "Users", (r) => num(r.value, 1)],
    ["letterboxd", "Letterboxd", "Members", (r) => num(r.value, 1, "/5")],
    ["trakt", "Trakt", "Members", (r) => pct(r.score ?? r.value)],
    ["tmdb", "TMDB", "Members", (r) => pct(r.score ?? r.value)],
    ["rogerebert", "Roger Ebert", "Critic", (r) => num(r.value, 1, "/4")],
    ["myanimelist", "MyAnimeList", "Members", (r) => num(r.value, 2)],
  ];

  function pct(v) {
    const n = parseFloat(v);
    return Number.isFinite(n) && n > 0 ? `${Math.round(n)}%` : "";
  }

  function num(v, digits, suffix = "") {
    const n = parseFloat(v);
    return Number.isFinite(n) && n > 0 ? n.toFixed(digits).replace(/\.0+$/, "") + suffix : "";
  }

  const reviews = {
    pending: new Map(),
    data: new Map(),
    el: null,

    // The title the page shows: #/detail/<type>/<id>[/<video>]
    current() {
      const parts = (location.hash || "").replace(/^#\/?/, "").split("/");
      if (parts[0] !== "detail" || !parts[1] || !parts[2]) return null;
      const type = decodeURIComponent(parts[1]);
      const id = decodeURIComponent(parts[2]);
      return { type, id, key: `${type}:${id}` };
    },

    ensure() {
      const t = settings.reviews && currentRoute() === "detail" ? this.current() : null;
      const box = dpage.hero();
      if (!t || !box) {
        document.querySelectorAll(".dx-scores, .dx-reviews-btn").forEach((n) => n.remove());
        if (!t) this.close();
        return;
      }
      ensureExtrasStyle();
      this.ensureButton(box, t);
      const data = this.data.get(t.key);
      if (data) {
        this.paintScores(box, t, data);
        this.animeLinks(box, t, data);
      } else this.load(t).then(() => scheduleSync());
    },

    // Anime: "MyAnimeList" and "AniList" buttons that open the title there, to set its status,
    // episodes and score (Stremio doesn't tell those sites what you've watched). Not on a TV, which
    // has no browser to open them in.
    animeLinks(box, title, data) {
      const row = dpage.actions(box);
      if (!row) return;
      const ids = (data && data.ids) || {};
      const links = IN_TV ? [] : [
        ids.mal ? ["mal", "MyAnimeList", `https://myanimelist.net/anime/${encodeURIComponent(ids.mal)}`] : null,
        ids.anilist ? ["anilist", "AniList", `https://anilist.co/anime/${encodeURIComponent(ids.anilist)}`] : null,
      ].filter(Boolean);
      for (const old of row.querySelectorAll(":scope > .dx-anime-link")) {
        if (old.dataset.key !== title.key || !links.some((l) => old.href === l[2])) old.remove();
      }
      let after = row.querySelector(":scope > .dx-reviews-btn:not(.dx-anime-link)");
      for (const [site, name, href] of links) {
        let a = row.querySelector(`:scope > .dx-anime-link.is-${site}`);
        if (!a) {
          a = document.createElement("a");
          a.className = `dx-reviews-btn dx-anime-link is-${site}`;
          a.href = href;
          a.target = "_blank";
          a.rel = "noopener";
          a.title = t("Open on {name}: set its status, episodes and score", { name });
          a.dataset.key = title.key;
          a.innerHTML = `${ICONS.external}<span>${name}</span>`;
          a.addEventListener("click", (e) => e.stopPropagation());
          row.insertBefore(a, after ? after.nextSibling : row.firstChild);
        }
        dpage.native(a, row);
        after = a;
      }
    },

    ensureButton(box, title) {
      const row = dpage.actions(box);
      if (!row) return;
      let b = row.querySelector(":scope > .dx-reviews-btn:not(.dx-anime-link)");
      if (!b) {
        b = document.createElement("div");
        b.className = "dx-reviews-btn";
        b.setAttribute("role", "button");
        b.tabIndex = 0;
        b.innerHTML = `${ICONS.reviews}<span>${esc(t("Reviews"))}</span>`;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const now = this.current();
          if (now) this.open(now);
        });
        b.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            b.click();
          }
        });
        // right after Play / Trailer, the page's main buttons
        const first = row.querySelector(':scope > [class*="action-button-container"][class*="wide"]') || row.querySelector(':scope > a[class*="button-"]');
        row.insertBefore(b, first ? first.nextSibling : row.firstChild);
      }
      b.dataset.key = title.key;
      dpage.native(b, row);
    },

    // Critics' scores next to the IMDb rating
    paintScores(box, t, data) {
      const info = dpage.facts(box);
      if (!info) return;
      const chips = this.chips(data);
      let el = info.querySelector(":scope > .dx-scores");
      if (!chips.length) {
        if (el) el.remove();
        return;
      }
      if (el && el.dataset.key === t.key) return;
      if (!el) {
        el = document.createElement("span");
        el.className = "dx-scores";
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          const now = this.current();
          if (now) this.open(now);
        });
        info.append(el);
      }
      el.dataset.key = t.key;
      el.innerHTML = chips.map((c) => `<span class="dx-score is-${c.cls}" title="${esc(c.title)}"><b>${esc(c.value)}</b><i>${esc(c.tag)}</i></span>`).join("");
    },

    chips(data) {
      const out = [];
      const s = data.scores || [];
      const rt = s.find((x) => x.source === "tomatoes");
      const mc = s.find((x) => x.source === "metacritic");
      const lb = s.find((x) => x.source === "letterboxd");
      // coloured the way each site does: fresh / rotten, and Metacritic's green / yellow / red
      if (rt) out.push({ cls: parseFloat(rt.value) >= 60 ? "rt" : "rt is-low", value: rt.value, tag: "RT", title: t("Rotten Tomatoes: critics") });
      if (mc) {
        const n = parseFloat(mc.value);
        out.push({ cls: n >= 61 ? "mc" : n >= 40 ? "mc is-mixed" : "mc is-low", value: mc.value, tag: "Metacritic", title: t("Metacritic: critics") });
      }
      if (lb) out.push({ cls: "lb", value: lb.value.replace("/5", ""), tag: "Letterboxd", title: t("Letterboxd: members, out of 5") });
      return out;
    },

    load(t) {
      if (this.pending.has(t.key)) return this.pending.get(t.key);
      const promise = (async () => {
        const ids = await this.ids(t);
        const [wd, mdb] = await Promise.all([
          this.wikidata(ids).catch(() => null),
          settings.mdblistKey ? this.mdblist(ids).catch((err) => ({ error: err.message })) : null,
        ]);
        if (wd && wd.imdb && !ids.imdb) ids.imdb = wd.imdb;
        if (wd && wd.mal && !ids.mal) ids.mal = wd.mal;
        if (wd && wd.anilist && !ids.anilist) ids.anilist = wd.anilist;
        if (!ids.mal && !ids.anilist && !IN_TV) {
          const found = await this.anilistFind(t).catch(() => null);
          if (found) Object.assign(ids, found);
        }
        if (ids.mal && !ids.anilist && !IN_TV) {
          const anilist = await this.anilistByMal(ids.mal).catch(() => null);
          if (anilist) ids.anilist = anilist;
        }
        const scores = mdb && mdb.scores && mdb.scores.length ? mdb.scores : (wd && wd.scores) || [];
        const data = { ids, scores, fromMdblist: scores === (mdb && mdb.scores), article: wd && wd.article, mdbError: mdb && mdb.error };
        this.data.set(t.key, data);
        return data;
      })();
      this.pending.set(t.key, promise);
      promise.finally(() => this.pending.delete(t.key));
      return promise;
    },

    // Every id we can use for this title, from the one Stremio gave us
    async ids(t) {
      const series = t.type !== "movie";
      const ids = { type: series ? "series" : "movie" };
      const id = t.id.split(":");
      if (/^tt\d+$/.test(id[0])) ids.imdb = id[0];
      else if (id[0] === "tmdb" && /^\d+$/.test(id[1] || "")) ids.tmdb = id[1];
      else if (id[0] === "mal" && /^\d+$/.test(id[1] || "")) ids.mal = id[1];
      else if (id[0] === "kitsu" && /^\d+$/.test(id[1] || "")) {
        const mal = await skip.malId(id[1]).catch(() => null);
        if (mal) ids.mal = String(mal);
      }
      // anime addons often know the IMDb id too
      const known = coreMeta.get(t.type, t.id);
      if (!ids.imdb && known && isImdb(known.imdbId)) ids.imdb = known.imdbId;
      return ids;
    },

    // Anime Wikidata doesn't link: AniList's search, kept only when the title and the year match
    // (AniList also knows the MyAnimeList id). Only for animation, so a live-action namesake can't
    // get a link.
    async anilistFind(t) {
      const meta = await getInfo(t.type, t.id).catch(() => null);
      const genres = ((meta && meta.genres) || []).map((g) => String(g).toLowerCase());
      if (!meta || !meta.name || !(genres.includes("anime") || genres.includes("animation"))) return null;
      const year = parseInt(String(meta.releaseInfo || "").slice(0, 4), 10) || 0;
      const key = `anilist:find:${t.type}:${meta.name}:${year}`;
      const cached = readCached(key);
      if (cached !== undefined) return cached;
      const query = "query($s:String){Page(perPage:8){media(search:$s,type:ANIME){id idMal format startDate{year} title{romaji english native} synonyms}}}";
      const r = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables: { s: meta.name } }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) return null; // rate limited or down: not cached, try again next time
      const list = (((await r.json()).data || {}).Page || {}).media || [];
      const hit = anilistMatch(list, meta.name, year, t.type);
      const result = hit ? { anilist: String(hit.id), ...(hit.idMal ? { mal: String(hit.idMal) } : {}) } : null;
      writeCached(key, result);
      return result;
    },

    // AniList's own id for a MyAnimeList one
    async anilistByMal(mal) {
      const key = `anilist:mal:${mal}`;
      const cached = readCached(key);
      if (cached !== undefined) return cached;
      const r = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: "query($m:Int){Media(idMal:$m,type:ANIME){id}}", variables: { m: Number(mal) } }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok && r.status !== 404) return null; // rate limited: try again next time
      const media = (((await r.json()).data || {}).Media) || null;
      const id = media && media.id ? String(media.id) : null;
      writeCached(key, id);
      return id;
    },

    // Wikidata (CC0): the latest Rotten Tomatoes and Metacritic scores, the English Wikipedia
    // article, and the IMDb id for titles Stremio only knows by another id
    async wikidata(ids) {
      const key = `reviews:wd2:${ids.imdb || ids.tmdb || ids.mal}`;
      const cached = readCached(key);
      if (cached !== undefined) return cached;
      const match = ids.imdb ? `wdt:P345 "${ids.imdb}"`
        : ids.tmdb ? `wdt:${ids.type === "movie" ? "P4947" : "P4983"} "${ids.tmdb}"`
        : ids.mal ? `wdt:P4086 "${ids.mal}"` : null;
      if (!match) return null;
      const query = `SELECT ?score ?by ?method ?when ?article ?imdb ?mal ?anilist WHERE {
        ?f ${match}.
        OPTIONAL { ?f wdt:P345 ?imdb }
        OPTIONAL { ?f wdt:P4086 ?mal }
        OPTIONAL { ?f wdt:P8729 ?anilist }
        OPTIONAL { ?f p:P444 ?s. ?s ps:P444 ?score; pq:P447 ?by. VALUES ?by { wd:${WIKIDATA.rottenTomatoes} wd:${WIKIDATA.metacritic} }
          OPTIONAL { ?s pq:P459 ?method } OPTIONAL { ?s pq:P585 ?when } }
        OPTIONAL { ?article schema:about ?f; schema:isPartOf <https://en.wikipedia.org/> }
      } LIMIT 60`;
      const r = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, { headers: { Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`Wikidata ${r.status}`);
      const rows = ((await r.json()).results || {}).bindings || [];
      const v = (row, k) => (row[k] ? row[k].value.replace("http://www.wikidata.org/entity/", "") : "");
      const latest = (by, method, shape) => rows
        .filter((row) => v(row, "by") === by && (v(row, "method") === method || (!v(row, "method") && shape.test(v(row, "score")))))
        .sort((a, b) => v(b, "when").localeCompare(v(a, "when")))[0];
      const scores = [];
      const rt = latest(WIKIDATA.rottenTomatoes, WIKIDATA.tomatometer, /^\d+\s*%$/);
      if (rt && pct(v(rt, "score"))) scores.push({ source: "tomatoes", name: "Rotten Tomatoes", note: "Critics", value: pct(v(rt, "score")) });
      const mc = latest(WIKIDATA.metacritic, WIKIDATA.metascore, /^\d+\s*\/\s*100$/);
      if (mc && num(v(mc, "score"), 0)) scores.push({ source: "metacritic", name: "Metacritic", note: "Critics", value: num(v(mc, "score"), 0) });
      const first = rows[0] || {};
      // MyAnimeList and AniList ids, only ever set on anime (a long series can list one per season:
      // the lowest is the first season, where both sites start)
      const lowest = (k) => rows.map((row) => v(row, k)).filter((x) => /^\d+$/.test(x)).sort((a, b) => a - b)[0] || null;
      const result = { scores, article: v(first, "article") || null, imdb: v(first, "imdb") || null, mal: lowest("mal"), anilist: lowest("anilist") };
      writeCached(key, result);
      return result;
    },

    // MDBList (free key, 1,000 requests a day): scores from many sites in one request
    async mdblist(ids) {
      const by = ids.imdb ? ["imdb", ids.imdb] : ids.tmdb ? ["tmdb", ids.tmdb] : ids.mal ? ["mal", ids.mal] : null;
      if (!by) return null;
      const key = `reviews:mdb:${by.join(":")}`;
      const cached = readCached(key);
      if (cached !== undefined) return cached;
      const kind = by[0] === "mal" ? "any" : ids.type === "movie" ? "movie" : "show";
      const r = await fetch(`https://api.mdblist.com/${by[0]}/${kind}/${encodeURIComponent(by[1])}/?apikey=${encodeURIComponent(settings.mdblistKey)}`, { signal: AbortSignal.timeout(12000) });
      if (r.status === 401 || r.status === 403) throw new Error("MDBList didn't accept your key");
      if (r.status === 429) throw new Error("MDBList's daily limit is used up");
      if (r.status === 404) {
        writeCached(key, { scores: [] });
        return { scores: [] };
      }
      if (!r.ok) throw new Error(`MDBList ${r.status}`);
      const j = await r.json();
      const ratings = Array.isArray(j.ratings) ? j.ratings : [];
      const scores = [];
      for (const [source, name, note, format] of MDBLIST_SOURCES) {
        const rating = ratings.find((x) => x && (x.source === source || (source === "myanimelist" && x.source === "mal")));
        const value = rating ? format(rating) : "";
        if (value) scores.push({ source, name, note, value, votes: parseInt(rating.votes, 10) || 0, url: /^https:\/\//.test(rating.url || "") ? rating.url : "" });
      }
      const result = { scores, imdb: j.imdb_id || null };
      writeCached(key, result);
      return result;
    },

    // Wikipedia (CC BY-SA): the first paragraphs of the article's critics section
    async wikipedia(article) {
      const title = decodeURIComponent((article || "").split("/wiki/")[1] || "");
      if (!title) return null;
      const key = `reviews:wp:${title}`;
      const cached = readCached(key);
      if (cached !== undefined) return cached;
      const api = "https://en.wikipedia.org/w/api.php?format=json&formatversion=2&redirects=1&action=parse";
      const headers = { "Api-User-Agent": "Hank (https://github.com/Kellogs12/hank)" };
      const r = await fetch(`${api}&prop=sections&page=${encodeURIComponent(title)}`, { headers, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`Wikipedia ${r.status}`);
      const sections = (((await r.json()).parse || {}).sections) || [];
      const pick = sections.find((s) => /^critical (response|reception)$/i.test(s.line))
        || sections.find((s) => /^(critical|critics)/i.test(s.line))
        || sections.find((s) => /^reception/i.test(s.line));
      let result = { text: [], section: null, url: article };
      if (pick) {
        const r2 = await fetch(`${api}&prop=text&disableeditsection=1&disablelimitreport=1&page=${encodeURIComponent(title)}&section=${encodeURIComponent(pick.index)}`, { headers, signal: AbortSignal.timeout(12000) });
        if (!r2.ok) throw new Error(`Wikipedia ${r2.status}`);
        const html = (((await r2.json()).parse || {}).text) || "";
        const doc = new DOMParser().parseFromString(html, "text/html");
        doc.querySelectorAll("sup, style, .mw-ref, .noprint, .reference, table, figure, blockquote").forEach((n) => n.remove());
        const text = [];
        let length = 0;
        for (const p of doc.querySelectorAll("p")) {
          const line = p.textContent.replace(/\s+/g, " ").trim();
          if (line.length < 60) continue;
          text.push(line);
          length += line.length;
          if (text.length >= 3 || length > 900) break;
        }
        result = { text, section: pick.line, url: `${article}#${encodeURIComponent((pick.anchor || pick.line).replace(/ /g, "_"))}` };
      }
      writeCached(key, result);
      return result;
    },

    // TMDB (free key): audience reviews. Takes either the API key or the longer read access token.
    async tmdb(ids) {
      const token = settings.tmdbKey.trim();
      const auth = token.startsWith("eyJ") ? { headers: { Authorization: `Bearer ${token}` } } : { headers: {} };
      const withKey = (url) => (token.startsWith("eyJ") ? url : `${url}${url.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(token)}`);
      const kind = ids.type === "movie" ? "movie" : "tv";
      let tmdbId = ids.tmdb;
      const key = `reviews:tmdb:${kind}:${tmdbId || ids.imdb}`;
      const cached = readCached(key);
      if (cached !== undefined) return cached;
      const get = async (url) => {
        const r = await fetch(withKey(url), { ...auth, signal: AbortSignal.timeout(12000) });
        if (r.status === 401) throw new Error("TMDB didn't accept your key");
        if (!r.ok) throw new Error(`TMDB ${r.status}`);
        return r.json();
      };
      if (!tmdbId && ids.imdb) {
        const found = await get(`https://api.themoviedb.org/3/find/${encodeURIComponent(ids.imdb)}?external_source=imdb_id`);
        const hit = (kind === "movie" ? found.movie_results : found.tv_results) || [];
        tmdbId = hit[0] && hit[0].id;
      }
      if (!tmdbId) return { reviews: [] };
      const j = await get(`https://api.themoviedb.org/3/${kind}/${encodeURIComponent(tmdbId)}/reviews?language=en-US&page=1`);
      const list = (j.results || []).slice(0, 8).map((x) => ({
        author: (x.author_details && (x.author_details.name || x.author_details.username)) || x.author || "TMDB user",
        rating: x.author_details && Number.isFinite(x.author_details.rating) ? x.author_details.rating : null,
        when: x.created_at || "",
        text: String(x.content || "").replace(/\r/g, "").replace(/[*_]{1,2}([^*_\n]+)[*_]{1,2}/g, "$1").trim(),
        url: /^https:\/\//.test(x.url || "") ? x.url : "",
      })).filter((x) => x.text);
      const result = { reviews: list, total: j.total_results || list.length, url: `https://www.themoviedb.org/${kind}/${tmdbId}/reviews` };
      writeCached(key, result);
      return result;
    },

    async open(title) {
      this.close();
      ensureExtrasStyle();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      el.innerHTML = `<div class="dxe-sheet is-reviews" role="dialog" aria-label="${esc(t("Reviews"))}">
        <div class="dxe-head"><b>${esc(t("Reviews"))}<small>${esc(dpage.logoName())}</small></b><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button></div>
        <div class="dxr-body"><div class="dxr-loading">${esc(t("Gathering reviews…"))}</div></div>
      </div>`;
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => e.stopPropagation());
      el.addEventListener("click", (e) => {
        if (e.target === el || e.target.closest("[data-act=close]")) this.close();
        const more = e.target.closest("[data-act=more]");
        if (more) {
          more.closest(".dxr-review").classList.add("is-open");
          more.remove();
        }
      });
      // Escape closes the sheet, not the page underneath
      this._esc = (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close();
      };
      window.addEventListener("keydown", this._esc, true);
      document.body.append(el);
      this.el = el;
      sfx.play("menu");
      getInfo(title.type, title.id).then((meta) => {
        const small = el.querySelector(".dxe-head small");
        if (small && meta && meta.name) small.textContent = meta.name;
      }).catch(() => { /* no name: the sheet still works */ });

      const data = this.data.get(title.key) || (await this.load(title));
      if (this.el !== el) return;
      const [wiki, tmdb] = await Promise.all([
        data.article ? this.wikipedia(data.article).catch(() => null) : null,
        settings.tmdbKey.trim() && (data.ids.imdb || data.ids.tmdb) ? this.tmdb(data.ids).catch((err) => ({ error: err.message })) : null,
      ]);
      if (this.el !== el) return;
      el.querySelector(".dxr-body").innerHTML = this.html(data, wiki, tmdb);
    },

    html(data, wiki, tmdb) {
      const scores = data.scores || [];
      const parts = [];
      if (scores.length) {
        parts.push(`<div class="dxe-section"><div class="dxe-label">${esc(t("Scores"))}</div><div class="dxr-scores">${scores.map((s) => {
          // (the note is the English word from MDBList or Wikidata, "Critics", "Members"…: translated here, kept as data)
          const inner = `<b>${esc(s.value)}</b><span>${esc(s.name)}</span><small>${esc(t(s.note))}${s.votes ? esc(" · " + (s.votes === 1 ? t("1 rating") : t("{n} ratings", { n: s.votes.toLocaleString() }))) : ""}</small>`;
          return s.url ? `<a class="dxr-score" href="${esc(s.url)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="dxr-score">${inner}</div>`;
        }).join("")}</div></div>`);
      }
      if (wiki && wiki.text && wiki.text.length) {
        parts.push(`<div class="dxe-section"><div class="dxe-label">${esc(t("What critics said"))}</div>
          <div class="dxr-wiki">${wiki.text.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
          <a class="dxr-link" href="${esc(wiki.url)}" target="_blank" rel="noopener">${esc(t("Read more on Wikipedia"))}</a></div>`);
      }
      if (tmdb && tmdb.reviews && tmdb.reviews.length) {
        parts.push(`<div class="dxe-section"><div class="dxe-label">${esc(t("Audience reviews"))}</div>${tmdb.reviews.map((r) => `
          <div class="dxr-review${r.text.length > 420 ? " is-long" : ""}">
            <div class="dxr-who"><b>${esc(r.author)}</b>${r.rating != null ? `<span class="dxr-stars">${esc(num(r.rating, 1))}/10</span>` : ""}${r.when ? `<small>${esc(new Date(r.when).toLocaleDateString(undefined, { year: "numeric", month: "short" }))}</small>` : ""}</div>
            <div class="dxr-text">${r.text.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join("")}</div>
            ${r.text.length > 420 ? `<button class="dxr-more" data-act="more">${esc(t("Read more"))}</button>` : ""}
          </div>`).join("")}
          ${tmdb.total > tmdb.reviews.length ? `<a class="dxr-link" href="${esc(tmdb.url)}" target="_blank" rel="noopener">${esc(t("All {n} reviews on TMDB", { n: tmdb.total }))}</a>` : ""}</div>`);
      } else if (tmdb && tmdb.error) {
        // (the error is one of ours, "TMDB didn't accept your key", or a bare status: t() passes unknown text through)
        parts.push(`<div class="dxe-section"><div class="dxe-label">${esc(t("Audience reviews"))}</div><p class="dxr-note">${esc(t("{error}. Check the key in Settings → {section} → Plugins → Hank.", { error: t(tmdb.error), section: SETTINGS_SECTION }))}</p></div>`);
      } else if (tmdb) {
        parts.push(`<div class="dxe-section"><div class="dxe-label">${esc(t("Audience reviews"))}</div><p class="dxr-note">${esc(t("No one has reviewed this on TMDB yet."))}</p></div>`);
      }
      if (data.mdbError) parts.push(`<p class="dxr-note">${esc(t("{error}, so these scores come from Wikidata.", { error: t(data.mdbError) }))}</p>`);
      if (!parts.length) parts.push(`<p class="dxr-note">${esc(t("No reviews found for this title yet."))}</p>`);
      // one whole sentence for each mix of missing keys, so every language can order it its own way
      const noTmdb = !settings.tmdbKey.trim();
      const noMdb = !settings.mdblistKey.trim();
      const hint = noTmdb && noMdb ? t("Want more? Add a free TMDB key for audience reviews and a free MDBList key for audience and Letterboxd scores in Settings → {section} → Plugins → Hank.", { section: SETTINGS_SECTION })
        : noTmdb ? t("Want more? Add a free TMDB key for audience reviews in Settings → {section} → Plugins → Hank.", { section: SETTINGS_SECTION })
        : noMdb ? t("Want more? Add a free MDBList key for audience and Letterboxd scores in Settings → {section} → Plugins → Hank.", { section: SETTINGS_SECTION }) : "";
      if (hint) parts.push(`<p class="dxr-note">${esc(hint)}</p>`);
      const credits = [data.fromMdblist ? t("Scores from MDBList") : scores.length ? t("Scores from Wikidata") : "", wiki && wiki.text && wiki.text.length ? t("Summary from Wikipedia (CC BY-SA)") : "", tmdb && tmdb.reviews ? t("This product uses the TMDB API but is not endorsed or certified by TMDB") : ""].filter(Boolean);
      if (credits.length) parts.push(`<p class="dxr-credit">${credits.map(esc).join(" · ")}</p>`);
      return parts.join("");
    },

    close() {
      if (this._esc) window.removeEventListener("keydown", this._esc, true);
      this._esc = null;
      if (this.el) this.el.remove();
      this.el = null;
    },
  };

