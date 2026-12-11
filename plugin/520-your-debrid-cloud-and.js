  // ---------------------------------------------------------------------------
  // Your debrid cloud and From your Letterboxd: two more Home rows built like My List. The parts that
  // read the services' answers come first (tools/home-rows-test.mjs runs them on their own).
  // ---------------------------------------------------------------------------
  const VIDEO_FILE = /\.(mkv|mp4|m4v|avi|mov|webm|ts|m2ts|wmv|mpg|mpeg)$/i;
  const httpsOnly = (u) => (/^https:\/\/[^\s"'<>]+$/.test(String(u || "")) ? String(u) : "");

  // Each service's files, newest first, as [{ name, at, url? or torrent/file ids }], and how to get a
  // link to play one. Every call goes only to the service's own API with its own key (debridFetch).
  const DEBRID_CLOUD = {
    realdebrid: {
      urls: ["https://api.real-debrid.com/rest/1.0/downloads?limit=100", "https://api.real-debrid.com/rest/1.0/torrents?limit=100"],
      // (downloads already have a link to play; a finished torrent's is asked for when it's picked)
      read: ([downloads, torrents]) => [
        ...(Array.isArray(downloads) ? downloads : []).filter((d) => d && VIDEO_FILE.test(d.filename || "") && httpsOnly(d.download))
          .map((d) => ({ name: String(d.filename), at: Date.parse(d.generated) || 0, size: Number(d.filesize) || 0, url: d.download })),
        ...(Array.isArray(torrents) ? torrents : []).filter((t) => t && t.status === "downloaded" && t.id && Array.isArray(t.links) && t.links.length)
          .map((t) => ({ name: String(t.filename || "Torrent"), at: Date.parse(t.added) || 0, size: Number(t.bytes) || 0, torrent: String(t.id) })),
      ],
      // A torrent's links are its chosen files in order: the biggest video's is unlocked to play
      async link(x, key, send) {
        if (x.url) return x.url;
        const auth = { headers: { Authorization: `Bearer ${key}` } };
        const info = await send(`https://api.real-debrid.com/rest/1.0/torrents/info/${encodeURIComponent(x.torrent)}`, auth);
        const chosen = ((info && info.files) || []).filter((f) => f.selected === 1);
        const best = chosen.map((f, i) => ({ f, i })).filter(({ f }) => VIDEO_FILE.test(f.path || "")).sort((a, b) => b.f.bytes - a.f.bytes)[0];
        const link = info && Array.isArray(info.links) && info.links[best ? best.i : 0];
        if (!link) return "";
        const r = await send("https://api.real-debrid.com/rest/1.0/unrestrict/link", { method: "POST", ...auth, body: new URLSearchParams({ link }) });
        return r && r.download;
      },
    },
    torbox: {
      urls: ["https://api.torbox.app/v1/api/torrents/mylist?bypass_cache=true"],
      read: ([j]) => ((j && Array.isArray(j.data)) ? j.data : []).filter((t) => t && (t.download_finished || t.download_present)).flatMap((t) =>
        (Array.isArray(t.files) ? t.files : []).filter((f) => f && VIDEO_FILE.test(f.name || "")).map((f) => ({
          name: String(f.short_name || String(f.name).split("/").pop()), at: Date.parse(t.created_at) || 0, size: Number(f.size) || 0, torrent: String(t.id), file: String(f.id),
        }))),
      // (TorBox takes the key in the address here, and only here: it goes to TorBox alone and is never logged)
      async link(x, key, send) {
        const r = await send(`https://api.torbox.app/v1/api/torrents/requestdl?token=${encodeURIComponent(key)}&torrent_id=${encodeURIComponent(x.torrent)}&file_id=${encodeURIComponent(x.file)}`, { headers: { Authorization: `Bearer ${key}` } });
        return r && r.data;
      },
    },
  };

  // Letterboxd's RSS feed: one item per diary entry or review, with the film's TMDB id. Lists in the
  // feed have no film id and are skipped, and a film logged twice is shown once.
  const letterboxdFeed = {
    text: (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      // (one pass, so "&#38;amp;" is "&amp;" and not "&"; hex too, as some feeds write "&#xE9;")
      .replace(/&(?:#(\d+)|#x([0-9a-fA-F]+)|(quot|apos|lt|gt|amp));/g, (_, n, h, e) => (e
        ? { quot: '"', apos: "'", lt: "<", gt: ">", amp: "&" }[e]
        : String.fromCodePoint(Math.min(n ? Number(n) : parseInt(h, 16), 0x10ffff)))),
    parse(xml) {
      const out = new Map();
      for (const [, item] of String(xml || "").matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const tag = (name) => (new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(item) || [])[1];
        const tmdb = (/^\s*(\d{1,10})\s*$/.exec(tag("tmdb:movieId") || "") || [])[1];
        const name = this.text(tag("letterboxd:filmTitle")).trim();
        if (!tmdb || !name || out.has(tmdb)) continue;
        const poster = httpsOnly(this.text((/<img src="([^"]+)"/.exec(tag("description") || "") || [])[1]));
        out.set(tmdb, { tmdb, name: name.slice(0, 200), year: (/^\d{4}$/.exec(tag("letterboxd:filmYear") || "") || [])[0] || "", poster });
      }
      return [...out.values()];
    },
    // Wikidata's answer to "which IMDb id has each of these TMDB film ids": tmdb → tt
    ids(json) {
      const map = new Map();
      for (const b of (json && json.results && json.results.bindings) || []) {
        const tt = b && b.imdb && b.imdb.value;
        if (b.tmdb && /^tt\d+$/.test(tt || "") && !map.has(b.tmdb.value)) map.set(b.tmdb.value, tt);
      }
      return map;
    },
    // A Cinemeta search's best match: same name and year, else same year, else nothing
    pick(metas, name, year) {
      const list = (Array.isArray(metas) ? metas : []).filter((m) => m && /^tt\d+$/.test(m.id || "") && (!year || String(m.releaseInfo || "").startsWith(year)));
      const same = (m) => String(m.name || "").toLowerCase() === name.toLowerCase();
      return (list.find(same) || list[0] || {}).id || "";
    },
  };

  // The two rows as the phone apps draw them (api.phone.homeRows). A file is named by an id that says
  // nothing of its link, so the phone asks for one (debridCloudPlay) only when it's pressed
  const cloudId = (x) => [x.site, x.torrent || "", x.file || "", x.torrent ? "" : x.name].join(":");
  function phoneHomeRows(files, films) {
    // (each id once: the phones' rows are keyed by it, and the same file can be in the account twice)
    const once = (items) => [...new Map(items.map((x) => [x.id, x])).values()];
    const rows = [];
    if (files && files.length) rows.push({ name: "Your debrid cloud", kind: "debrid", items: once(files.map((x) => ({ id: cloudId(x), name: x.name, size: x.size || 0 }))) });
    if (films && films.length) {
      rows.push({ name: "From your Letterboxd", kind: "titles", items: once(films.map((i) => ({ id: i._id, type: i.type, name: i.name, poster: httpsOnly(i.poster) || `https://images.metahub.space/poster/small/${i._id}/img` }))) });
    }
    return rows;
  }

  // Home rows of ours go after the ones before them, in this order
  function placeRow(content, el, after) {
    if (after ? after.nextElementSibling !== el : content.firstElementChild !== el) {
      if (after) after.after(el);
      else content.prepend(el);
    }
  }
  const homeContent = () => document.querySelector('[class*="board-content-"]:not([class*="board-content-container"])');
  const lastHomeRowBefore = (content, mine) => [letterboxd.el, debridCloud.el, forYou.el, myList.els[myList.els.length - 1]].slice([letterboxd.el, debridCloud.el].indexOf(mine) + 1).find(Boolean)
    || content.querySelector(':scope > [class*="continue-watching-row"]') || content.querySelector(":scope > .dxe-airing") || content.querySelector(":scope > .dx-hero");

  const debridCloud = {
    el: null,
    built: null,
    loading: null,
    data: null, // { sig, t, list }: kept in memory only (file names say what's in the account)
    MAX: 30,
    KEEP: 10 * 60e3,

    // Real-Debrid and TorBox, when their key is here and this app can reach them (no key: nothing asked)
    sites() {
      const a = debridAccounts.all();
      return Object.keys(DEBRID_CLOUD).filter((id) => a[id] && a[id].key && !a[id].refused && debridAccounts.usable(id));
    },
    // The sites to show for this viewer (none for kids), and what the list fetched for them is kept under
    wanted() {
      const sites = settings.debridCloud && !viewers.current().kids ? this.sites() : [];
      return { sites, sig: `${viewers.current().id}|${sites.join(",")}` };
    },
    fresh(sig) {
      return this.data && this.data.sig === sig && Date.now() - this.data.t < this.KEEP ? this.data : null;
    },
    // Fetches the list once, however many ask while it's on its way
    need(sites, sig) {
      if (this.loading !== sig) {
        this.loading = sig;
        this.pending = this.load(sites, sig).catch((err) => { this.loading = null; log("debrid cloud failed", err && err.message); });
      }
      return this.pending;
    },

    async load(sites, sig) {
      const lists = await Promise.all(sites.map(async (site) => {
        const key = debridAccounts.key(site);
        const answers = await Promise.all(DEBRID_CLOUD[site].urls.map((url) => debridCache.send(url, { headers: { Authorization: `Bearer ${key}` } }).catch(() => null)));
        return DEBRID_CLOUD[site].read(answers).map((x) => ({ ...x, site }));
      }));
      const list = lists.flat().sort((a, b) => b.at - a.at).slice(0, this.MAX);
      this.data = { sig, t: Date.now(), list };
      this.built = null;
      this.loading = null;
      scheduleSync();
    },

    // { url, title } to play one file: an https link only
    async stream(x) {
      const url = httpsOnly(await DEBRID_CLOUD[x.site].link(x, debridAccounts.key(x.site), (u, i) => debridCache.send(u, i)));
      if (!url) throw new Error("no link");
      return { url, title: `${DEBRID_ACCOUNTS[x.site].name} · ${x.name}` };
    },

    async play(x) {
      const { url, title } = await this.stream(x);
      const stream = { url, name: "Hank", title, behaviorHints: { filename: x.name } };
      navigate(`#/player/${encodeURIComponent(await downloads.encode(stream))}`);
    },

    ensure() {
      const content = homeContent();
      const { sites, sig } = this.wanted();
      if (!sites.length) this.remove();
      if (!sites.length || !content || currentRoute() !== "board") return;
      const data = this.fresh(sig);
      if (!data) {
        this.need(sites, sig);
        if (!this.el) return;
      } else if (!data.list.length) return this.remove();
      if (data && (this.built !== sig || !this.el)) {
        const looks = myList.looks();
        if (!looks) return;
        this.remove();
        const list = data.list;
        this.el = myList.row([t("Your debrid cloud"), list.map((x, i) => ({ _id: String(i), type: "other", name: x.name, poster: "" }))], looks);
        this.el.classList.add("dxe-debrid-cloud");
        this.el.querySelector('[class*="see-all-container"]')?.remove();
        // (not a title page: pressing one asks the service for a link and plays it)
        this.el.querySelectorAll('[class*="meta-items-container"] a').forEach((a, i) => { a.setAttribute("href", "#/"); a.dataset.dxCloud = i; });
        this.el.addEventListener("click", (e) => {
          const a = e.target.closest("a[data-dx-cloud]");
          if (!a) return;
          e.preventDefault();
          e.stopPropagation();
          const x = list[Number(a.dataset.dxCloud)];
          if (x) this.play(x).catch((err) => { log("debrid cloud play failed", err && err.message); this.tell(t("{name} didn't give a link to play. Try again in a moment.", { name: DEBRID_ACCOUNTS[x.site].name })); });
        }, true);
        this.built = sig;
      }
      placeRow(content, this.el, lastHomeRowBefore(content, this));
    },

    tell(text) {
      ensureExtrasStyle();
      const el = Object.assign(document.createElement("div"), { className: "dxe-toast", textContent: text });
      el.setAttribute("role", "status");
      document.body.append(el);
      setTimeout(() => el.remove(), 6000);
    },

    remove() {
      if (this.el) this.el.remove();
      this.el = null;
      this.built = null;
    },
  };

  const letterboxd = {
    el: null,
    built: null,
    loading: null,
    MAX: 30,
    KEEP: 6 * 3600e3,

    // (Letterboxd usernames are letters, numbers and underscores)
    user: () => (/^[A-Za-z0-9_]{1,40}$/.test(settings.letterboxdUser.trim()) ? settings.letterboxdUser.trim().toLowerCase() : ""),
    // Its feed sends no CORS headers: the desktop apps' page skips that check, and the phone and TV apps
    // fetch it themselves (their debridFetch allows this one address shape, as it does the debrid APIs)
    bridge: () => (typeof window !== "undefined" && window.__dxbiTv && window.__dxbiTv.debridFetch) || null,
    reachable() { return !!API || IN_APP || !!this.bridge(); },

    async feed(user) {
      const url = `https://letterboxd.com/${user}/rss/`;
      const bridge = !API && !IN_APP && this.bridge();
      if (bridge) {
        const r = await window.__dxbiTv.debridFetch({ url, method: "GET", headers: {}, body: "" });
        if (!r || r.status !== 200) throw new Error(`Letterboxd ${(r && r.status) || "didn't answer"}`);
        return r.body;
      }
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`Letterboxd ${r.status}`);
      return r.text();
    },

    // Fetches the feed once per name (a failed one waits for the next launch, as it always has)
    need(user) {
      if (this.loading !== user) {
        this.loading = user;
        this.pending = this.load(user, user).catch((err) => log("letterboxd failed", err && err.message));
      }
      return this.pending;
    },

    async load(user, sig) {
      const films = letterboxdFeed.parse(await this.feed(user)).slice(0, this.MAX);
      // TMDB film id → IMDb id from Wikidata (P4947), all in one question, as Hank does for shows
      let ids = new Map();
      if (films.length) {
        const query = `SELECT ?tmdb ?imdb WHERE { VALUES ?tmdb { ${films.map((f) => `"${f.tmdb}"`).join(" ")} } ?item wdt:P4947 ?tmdb ; wdt:P345 ?imdb . }`;
        ids = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, { headers: { Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(12000) })
          .then((x) => (x.ok ? x.json() : null)).then((j) => letterboxdFeed.ids(j)).catch(() => new Map());
      }
      // the few Wikidata doesn't know: a Cinemeta search by name and year
      for (const f of films.filter((x) => !ids.has(x.tmdb)).slice(0, 10)) {
        const j = await fetch(`https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(f.name)}.json`, { signal: AbortSignal.timeout(10000) }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        const tt = letterboxdFeed.pick(j && j.metas, f.name, f.year);
        if (tt) ids.set(f.tmdb, tt);
      }
      const list = films.filter((f) => ids.has(f.tmdb)).map((f) => ({ _id: ids.get(f.tmdb), type: "movie", name: f.name, poster: f.poster }));
      try { localStorage.setItem("dxbi.letterboxd", JSON.stringify({ sig, t: Date.now(), list })); } catch (_) { /* full */ }
      this.built = null;
      this.loading = null;
      scheduleSync();
    },

    saved(sig) {
      try {
        const data = JSON.parse(localStorage.getItem("dxbi.letterboxd") || "null");
        return data && data.sig === sig && Date.now() - data.t < this.KEEP ? data : null;
      } catch (_) { return null; }
    },

    ensure() {
      const content = homeContent();
      const user = this.user();
      const off = !user || !this.reachable() || viewers.current().kids;
      if (off) this.remove();
      if (off || !content || currentRoute() !== "board") return;
      const data = this.saved(user);
      if (!data) {
        this.need(user);
        return;
      }
      if (!data.list.length) return this.remove();
      if (this.built !== user || !this.el) {
        const looks = myList.looks();
        if (!looks) return;
        this.remove();
        this.el = myList.row([t("From your Letterboxd"), data.list], looks);
        this.el.classList.add("dxe-letterboxd");
        this.el.querySelector('[class*="see-all-container"]')?.remove();
        this.built = user;
      }
      placeRow(content, this.el, lastHomeRowBefore(content, this));
    },

    remove() {
      if (this.el) this.el.remove();
      this.el = null;
      this.built = null;
    },
  };

