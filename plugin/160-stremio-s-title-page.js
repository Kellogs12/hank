  // ---------------------------------------------------------------------------
  // Stremio's title page, in either version: the older one (metadetails-…, meta-preview-…,
  // streams-list-…, videos-list-…) or the redesign from November 2026 (details-… > content-… >
  // hero-… with facts-/actions-, a streams panel of addon groups, a videos panel of rows). Every
  // part of dx.bi that adds to a title's page finds Stremio's pieces through here.
  // ---------------------------------------------------------------------------
  const dpage = {
    NAME: '[class*="addon-name"], [class*="heading-"] > [class*="name-"]',
    DESC: '[class*="description-container"], [class*="info-"] > [class*="description-"]',
    ITEM: '[class*="stream-container"], section[class*="streams-"] a[class*="stream-"]',
    VIDEO: '[class*="video-container"], section[class*="panel-"]:not([class*="streams-"]) [class*="video-"][class*="button-container"]',
    old: () => document.querySelector('[class*="metadetails-container"]'),
    root() {
      const old = this.old();
      if (old) return old;
      const panel = document.querySelector('[class*="details-"] > [class*="content-"] > section[class*="panel-"]');
      return panel ? panel.parentElement.parentElement : null;
    },
    // the title's info: logo, facts, description and its buttons
    hero() {
      const old = document.querySelector('[class*="metadetails-container"] [class*="meta-preview-container"]');
      if (old) return old;
      const r = this.root();
      return r && r.querySelector(':scope > [class*="content-"] > [class*="hero-"] > [class*="hero-"]');
    },
    actions(hero = this.hero()) {
      return hero && (hero.querySelector('[class*="action-buttons-container"]') || hero.querySelector('[class*="actions-"] > [class*="secondary-"]'));
    },
    facts(hero = this.hero()) {
      return hero && (hero.querySelector('[class*="runtime-release-info-container"]') || hero.querySelector(':scope > [class*="facts-"]'));
    },
    logoName(hero = this.hero()) {
      const el = hero && (hero.querySelector('img[class*="logo"]') || hero.querySelector('[class*="logo-"][title]') || hero.querySelector('[class*="logo"]'));
      return (el && (el.getAttribute("title") || el.getAttribute("alt"))) || "";
    },
    // where the streams are listed: the old list's box, or the new panel's body
    streamPanel() {
      return document.querySelector('[class*="metadetails-content"] [class*="streams-list-container"]')
        || document.querySelector('section[class*="streams-"][class*="panel-"] > [class*="body-"]');
    },
    // the element that holds every stream row (old) or every addon group (new)
    streamList(panel = this.streamPanel()) {
      return panel && (panel.querySelector(':scope > [class*="streams-container"]') || panel.querySelector(':scope > [class*="groups-"]'));
    },
    streamItems(list = this.streamList()) {
      return list ? [...list.querySelectorAll(':scope > [class*="stream-container"], :scope > [class*="group-"] > a[class*="stream-"]')] : [];
    },
    videosPanel() {
      return document.querySelector('[class*="metadetails-content"] [class*="videos-list"]')
        || document.querySelector('[class*="details-"] > [class*="content-"] > section[class*="panel-"]:not([class*="streams-"])');
    },
    videoRows() {
      const old = document.querySelectorAll('[class*="videos-list"] [class*="video-container"]');
      if (old.length) return [...old];
      const panel = this.videosPanel();
      return panel ? [...panel.querySelectorAll('[class*="list-"] [class*="video-"][class*="button-container"]')] : [];
    },
    videoTitle: (row) => row.querySelector('[class*="title-container"]') || row.querySelector('[class*="info-"] > [class*="title-"]'),
    // the season picker (the old bar, or the new panel's season tabs) and the season it shows
    seasonBar() {
      const old = document.querySelector('[class*="metadetails-content"] [class*="seasons-bar"]') || document.querySelector('[class*="seasons-bar"]');
      if (old) return old;
      const panel = this.videosPanel();
      return panel && panel.querySelector('[class*="header-"] > [class*="segmented-control"]');
    },
    // In the newer page, dx.bi's buttons wear the classes of Stremio's own (its Trailer button),
    // so they're the same size, shape and colour and sit on the same line. Remembered once seen,
    // for titles without a trailer.
    tpl: null,
    native(btn, row) {
      if (!btn || this.old()) return;
      const src = row && row.querySelector(':scope > a[class*="button-"]:not([data-dx-native])');
      if (src) {
        const label = src.querySelector('[class*="label-"]');
        const svg = src.querySelector("svg");
        this.tpl = { btn: src.className, label: label ? label.className : "", svg: svg ? svg.getAttribute("class") || "" : "" };
      }
      const t = this.tpl;
      if (!t) return;
      const own = [...btn.classList].filter((c) => /^(dx|is-)/.test(c));
      const want = `${t.btn} ${own.join(" ")}`.trim();
      if (btn.className !== want) btn.className = want;
      if (!btn.hasAttribute("data-dx-native")) btn.setAttribute("data-dx-native", "");
      const svg = btn.querySelector(":scope > svg");
      if (svg && t.svg && svg.getAttribute("class") !== t.svg) svg.setAttribute("class", t.svg);
      const label = btn.querySelector(":scope > span:last-child");
      if (label && t.label && label.className !== t.label) label.className = t.label;
    },
    seasonText() {
      const old = document.querySelector('[class*="seasons-bar"]');
      if (old) return old.textContent || "";
      const bar = this.seasonBar();
      const on = bar && bar.querySelector('[role="tab"][class*="selected-"]');
      return (on && on.textContent) || "";
    },
  };

  function parseStream(el) {
    const text = (sel) => [...el.querySelectorAll(sel)].filter((n) => !n.closest(".dxv-row")).map((n) => n.textContent).join("\n");
    const name = text(dpage.NAME).trim();
    return describeStream(name, `${name}\n${text(dpage.DESC)}`);
  }

  // Picks a stream without asking. Pure, so tools/quick-play-test.mjs can check every rule.
  const NOT_LISTED = "Not listed (usually English)";
  const streamChoice = {
    SOURCE: { BluRay: 3, WEB: 3, Remux: 2, HDTV: 1, Other: 0 },
    limit: (value) => (Number(value) > 0 ? Number(value) : Infinity),

    // Ready-to-play first. HDR beats Dolby Vision, which stalls on some decoders, and an encode
    // beats a huge remux: the pick has to start and keep playing.
    rank(d) {
      return (d.instant ? 1e5 : 0) + d.res * 10 + (d.dv ? 1 : d.hdr ? 2 : 0) + (this.SOURCE[d.source] || 0) - (d.lesser ? 15000 : 0);
    },

    best(list) {
      return [...list].sort((a, b) => this.rank(b.d) - this.rank(a.d) || b.d.seeds - a.d.seeds)[0];
    },

    // items: [{ hint, d, torrent }]. memory: what this viewer chose last. Returns { item, how } or null.
    choose(items, memory, { limit = Infinity, fallback = "best", torrents = true, hard = Infinity, slow = Infinity } = {}) {
      // (hard: the limit on mobile data, which nothing goes over by itself, last time's choice included)
      let usable = items.filter((x) => x.d.source !== "CAM" && !x.d.pending && (torrents || !x.torrent) && x.d.res <= hard);
      if (!usable.length) return null;
      const working = usable.filter((x) => !streamHealth.failedItem(x));
      if (working.length) usable = working; // (all failed here before: one may play this time)
      usable = this.light(usable, slow);
      const m = memory || null;
      if (m) {
        const same = usable.find((x) => m.infoHash && x.hint.infoHash === m.infoHash) ||
          usable.find((x) => m.filename && x.hint.filename === m.filename) ||
          usable.find((x) => m.bingeGroup && x.hint.bingeGroup === m.bingeGroup);
        if (same) return { item: same, how: "same" };
      }
      const allowed = usable.filter((x) => x.d.res <= limit);
      const lowest = Math.min(...usable.map((x) => x.d.res));
      let pool = allowed.length ? allowed : usable.filter((x) => x.d.res === lowest);
      if (m) {
        const spoken = (m.langs || []).filter((l) => l !== NOT_LISTED);
        const heard = pool.filter((x) => x.d.langs.some((l) => spoken.includes(l)));
        if (heard.length) pool = heard;
        const quality = pool.filter((x) => x.d.res === m.res);
        const provider = quality.filter((x) => x.d.provider === m.provider);
        if (provider.length) return { item: this.best(provider), how: "similar" };
        if (quality.length) return { item: this.best(quality), how: "similar" };
        if (fallback === "ask") return null;
      }
      return { item: this.best(pool), how: "best" };
    },

    // Fast start: this connection was too slow lately, so what's ready to play up to [slow] comes first
    light(list, slow) {
      const small = list.filter((x) => x.d.res && x.d.res <= slow && !x.torrent);
      return slow < Infinity && small.length ? small : list;
    },

    // What to try if the pick won't play: at most two, each a different release
    spares(items, picked, { limit = Infinity, torrents = true, hard = Infinity, slow = Infinity } = {}) {
      let rest = items.filter((x) => x !== picked && x.d.source !== "CAM" && !x.d.pending && (torrents || !x.torrent) && x.d.res <= Math.min(limit, hard));
      const working = rest.filter((x) => !streamHealth.failedItem(x));
      if (working.length) rest = working;
      rest = this.light(rest, slow);
      const out = [];
      while (rest.length && out.length < 2) {
        // A stream that wouldn't play is often one this device can't decode: Dolby Vision (the hardest
        // to decode, and only a few phones and TVs can) waits until nothing else is left
        const plain = rest.filter((x) => !x.d.dv);
        // The second try a step down: a dead link fails at any quality, but a phone or TV that
        // can't decode 4K fails on every 4K release (#115)
        const smaller = out.length ? plain.filter((x) => x.d.res < picked.d.res) : [];
        const next = this.best(smaller.length ? smaller : plain.length ? plain : rest);
        rest.splice(rest.indexOf(next), 1);
        if (!next.hint.infoHash || next.hint.infoHash !== picked.hint.infoHash) out.push(next);
      }
      return out;
    },
  };

  // Streams that work (#113, #122): on this device, which releases played and which didn't. The list
  // shows ✓ or ✗ on them, failed ones go last, and Just press Play and its spares skip them while
  // something else is left. Per device, not per viewer: what fails is mostly what this one can't play.
  const streamHealth = {
    KEY: "dxbi.streamHealth",
    MAX: 1000,
    hrefs: new Map(), // the stream list on screen: player address → release
    version: 0,
    current: null, // { hash, key }: the release in the player
    timer: null,
    busy: false,
    data: null,
    off: null,

    // A release: its torrent and, for a season pack, which file in it (debrid links carry the torrent
    // too), else its file name
    keyOf(hint) {
      if (!hint) return "";
      if (hint.infoHash) return Number.isInteger(hint.fileIdx) ? `${hint.infoHash}:${hint.fileIdx}` : hint.infoHash;
      return hint.filename || "";
    },
    load() {
      if (!this.data) try { this.data = JSON.parse(localStorage.getItem(this.KEY) || "{}") || {}; } catch (_) { this.data = {}; }
      return this.data;
    },
    // "ok", "fail" or "" (not tried here)
    get(key) {
      const x = key && this.load()[key];
      return x ? (x[0] ? "ok" : "fail") : "";
    },
    set(key, ok) {
      if (!key) return;
      const all = this.load();
      if (all[key] && all[key][0] === (ok ? 1 : 0)) return;
      all[key] = [ok ? 1 : 0, Date.now()];
      const keys = Object.keys(all);
      if (keys.length > this.MAX) keys.sort((a, b) => all[a][1] - all[b][1]).slice(0, keys.length - this.MAX).forEach((k) => delete all[k]);
      try { localStorage.setItem(this.KEY, JSON.stringify(all)); } catch (_) { /* full: not kept */ }
      this.version++;
    },
    failedItem(x) {
      return this.get(this.keyOf(x && x.hint)) === "fail";
    },
    // A row of Stremio's stream list
    of(el) {
      return this.get(this.hrefs.get(webTorrents.norm(el.getAttribute("href"))));
    },

    // ✓ or ✗ on the rows of the list on screen
    mark() {
      const list = dpage.streamList(dpage.streamPanel());
      if (!list) return;
      for (const el of dpage.streamItems(list)) {
        const h = this.of(el);
        if ((el.getAttribute("data-dx-health") || "") === h) continue;
        if (h) {
          el.setAttribute("data-dx-health", h);
          el.setAttribute("title", t(h === "ok" ? "Played on this device before" : "Didn't play on this device before"));
        } else {
          el.removeAttribute("data-dx-health");
          el.removeAttribute("title");
        }
      }
    },

    // Detail page: which row is which release (rows only carry their player address)
    async refresh() {
      if (this.busy) return;
      this.busy = true;
      try {
        const md = await core().getState("meta_details").catch(() => null);
        const map = new Map();
        for (const g of (md && Array.isArray(md.streams) ? md.streams : [])) {
          const list = g && g.content && g.content.type === "Ready" && Array.isArray(g.content.content) ? g.content.content : [];
          for (const st of list) {
            const key = st && st.deepLinks && st.deepLinks.player && this.keyOf(watchParty.streamHints(st));
            if (key) map.set(webTorrents.norm(st.deepLinks.player), key);
          }
        }
        if (map.size !== this.hrefs.size || [...map].some(([h, k]) => this.hrefs.get(h) !== k)) {
          this.hrefs = map;
          this.version++;
        }
      } finally {
        this.busy = false;
      }
    },

    // Player: note the release, and watch the first two minutes for it playing or failing
    async ensure() {
      if (!this.off && IN_TV) this.off = scrobble.on((e) => { if (e.action === "start") this.played(); });
      if (currentRoute() !== "player") {
        clearInterval(this.timer);
        this.timer = null;
        this.current = null;
        return;
      }
      const hash = location.hash;
      if (this.current && this.current.hash === hash) return;
      this.current = { hash, key: "" };
      const state = await core().getState("player").catch(() => null);
      const stream = state && state.selected && state.selected.stream;
      if (location.hash !== hash || !this.current || this.current.hash !== hash) return;
      this.current.key = stream && !stream.ytId ? this.keyOf(watchParty.streamHints(stream)) : "";
      clearInterval(this.timer);
      if (!this.current.key || IN_TV) return; // the TV's player says: see played() and failed()
      const cur = this.current;
      const started = Date.now();
      let failedAt = 0;
      this.timer = setInterval(() => {
        const video = document.querySelector('[class*="player-container"] video');
        if (this.current !== cur || Date.now() - started > 120000) { clearInterval(this.timer); return; }
        if (video && video.currentTime >= 2) { clearInterval(this.timer); this.set(cur.key, true); return; }
        // as in quickPlay.watch: Hank's own conversion gets its turn first
        const error = document.querySelector('[class*="player-container"] [class*="error-layer"]');
        const converting = [...document.querySelectorAll(".dxe-playhelp")].some((n) => /^Converting it/.test(n.textContent.trim()));
        if (!error || converting) { failedAt = 0; return; }
        failedAt = failedAt || Date.now();
        if (Date.now() - failedAt > 5000) { clearInterval(this.timer); this.set(cur.key, false); }
      }, 1000);
    },

    // From the TV's own player (dxbi-tv.js), which plays the release the page is on
    played() {
      if (this.current && this.current.hash === location.hash) this.set(this.current.key, true);
    },
    failed() {
      if (this.current && this.current.hash === location.hash) this.set(this.current.key, false);
    },
  };

  const streamTools = {
    cache: new WeakMap(),
    state: (() => {
      const base = { sort: "default", quality: [], lang: [], source: [], provider: [], instant: false, hdr: false };
      try { return { ...base, ...JSON.parse(localStorage.getItem("dxbi.streams") || "{}") }; } catch (_) { return base; }
    })(),
    open: null,
    sig: "",

    save() {
      try { localStorage.setItem("dxbi.streams", JSON.stringify(this.state)); } catch (_) { /* ignore */ }
    },

    data(el) {
      // (cheap: a 500-stream list is re-checked as Stremio adds each batch. dx.bi's own row text,
      // appended last, is left out so it doesn't count as a change)
      const all = el.textContent;
      const own = el.lastElementChild && el.lastElementChild.classList.contains("dxv-row") ? el.lastElementChild.textContent.length : 0;
      const sig = own ? all.slice(0, all.length - own) : all;
      const hit = this.cache.get(el);
      if (hit && hit.sig === sig) return hit.data;
      const data = parseStream(el);
      this.cache.set(el, { sig, data });
      return data;
    },

    ensure() {
      const panel = dpage.streamPanel();
      const list = dpage.streamList(panel);
      let bar = panel && panel.querySelector(":scope > .dx-streambar");
      // (isConnected, not offsetParent: that forced a full layout on every pass while streams load)
      if (!settings.streamTools || !list || !list.isConnected || list.closest("[hidden]")) {
        if (bar) bar.remove();
        if (list) this.reset(list);
        return;
      }
      const items = dpage.streamItems(list);
      if (items.length < 3) {
        if (bar) bar.hidden = true;
        this.reset(list);
        return;
      }
      if (!bar) {
        bar = this.build();
        panel.insertBefore(bar, list);
      }
      bar.hidden = false;
      list.classList.add("dx-sortable");
      // Nothing new since the last pass (same rows, same choices): the order and filters already hold
      // (the open menu counts: opening one changes nothing else, and was skipped here in 2.38.0-2.38.1)
      const key = `${items.length}|${JSON.stringify(this.state)}|${settings.streamRows}|${streamHealth.version}|${bar.firstChild ? 1 : 0}|${this.open || ""}`;
      if (this.lastList === list && this.lastKey === key && this.lastFirst === items[0] && this.lastLast === items[items.length - 1]) return;
      const rows = items.map((el) => [el, this.data(el)]);
      this.apply(list, rows, bar);
      this.lastList = list; this.lastKey = key; this.lastFirst = items[0]; this.lastLast = items[items.length - 1];
    },

    reset(list) {
      list.classList.remove("dx-sortable", "dx-sorted");
      for (const el of dpage.streamItems(list)) {
        el.style.order = "";
        el.removeAttribute("data-dx-hide");
      }
      list.parentElement?.querySelector(":scope > .dx-stream-empty")?.remove();
    },

    // What filter values exist in this list (with counts)
    facets(rows) {
      const count = (key) => {
        const map = new Map();
        for (const [, d] of rows) for (const v of [].concat(d[key])) map.set(v, (map.get(v) || 0) + 1);
        return map;
      };
      const quality = count("res");
      return {
        // (values stay English, as streams and saved filters use them; only the labels are translated)
        quality: [2160, 1440, 1080, 720, 480, 0].filter((q) => quality.has(q)).map((q) => [String(q), t(QUALITY_LABEL[q]), quality.get(q)]),
        lang: [...count("langs")].sort((a, b) => (a[0] === "Not listed (usually English)") - (b[0] === "Not listed (usually English)") || b[1] - a[1]).map(([v, n]) => [v, t(v), n]),
        source: Object.keys(SOURCE_RANK).map((s) => [s, s === "WEB" ? "WEB-DL / WEBRip" : t(s), count("source").get(s)]).filter((x) => x[2]),
        provider: [...count("provider")].sort((a, b) => b[1] - a[1]).map(([v, n]) => [v, v, n]),
        instant: rows.filter(([, d]) => d.instant).length,
        hdr: rows.filter(([, d]) => d.hdr).length,
      };
    },

    matches(d) {
      const s = this.state;
      if (s.quality.length && !s.quality.includes(String(d.res))) return false;
      if (s.source.length && !s.source.includes(d.source)) return false;
      if (s.provider.length && !s.provider.includes(d.provider)) return false;
      if (s.lang.length && !d.langs.some((l) => s.lang.includes(l))) return false;
      if (s.instant && !d.instant) return false;
      if (s.hdr && !d.hdr) return false;
      return true;
    },

    score(d) {
      return d.res * 10 + (d.dv ? 3 : d.hdr ? 2 : 0) + (SOURCE_RANK[d.source] || 0);
    },

    apply(list, rows, bar) {
      const s = this.state;
      // Ignore saved choices that don't exist in this title's streams (keeps old preferences from hiding everything)
      const f = this.facets(rows);
      const present = (key, values) => values.filter((v) => f[key].some(([x]) => x === v));
      const active = {
        quality: present("quality", s.quality), lang: present("lang", s.lang),
        source: present("source", s.source), provider: present("provider", s.provider),
      };
      const saved = { ...s };
      Object.assign(s, active);
      s.instant = saved.instant && f.instant > 0;
      s.hdr = saved.hdr && f.hdr > 0;

      const ranked = rows.map(([el, d], i) => ({ el, d, i, keep: this.matches(d), bad: streamHealth.of(el) === "fail" }));
      // Releases that didn't play here go last, whatever the order
      const last = (a, b) => a.bad - b.bad;
      const by = {
        quality: (a, b) => this.score(b.d) - this.score(a.d) || (b.d.instant - a.d.instant) || b.d.seeds - a.d.seeds || b.d.size - a.d.size,
        seeds: (a, b) => b.d.seeds - a.d.seeds || this.score(b.d) - this.score(a.d),
        "size-desc": (a, b) => b.d.size - a.d.size,
        "size-asc": (a, b) => (a.d.size || Infinity) - (b.d.size || Infinity),
      }[s.sort];
      // The clean list leads with the best match and ends with links out to rent or buy
      const lead = !by && settings.streamRows;
      const top = lead ? ranked.filter((r) => r.d.source !== "CAM" && !r.d.pending && !r.bad && !streamRows.isLink(r.d))
        .reduce((a, r) => (!a || streamChoice.rank(r.d) > streamChoice.rank(a.d) ? r : a), null) : null;
      const led = (a, b) => streamRows.isLink(a.d) - streamRows.isLink(b.d) || (b === top) - (a === top);
      const sorted = by || lead || ranked.some((r) => r.bad);
      const order = sorted ? [...ranked].sort((a, b) => last(a, b) || (by ? by(a, b) : lead ? led(a, b) : 0) || a.i - b.i) : ranked;
      // (the newer page groups streams by addon: sorted, they run as one list without the headings)
      list.classList.toggle("dx-sorted", !!sorted);
      order.forEach((r, pos) => {
        const o = sorted ? String(pos) : "";
        if (r.el.style.order !== o) r.el.style.order = o;
        // only touch what changes (each write restyles the row)
        const hidden = r.el.hasAttribute("data-dx-hide");
        if (r.keep && hidden) r.el.removeAttribute("data-dx-hide");
        else if (!r.keep && !hidden) r.el.setAttribute("data-dx-hide", "");
      });
      const shown = ranked.filter((r) => r.keep).length;

      // restore the user's full saved preferences (we only narrowed them for this title)
      Object.assign(this.state, saved);

      const sig = JSON.stringify([f, active, s.sort, s.instant, s.hdr, shown, rows.length, this.open]);
      if (sig !== this.sig || !bar.firstChild) {
        this.sig = sig;
        this.renderBar(bar, f, active, shown, rows.length);
      }

      let empty = list.parentElement.querySelector(":scope > .dx-stream-empty");
      if (!shown) {
        if (!empty) {
          empty = document.createElement("div");
          empty.className = "dx-stream-empty";
          empty.innerHTML = esc(t("No streams match these filters.")) + `<button type="button" data-act="reset">${esc(t("Clear filters"))}</button>`;
          list.parentElement.insertBefore(empty, list);
        }
      } else if (empty) {
        empty.remove();
      }
    },

    build() {
      const bar = document.createElement("div");
      bar.className = "dx-streambar";
      bar.addEventListener("click", (e) => this.onClick(e));
      return bar;
    },

    renderBar(bar, f, active, shown, total) {
      const s = this.state;
      const chip = (key, label, values, count) => {
        const on = values.length > 0;
        const text = on ? (values.length === 1 ? values[0] : `${label} · ${values.length}`) : label;
        return `<button type="button" class="dx-sb-btn${on ? " is-on" : ""}${this.open === key ? " is-open" : ""}" data-menu="${key}">${esc(text)}${ICONS.chevronDown}</button>`;
      };
      const label = (key, v) => (f[key].find(([x]) => x === v) || [, v])[1];
      const sortLabel = t((SORTS.find(([k]) => k === s.sort) || SORTS[0])[1]);
      let html = `<div class="dx-sb-row">`;
      html += `<button type="button" class="dx-sb-btn dx-sb-sort${this.open === "sort" ? " is-open" : ""}" data-menu="sort">${ICONS.sort}${esc(sortLabel)}${ICONS.chevronDown}</button>`;
      html += `<span class="dx-sb-div"></span>`;
      if (f.quality.length > 1) html += chip("quality", t("Quality"), active.quality.map((v) => label("quality", v)));
      if (f.lang.length > 1) html += chip("lang", t("Language"), active.lang.map((v) => label("lang", v)));
      if (f.source.length > 1) html += chip("source", t("Source"), active.source.map((v) => label("source", v)));
      if (f.provider.length > 1) html += chip("provider", t("Provider"), active.provider);
      if (f.instant && f.instant < total) html += `<button type="button" class="dx-sb-btn dx-sb-toggle${s.instant ? " is-on" : ""}" data-toggle="instant">⚡ ${esc(t("Instant"))}</button>`;
      if (f.hdr && f.hdr < total) html += `<button type="button" class="dx-sb-btn dx-sb-toggle${s.hdr ? " is-on" : ""}" data-toggle="hdr">HDR / DV</button>`;
      const filtered = active.quality.length || active.lang.length || active.source.length || active.provider.length || s.instant || s.hdr;
      const count = shown !== total ? t("{shown} of {total}", { shown, total }) : total === 1 ? t("1 stream") : t("{n} streams", { n: total });
      html += `<span class="dx-sb-count">${esc(count)}</span>`;
      if (filtered || s.sort !== "default") html += `<button type="button" class="dx-sb-reset" data-act="reset">${esc(t("Reset"))}</button>`;
      html += `</div>`;

      if (this.open) {
        const opts = this.open === "sort"
          ? SORTS.map(([k, l]) => ({ v: k, l: t(l), on: s.sort === k }))
          : f[this.open].map(([v, l, n]) => ({ v, l, n, on: (active[this.open] || []).includes(v) }));
        html += `<div class="dx-sb-menu" data-for="${this.open}">` + opts.map((o) =>
          `<button type="button" class="dx-sb-opt${o.on ? " is-on" : ""}" data-val="${esc(o.v)}"><span class="dx-sb-check">${o.on ? ICONS.check : ""}</span><span class="dx-sb-label">${esc(o.l)}</span>${o.n ? `<span class="dx-sb-n">${o.n}</span>` : ""}</button>`
        ).join("") + `</div>`;
      }
      bar.innerHTML = html;
    },

    onClick(e) {
      const t = e.target.closest("button");
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      const s = this.state;
      if (t.dataset.menu) {
        this.open = this.open === t.dataset.menu ? null : t.dataset.menu;
        sfx.play("menu", 0.8);
      } else if (t.dataset.toggle) {
        s[t.dataset.toggle] = !s[t.dataset.toggle];
        sfx.play(s[t.dataset.toggle] ? "toggleOn" : "toggleOff");
      } else if (t.dataset.act === "reset") {
        Object.assign(s, { sort: "default", quality: [], lang: [], source: [], provider: [], instant: false, hdr: false });
        this.open = null;
        sfx.play("tick", 1.2);
      } else if (t.dataset.val !== undefined) {
        const key = t.closest(".dx-sb-menu").dataset.for;
        if (key === "sort") {
          s.sort = t.dataset.val;
          this.open = null;
        } else {
          const set = new Set(s[key]);
          set.has(t.dataset.val) ? set.delete(t.dataset.val) : set.add(t.dataset.val);
          s[key] = [...set];
        }
        sfx.play("tick", 1.2);
      }
      this.save();
      this.sig = "";
      this.ensure();
    },

    closeMenu(e) {
      if (!this.open) return;
      if (e && e.target instanceof Element && e.target.closest(".dx-streambar")) return;
      this.open = null;
      this.sig = "";
      this.ensure();
    },
  };

  function onStreamDocClick(e) {
    const t = e.target instanceof Element ? e.target : null;
    const reset = t && t.closest(".dx-stream-empty [data-act='reset']");
    if (reset) streamTools.onClick({ target: reset, preventDefault() {}, stopPropagation() {} });
    else streamTools.closeMenu(e);
  }

