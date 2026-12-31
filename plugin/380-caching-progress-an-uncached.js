  // ---------------------------------------------------------------------------
  // Caching progress: an uncached debrid release ("[RD download]") on a service whose key is in Debrid
  // accounts says "Caching 42%", "Add to my debrid" or "Cached: play" instead of playing the addon's
  // green "being downloaded" clip. Picking one that isn't ready adds it to the account here.
  // ---------------------------------------------------------------------------

  const DEBRID_TAGS = { RD: "realdebrid", TB: "torbox", AD: "alldebrid", PM: "premiumize" };
  const magnetOf = (hash) => `magnet:?xt=urn:btih:${hash}`;
  const cachePct = (x) => Math.max(0, Math.min(99, Math.floor(Number(x) || 0)));

  // Each service's torrent list, as [{ hash, progress (0-100), ready, failed }], and how to add one.
  // (failed: dead, errored or stalled there, so it will never be ready)
  // Every call goes to the service's own API with its own key, in a header or the body.
  const DEBRID_CACHE = {
    realdebrid: {
      list: (key) => ({ url: "https://api.real-debrid.com/rest/1.0/torrents?limit=100", init: { headers: { Authorization: `Bearer ${key}` } } }),
      // (select: its id while Real-Debrid waits for the files to be chosen, which it does before starting)
      read: (j) => (Array.isArray(j) ? j : []).map((t) => ({
        hash: t.hash, progress: t.status === "downloaded" ? 100 : cachePct(t.progress), ready: t.status === "downloaded",
        failed: ["error", "magnet_error", "virus", "dead"].includes(t.status), select: t.status === "waiting_files_selection" ? t.id : "",
      })),
      async add(key, hash, send) {
        const t = await send("https://api.real-debrid.com/rest/1.0/torrents/addMagnet", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: new URLSearchParams({ magnet: magnetOf(hash) }) });
        if (!t || !t.id) throw new Error("Real-Debrid didn't take it");
      },
      select: (key, id, send) => send(`https://api.real-debrid.com/rest/1.0/torrents/selectFiles/${encodeURIComponent(id)}`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: new URLSearchParams({ files: "all" }) }),
    },
    torbox: {
      list: (key) => ({ url: "https://api.torbox.app/v1/api/torrents/mylist?bypass_cache=true", init: { headers: { Authorization: `Bearer ${key}` } } }),
      read: (j) => ((j && Array.isArray(j.data)) ? j.data : []).map((t) => {
        const ready = !!(t.download_finished || t.download_present);
        return { hash: t.hash, progress: ready ? 100 : cachePct((t.progress || 0) * 100), ready, failed: !ready && /error|failed|stalled/i.test(t.download_state || "") };
      }),
      async add(key, hash, send) {
        const body = new FormData();
        body.append("magnet", magnetOf(hash));
        const r = await send("https://api.torbox.app/v1/api/torrents/createtorrent", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body });
        if (!r || r.success === false) throw new Error("TorBox didn't take it");
      },
    },
    alldebrid: {
      // (v4.1: v4 answers "deprecated")
      list: (key) => ({ url: "https://api.alldebrid.com/v4.1/magnet/status?agent=hank", init: { method: "POST", headers: { Authorization: `Bearer ${key}` } } }),
      read: (j) => {
        const m = j && j.data && j.data.magnets;
        return (Array.isArray(m) ? m : m && typeof m === "object" ? Object.values(m) : []).map((t) => {
          const ready = t.statusCode === 4;
          // (codes 5 and up: upload failed, internal error, not downloaded in time, file too big…)
          return { hash: t.hash, progress: ready ? 100 : t.size > 0 ? cachePct((t.downloaded / t.size) * 100) : 0, ready, failed: t.statusCode >= 5 };
        });
      },
      async add(key, hash, send) {
        const r = await send("https://api.alldebrid.com/v4/magnet/upload?agent=hank", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: new URLSearchParams({ "magnets[]": magnetOf(hash) }) });
        if (!r || r.status !== "success") throw new Error("AllDebrid didn't take it");
      },
    },
    premiumize: {
      list: (key) => ({ url: "https://www.premiumize.me/api/transfer/list", init: { method: "POST", body: new URLSearchParams({ apikey: key }) } }),
      // (its transfers carry the magnet, not the hash)
      read: (j) => ((j && Array.isArray(j.transfers)) ? j.transfers : []).map((t) => {
        const hash = (/btih:([a-f0-9]{40})/i.exec(t.src || "") || [])[1];
        const ready = t.status === "finished" || t.status === "seeding";
        return { hash, progress: ready ? 100 : cachePct((t.progress || 0) * 100), ready, failed: ["error", "deleted", "banned", "timeout"].includes(t.status) };
      }),
      async add(key, hash, send) {
        const r = await send("https://www.premiumize.me/api/transfer/create", { method: "POST", body: new URLSearchParams({ apikey: key, src: magnetOf(hash) }) });
        if (!r || r.status !== "success") throw new Error("Premiumize didn't take it");
      },
    },
  };

  const debridCache = {
    rows: new Map(), // the list on screen: player address → { hash, site }
    lists: new Map(), // site → { at, map: hash → { progress, ready } }
    adding: new Set(), // "site|hash" asked for here, until the service lists it
    mine: new Set(), // "site|hash" added here: only those get their files chosen
    errors: new Map(), // "site|hash" → what went wrong
    timer: null,
    busy: false,
    wired: false,
    at: 0,

    async send(url, init) {
      const r = await debridFetch(url, init);
      if (r.status >= 400) throw Object.assign(new Error(`${new URL(url).host} answered ${r.status}`), { status: r.status });
      return r.json;
    },

    // Which uncached debrid streams this page lists, on a service with a key here
    async refresh() {
      const md = await core().getState("meta_details").catch(() => null);
      const rows = new Map();
      for (const g of (md && Array.isArray(md.streams) ? md.streams : [])) {
        const list = g && g.content && g.content.type === "Ready" && Array.isArray(g.content.content) ? g.content.content : [];
        for (const st of list) {
          const name = String((st && st.name) || "");
          const d = describeStream(name, `${name}\n${st && (st.description || st.title) || ""}`);
          const tag = d.pending && (/^\s*\[(RD|TB|AD|PM)\b/i.exec(name.split("\n")[0]) || [])[1];
          const site = tag && DEBRID_TAGS[tag.toUpperCase()];
          const hash = site && watchParty.streamHints(st).infoHash;
          // (the addon's value goes into a magnet link added to the account: a torrent hash only)
          if (/^[a-f0-9]{40}$/.test(hash || "") && st.deepLinks && st.deepLinks.player && debridAccounts.key(site) && debridAccounts.usable(site)) {
            rows.set(webTorrents.norm(st.deepLinks.player), { hash, site });
          }
        }
      }
      this.rows = rows;
    },

    // The services' lists, at most every 5 s
    async poll() {
      const sites = new Set([...this.rows.values()].map((x) => x.site));
      await Promise.all([...sites].map(async (site) => {
        const had = this.lists.get(site);
        if (had && Date.now() - had.at < 5000) return;
        const { url, init } = DEBRID_CACHE[site].list(debridAccounts.key(site));
        try {
          const map = new Map();
          for (const { hash, progress, ready, failed, select } of DEBRID_CACHE[site].read(await this.send(url, init))) {
            if (!hash) continue;
            const h = String(hash).toLowerCase();
            map.set(h, { progress, ready, failed });
            if (select && this.mine.has(`${site}|${h}`)) await DEBRID_CACHE[site].select(debridAccounts.key(site), select, (u, i) => this.send(u, i)).catch(() => { /* next time */ });
          }
          this.lists.set(site, { at: Date.now(), map });
          for (const k of [...this.adding]) if (k.startsWith(`${site}|`) && map.has(k.slice(site.length + 1))) this.adding.delete(k);
        } catch (err) {
          this.lists.set(site, { at: Date.now(), map: (had && had.map) || new Map(), failed: err.status === 401 || err.status === 403 ? t("Key refused: see Debrid accounts") : t("{name} isn't answering", { name: DEBRID_ACCOUNTS[site].name }) });
        }
      }));
    },

    // { state: "add" | "caching" | "ready" | "failed", label } for a row, or null when Hank leaves it alone.
    // A failed one isn't added again: picking it does what the addon does.
    stateOf(el) {
      return this.stateFor(el.getAttribute("href"));
    },
    // (the same, for a stream's player address: the phone's own list)
    stateFor(link) {
      const r = this.rows.get(webTorrents.norm(link));
      if (!r) return null;
      const k = `${r.site}|${r.hash}`;
      const x = this.lists.get(r.site)?.map.get(r.hash);
      if (x && x.ready) return { state: "ready", label: t("Cached: play") };
      if (x && x.failed) return { state: "failed", label: t("Failed on {service}: try another", { service: DEBRID_ACCOUNTS[r.site].name }) };
      if (x) return { state: "caching", label: t("Caching {pct}%", { pct: x.progress }) };
      if (this.adding.has(k)) return { state: "caching", label: t("Adding…") };
      if (this.errors.has(k)) return { state: "add", label: this.errors.get(k) };
      return { state: "add", label: this.lists.get(r.site)?.failed || t("Add to my debrid") };
    },

    mark() {
      for (const el of dpage.streamItems()) {
        const s = this.stateOf(el);
        const top = el.querySelector(".dxv-top") || el;
        if ((el.getAttribute("data-dx-cache") || "") === (s ? s.state : "") && (top.getAttribute("data-dx-cache-label") || "") === (s ? s.label : "")) continue;
        if (s) {
          el.setAttribute("data-dx-cache", s.state);
          top.setAttribute("data-dx-cache-label", s.label);
        } else {
          el.removeAttribute("data-dx-cache");
          top.removeAttribute("data-dx-cache-label");
        }
      }
    },

    async tick() {
      if (this.busy) return;
      this.busy = true;
      this.at = Date.now();
      try {
        await this.refresh();
        await this.poll();
        this.mark();
      } finally {
        this.busy = false;
      }
    },

    ensure() {
      if (currentRoute() !== "detail" || !debridAccounts.keys().length) {
        clearInterval(this.timer);
        this.timer = null;
        return;
      }
      if (!this.wired) {
        this.wired = true;
        document.addEventListener("click", (e) => this.onClick(e), true);
      }
      // (the services' lists change with no change to the page, so a timer asks again)
      if (!this.timer) this.timer = setInterval(() => (currentRoute() === "detail" ? this.tick().catch(() => {}) : this.ensure()), 5000);
      // Page updates come many a second while streams load: reading them all, as webTorrents does, at most every 1.5 s
      if (Date.now() - this.at > 1500) this.tick().catch(() => { /* next sync */ });
      else this.mark();
    },

    // A release not ready yet: added to the account instead of opening the green clip. A ready one plays.
    onClick(e) {
      const el = e.target.closest && e.target.closest(dpage.ITEM);
      const s = el && this.stateOf(el);
      if (!s || s.state === "ready" || s.state === "failed") return;
      e.preventDefault();
      e.stopPropagation();
      if (s.state === "add") this.add(this.rows.get(webTorrents.norm(el.getAttribute("href"))));
    },

    async add(r) {
      const k = `${r.site}|${r.hash}`;
      if (this.adding.has(k)) return;
      this.adding.add(k);
      this.errors.delete(k);
      this.mark();
      try {
        await DEBRID_CACHE[r.site].add(debridAccounts.key(r.site), r.hash, (url, init) => this.send(url, init));
        this.mine.add(k);
        this.lists.delete(r.site); // ask for the list again now
      } catch (err) {
        this.adding.delete(k);
        this.errors.set(k, err.status === 401 || err.status === 403 ? t("Key refused: see Debrid accounts") : t("Couldn't add it: try again"));
      }
      await this.poll().catch(() => {});
      this.mark();
    },
  };


  const statsPanel = {
    el: null,

    open() {
      stats.flush();
      if (!stats.data) stats.load();
      ensureExtrasStyle();
      this.close();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      el.innerHTML = `<div class="dxe-sheet is-wide" role="dialog" aria-label="${esc(t("Your stats"))}">${this.html()}</div>`;
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") this.close();
      });
      el.addEventListener("click", (e) => {
        if (e.target === el || e.target.closest("[data-act=close]")) this.close();
        if (e.target.closest("[data-act=browse]")) { this.close(); location.hash = "#/discover"; }
        if (e.target.closest("[data-act=who]")) {
          this.close();
          whoIsWatching.open();
        }
        if (e.target.closest("[data-act=year]")) this.saveYear();
      });
      document.body.append(el);
      this.el = el;
    },

    // Your year as a picture to share. Saved to this device only: nothing is uploaded.
    yearFacts(year) {
      const d = stats.data;
      const titles = Object.values(d.titles).map((t) => ({ n: t.n || "", s: (t.y && t.y[year]) || 0 })).filter((t) => t.s > 0 && t.n).sort((a, b) => b.s - a.s);
      const genre = Object.entries(d.genres).map(([g, y]) => [g, y[year] || 0]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1])[0];
      return { total: stats.sumDays(`${year}-01-01`, `${year}-12-31`), top: titles.slice(0, 5), genre: genre ? genre[0] : "", best: stats.streaks().best };
    },

    saveYear() {
      const year = String(new Date().getFullYear());
      const f = this.yearFacts(year);
      const c = document.createElement("canvas");
      c.width = 1080;
      c.height = 1350;
      const g = c.getContext("2d");
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--dx-accent").trim() || "#e50914";
      g.fillStyle = "#0b0b0e";
      g.fillRect(0, 0, 1080, 1350);
      const glow = g.createRadialGradient(900, 120, 40, 900, 120, 900);
      glow.addColorStop(0, accent);
      glow.addColorStop(1, "rgba(11,11,14,0)");
      g.globalAlpha = 0.45;
      g.fillStyle = glow;
      g.fillRect(0, 0, 1080, 1350);
      g.globalAlpha = 1;
      const text = (value, x, y, font, colour = "#fff") => {
        g.font = `${font} Inter, system-ui, sans-serif`;
        g.fillStyle = colour;
        let s = String(value);
        while (g.measureText(s).width > 930 && s.length > 4) s = `${s.slice(0, -2).trimEnd()}…`;
        g.fillText(s, x, y);
      };
      text("Hank", 80, 120, "800 44px");
      text(t("My {year}", { year }), 80, 240, "800 96px");
      text(hoursText(f.total), 80, 420, "800 124px", accent);
      text(t("watched"), 80, 480, "500 40px", "rgba(255,255,255,.7)");
      text(t("Most watched"), 80, 610, "700 34px", "rgba(255,255,255,.6)");
      f.top.forEach((x, i) => text(`${i + 1}. ${x.n}`, 80, 680 + i * 66, "700 44px"));
      text(f.genre ? t("Top genre: {genre}", { genre: f.genre }) : "", 80, 1110, "600 40px");
      text(f.best === 1 ? t("Longest streak: 1 day") : t("Longest streak: {n} days", { n: f.best }), 80, 1170, "600 40px");
      const link = document.createElement("a");
      link.download = `dxbi-${year}.png`;
      link.href = c.toDataURL("image/png");
      link.click();
    },

    close() {
      if (this.el) this.el.remove();
      this.el = null;
    },

    html() {
      const { year, tiles, streak, bars, top, genres, hourPeak, dayPeak, movies, series, total } = stats.summary();
      let peak = 1;
      for (const b of bars) peak = Math.max(peak, b.sec);
      const barsHtml = bars.map((b) => `<i style="height:${Math.max(3, Math.round((b.sec / peak) * 100))}%" title="${b.day.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}: ${hoursText(b.sec)}"${b.sec ? "" : ' class="is-zero"'}></i>`).join("");
      const genreTotal = genres.reduce((s, [, v]) => s + v, 0) || 1;
      const viewer = viewers.current();
      const since = new Date(stats.data.since || Date.now()).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

      return `
        <div class="dxe-head">
          <b>${esc(t("Your stats"))}<small>${esc(t("{name} · counted by Hank since {since} · {total} in total", { name: viewer.name, since, total: hoursText(total) }))}</small></b>
          ${viewers.list().list.length > 1 ? `<button class="dxe-btn" data-act="who">${esc(t("Switch viewer"))}</button>` : ""}
          ${IN_TV || tiles[3][1] < 60 ? "" : `<button class="dxe-btn" data-act="year">${esc(t("Save my year"))}</button>`}
          <button class="dxe-btn" data-act="close">${esc(t("Close"))}</button>
        </div>
        <div class="dxe-stats">
          <div class="dxe-tiles">${tiles.map(([label, sec]) => `<div class="dxe-tile"><span>${esc(t(String(label)))}</span><b>${esc(hoursText(sec))}</b></div>`).join("")}
            <div class="dxe-tile"><span>${esc(t("Streak"))}</span><b>${esc(streak.current === 1 ? t("1 day") : t("{n} days", { n: streak.current }))}</b><small>${esc(t("best {n}", { n: streak.best }))}</small></div>
          </div>
          <div class="dxe-section"><div class="dxe-label">${esc(t("Last 30 days"))}</div><div class="dxe-bars">${barsHtml}</div></div>
          <div class="dxe-cols">
            <div class="dxe-section"><div class="dxe-label">${esc(t("Most watched in {year}", { year }))}</div>
              ${top.length ? `<div class="dxe-top">${top.map((x, i) => `
                <div class="dxe-top-row"><span class="dxe-num">${i + 1}</span>${x.p && /^https:/.test(x.p) ? `<img src="${esc(x.p)}" alt="" loading="lazy">` : '<div class="dxe-ph"></div>'}<div class="dxe-name">${esc(x.n || t("Untitled"))}<span>${esc(x.type === "series" ? t("Series") : t("Film"))} · ${esc(hoursText(x.ys))}</span></div></div>`).join("")}</div>` : `<p class="dxe-empty">${esc(t("Nothing yet this year. Start watching and it shows up here."))}</p><div class="dxe-next"><button class="dxe-btn" data-act="browse">${esc(t("Find something to watch"))}</button></div>`}
            </div>
            <div class="dxe-section"><div class="dxe-label">${esc(t("Top genres in {year}", { year }))}</div>
              ${genres.length ? `<div class="dxe-genres">${genres.map(([g, s]) => `<div class="dxe-genre"><span>${esc(g)}</span><i><b style="width:${Math.round((s / genreTotal) * 100)}%"></b></i><em>${Math.round((s / genreTotal) * 100)}%</em></div>`).join("")}</div>` : `<p class="dxe-empty">${esc(t("Genres appear once you've watched a few titles."))}</p>`}
              <div class="dxe-label" style="margin-top:1.2rem">${esc(t("Habits"))}</div>
              <div class="dxe-facts">
                <div><span>${esc(t("Favourite time"))}</span><b>${hourPeak ? `${String(hourPeak[0]).padStart(2, "0")}:00–${String((+hourPeak[0] + 1) % 24).padStart(2, "0")}:00` : "–"}</b></div>
                <div><span>${esc(t("Busiest day"))}</span><b>${dayPeak ? esc(dayPeak[0]) : "–"}</b></div>
                <div><span>${esc(t("In your Stremio library"))}</span><b>${esc(movies === 1 ? t("1 film") : t("{n} films", { n: movies }))} · ${esc(series === 1 ? t("1 series") : t("{n} series", { n: series }))}</b></div>
              </div>
            </div>
          </div>
          <p class="dxe-note">${esc(t("Stats stay on this PC (saved with Hank's data, per viewer). Only time spent actually playing counts."))}</p>
        </div>`;
    },
  };

  // Entries in Stremio's profile menu (top right)
  const navMenu = {
    ensure() {
      const menu = document.querySelector('[class*="nav-menu-container"]');
      if (!menu || menu.querySelector(".dxe-menu-item")) return;
      const template = menu.querySelector('[class*="nav-menu-option-container"]');
      if (!template) return;
      const make = (label, icon, fn) => {
        const item = document.createElement("div");
        item.className = template.className + " dxe-menu-item";
        item.setAttribute("role", "button");
        item.tabIndex = 0; // a remote can only stop on what takes focus
        item.innerHTML = `${icon}<div class="${(template.querySelector('[class*="nav-menu-option-label"]') || {}).className || ""}">${esc(t(label))}</div>`;
        // Stremio's own icon class, for the same size and the same gap before the label (without it
        // dx.bi's entries sat hard against their icons). Ours are outlines: kept unfilled.
        const theirs = template.querySelector("svg");
        const ours = item.querySelector("svg");
        if (theirs && ours) {
          ours.setAttribute("class", theirs.getAttribute("class") || "");
          ours.style.fill = "none";
          ours.style.stroke = "currentColor";
        }
        item.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          // Stremio closes its menu on a press outside it
          document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
          // a remote's OK can arrive as Enter and as a click: open once
          const now = Date.now();
          if (now - (item.dxLast || 0) < 600) return;
          item.dxLast = now;
          fn();
        });
        item.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          e.stopPropagation();
          item.click();
        });
        return item;
      };
      const items = [];
      if (settings.watchStats) items.push(make("Your stats", ICONS.chart, () => statsPanel.open()));
      // On a kids profile, the grown-ups' tools (accounts, keys, addons, Home's rows) ask for the parental PIN
      const grown = (fn) => async () => { if (!restrict.kidsAge() || await parentPin.check(t("This needs the parental PIN."))) fn(); };
      items.push(make("Live TV", ICONS.tv, () => liveTv.open()));
      items.push(make("Tracking", ICONS.anime, grown(() => animeSync.open())));
      items.push(make("Debrid accounts", ICONS.key, grown(() => debridAccounts.open())));
      if (settings.whoIsWatching) items.push(make("Who's watching?", ICONS.people, () => whoIsWatching.open()));
      if (downloads.api) items.push(make("Downloads", DL_ICONS.down, () => downloads.open()));
      items.push(make("Customise Home", ICONS.sliders, grown(() => homeLayout.open())));
      // (the desktop app's Settings are its own, so the setup is here too)
      items.push(make("Guided setup", ICONS.check, grown(() => guidedSetup.open())));
      items.push(make("Report a problem", ICONS.bug, () => report.open()));
      items.push(make("About Hank", ICONS.info, () => about.open()));
      template.before(...items);
    },
  };

