  // ---------------------------------------------------------------------------
  // Billboard
  // ---------------------------------------------------------------------------

  // Interface language and configured addon URLs are separate preferences. Keep addon metadata
  // in memory, scoped to both, so changing a language, account or addon configuration cannot reuse
  // another setup's titles. Configured URLs can contain credentials: never persist the scope key.
  const metadataSource = {
    language: "en-US", addons: [], key: null, generation: 0, at: 0, pending: null,

    refresh() {
      if (this.pending) return this.pending;
      if (this.key !== null && Date.now() - this.at < (IN_TV ? 20000 : 4000)) return Promise.resolve(); // reading ctx is slow on a TV stick
      this.at = Date.now();
      this.pending = (async () => {
        const { getState } = core();
        if (!getState) return;
        const ctx = await getState("ctx").catch(() => null);
        if (!ctx || !ctx.profile) return;
        const language = String(ctx.profile.settings?.interfaceLanguage || "en-US").replace(/_/g, "-");
        const addons = (Array.isArray(ctx.profile.addons) ? ctx.profile.addons : []).filter((a) => a && typeof a.transportUrl === "string" && a.manifest);
        const account = ctx.profile.uid || ctx.profile.auth?.user?._id || ctx.profile.auth?.user?.id || null;
        const key = JSON.stringify([language, account, addons.map((a) => [a.transportUrl, a.manifest.version])]);
        if (key === this.key) return;
        const changed = this.key !== null || hero.items.length > 0 || !!hero.el;
        this.key = key;
        this.language = language;
        // (Hank's own text follows a language change from here on; the settings list on the next start)
        uiLang = uiLanguage(language);
        nameLanguage();
        this.addons = addons;
        this.generation++;
        addonMetaCache.clear();
        coreMeta.map.clear();
        coreMeta.at = 0;
        if (changed) { hero.reset(); preview.prep = null; preview.close(true); }
      })().catch(() => { /* core is still starting */ }).finally(() => { this.pending = null; });
      return this.pending;
    },

    isDefault(addon) {
      try {
        const u = new URL(addon.transportUrl);
        return u.hostname === "v3-cinemeta.strem.io" && u.pathname === "/manifest.json" && !u.search;
      } catch (_) { return false; }
    },

    url(addon, resource, type, id) {
      try {
        const u = new URL(addon.transportUrl);
        if (!/^https?:$/.test(u.protocol)) return null;
        u.pathname = u.pathname.replace(/\/manifest\.json$/, "").replace(/\/$/, "")
          + `/${resource}/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`;
        u.hash = "";
        return u.href; // retain query parameters and encoded configuration prefixes
      } catch (_) { return null; }
    },

    async catalogs() {
      // Keep IMDb's rated list and the existing family/animation roster. Their metadata is still
      // resolved through configured addons below; an arbitrary catalog mustn't replace that filter.
      // In English the roster stays Cinemeta's Popular: an addon's first catalog is whatever it
      // happens to list first (Netflix's back catalogue, say), not what's popular now.
      if (settings.billboardSource === "rated" || restrict.kidsAge() || this.english()) return [];
      const types = settings.billboardSource === "movie" ? ["movie"] : settings.billboardSource === "series" ? ["series"] : ["movie", "series"];
      const urls = [];
      // Addons the viewer chose: Stremio's built-ins would put Public Domain Movies on the billboard
      for (const addon of this.addons.filter((a) => !this.isDefault(a) && !a.flags?.official)) {
        for (const type of types) {
          const catalog = (Array.isArray(addon.manifest.catalogs) ? addon.manifest.catalogs : []).find((c) => c && c.type === type && !(Array.isArray(c.extra) ? c.extra : []).some((e) => e.isRequired));
          const url = catalog && this.url(addon, "catalog", type, catalog.id);
          if (url && urls.length < 4) urls.push({ url, type });
        }
      }
      return Promise.all(urls.map(async ({ url, type }) => {
        const j = await fetch(url, { signal: AbortSignal.timeout(6000) }).then((r) => r.ok ? r.json() : null).catch(() => null);
        return (Array.isArray(j?.metas) ? j.metas : []).filter((m) => m && typeof m.id === "string" && m.name && (m.type || type) === type).map((m) => ({ ...m, type, _stock: false }));
      }));
    },

    // Stremio's own default is the three-letter "eng"; its language menu can store "en-US"
    english() { return /^eng?(?:-|$)/i.test(this.language); },

    // MetaHub's title art is English. Keep it unless it would sit over a translated title.
    englishArtFits(configured) { return this.english() || !configured; },

    labels() {
      // The surrounding app translates its own controls. These banner controls belong to dx.bi.
      return { featured: t("Featured"), play: t("Play"), more: t("More Info"), movie: t("Film"), series: t("Series") };
    },
  };

  function mergeMetadata(base, details) {
    const result = { ...base };
    for (const [key, value] of Object.entries(details || {})) {
      if (value !== undefined && value !== null && value !== "" && (!Array.isArray(value) || value.length)) result[key] = value;
    }
    return result;
  }

  function artworkUrl(value) {
    try {
      const u = new URL(value);
      return /^https?:$/.test(u.protocol) ? u.href.replace(/["'<>`]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`) : null;
    } catch (_) { return null; }
  }

  const hero = {
    el: null,
    items: [],
    index: 0,
    timer: null,
    loading: null,
    stalled: false,
    revision: 0,
    retryAt: 0,

    sourceUrls() {
      const base = "https://v3-cinemeta.strem.io/catalog";
      // kids profiles: animation and family titles
      if (restrict.kidsAge()) return [`${base}/movie/top/genre=Animation.json`, `${base}/series/top/genre=Animation.json`, `${base}/movie/top/genre=Family.json`];
      switch (settings.billboardSource) {
        case "movie": return [`${base}/movie/top.json`];
        case "series": return [`${base}/series/top.json`];
        case "rated": return [`${base}/movie/imdbRating.json`, `${base}/series/imdbRating.json`];
        default: return [`${base}/movie/top.json`, `${base}/series/top.json`];
      }
    },

    async load() {
      if (this.loading) return this.loading;
      if (Date.now() < this.retryAt) return [];
      const revision = this.revision;
      const loading = (async () => {
        await metadataSource.refresh();
        const generation = metadataSource.generation;
        let lists = await metadataSource.catalogs();
        if (!lists.some((list) => list.length)) lists = await Promise.all(
          this.sourceUrls().map((u) =>
            fetch(u, { signal: AbortSignal.timeout(10000) })
              .then((r) => (r.ok ? r.json() : { metas: [] }))
              .then((j) => (Array.isArray(j.metas) ? j.metas : []).map((m) => ({ ...m, _stock: true })))
              .catch(() => [])
          )
        );
        // Interleave movies and series, keep ones with real artwork and a description
        const merged = [];
        const seen = new Set();
        const max = Math.max(...lists.map((l) => l.length), 0);
        for (let i = 0; i < max && merged.length < 24; i++) {
          for (const list of lists) {
            const m = list[i];
            const key = m && `${m.type}:${m.id}`;
            if (m && !seen.has(key)) { seen.add(key); merged.push(m); }
          }
        }
        const candidates = merged.filter((m) => typeof m.id === "string" && m.name && ["movie", "series"].includes(m.type));
        // nothing hidden, and on a kids profile only what's rated for it
        const fits = await Promise.all(candidates.map((m) => restrict.decide(m.type, m.id).catch(() => false)));
        const usable = await Promise.all(candidates.filter((m, i) => fits[i]).slice(0, 8).map(async (m) => {
          const info = await getInfo(m.type, m.id, m);
          const item = { ...m, ...info, id: m.id, type: m.type };
          // Default title art is usually English. A configured addon may supply its own logo;
          // otherwise a translated title shows as text rather than under English MetaHub art.
          if (!metadataSource.english() && m._stock && !info._configuredMeta) item.logo = null;
          return item;
        }));
        // Only keep slides whose backdrop actually loads
        const checked = await Promise.all(usable.map(async (m) => m.description && this.background(m) && (await preload(this.background(m))) ? m : null));
        if (revision !== this.revision || generation !== metadataSource.generation) { scheduleSync(); return []; }
        this.items = checked.filter(Boolean).slice(0, 6);
        this.retryAt = this.items.length ? 0 : Date.now() + 5000;
        return this.items;
      })().finally(() => { if (this.loading === loading) this.loading = null; });
      this.loading = loading;
      return loading;
    },

    background(m) {
      return artworkUrl(m.background) || (isImdb(m.id) ? art.background(m.id) : artworkUrl(m.poster));
    },

    host() {
      return document.querySelector('[class*="board-container"] [class*="board-content-"]:not([class*="board-content-container"])');
    },

    async ensure() {
      await metadataSource.refresh();
      if (metadataSource.key === null && core().getState) return; // wait for the initial profile
      const host = this.host();
      if (!settings.billboard || !host) {
        if (!settings.billboard) this.remove();
        return;
      }
      if (this.el && this.el.isConnected && host.firstElementChild === this.el) {
        this.resumeIfStalled();
        return;
      }
      if (this.el && this.el.isConnected && host.contains(this.el)) {
        host.insertBefore(this.el, host.firstElementChild);
        return;
      }
      if (!this.items.length) {
        await this.load();
        // this copy of the plugin may have been replaced (updated or reloaded) while it waited
        if (!this.items.length || window.__dxbi !== api) return;
      }
      const freshHost = this.host();
      if (!freshHost || (this.el && this.el.isConnected)) return;
      // never two billboards: drop any left behind by an earlier copy of the plugin
      document.querySelectorAll(".dx-hero").forEach((old) => old.remove());
      this.build();
      freshHost.insertBefore(this.el, freshHost.firstElementChild);
      this.show(this.index % this.items.length, true);
    },

    build() {
      const el = document.createElement("section");
      el.className = "dx-hero";
      el.setAttribute("aria-label", metadataSource.labels().featured);
      el.innerHTML =
        this.items.map((m, i) => this.slideHtml(m, i)).join("") +
        `<div class="dx-hero-shade"></div>` +
        `<div class="dx-hero-dots">${this.items.map((m, i) => `<button class="dx-hero-dot" data-i="${i}" aria-label="${esc(m.name)}"></button>`).join("")}</div>`;
      const interval = calm() ? 0 : parseInt(settings.billboardInterval, 10);
      el.style.setProperty("--dx-hero-interval", (interval || 9) + "s");
      if (!interval) el.classList.add("is-static");

      el.addEventListener("click", (e) => {
        const dot = e.target.closest(".dx-hero-dot");
        if (dot) { this.show(parseInt(dot.dataset.i, 10)); return; }
        const go = e.target.closest("[data-href]");
        if (go) navigate(go.dataset.href);
      });

      el.querySelectorAll(".dx-hero-logo").forEach((img) => {
        img.addEventListener("error", () => {
          const title = document.createElement("h1");
          title.className = "dx-hero-title";
          title.textContent = img.alt;
          img.replaceWith(title);
        }, { once: true });
      });
      this.el = el;
    },

    slideHtml(m, i) {
      const type = m.type === "series" ? "series" : "movie";
      const labels = metadataSource.labels();
      const id = encodeURIComponent(m.id);
      const logo = artworkUrl(m.logo) || (isImdb(m.id) && metadataSource.englishArtFits(m._configuredMeta || !m._stock) ? art.logo(m.id) : null);
      const year = m.releaseInfo ? String(m.releaseInfo).replace(/–$/, "–") : "";
      const genres = (m.genres || m.genre || []).slice(0, 3);
      const metaBits = [
        imdbHtml(m.imdbRating),
        year && `<span>${esc(year)}</span>`,
        m.runtime && `<span>${esc(formatRuntime(m.runtime))}</span>`,
        `<span class="dx-pill">${esc(type === "series" ? labels.series : labels.movie)}</span>`,
        genres.length && `<span>${genres.map(esc).join(" · ")}</span>`,
      ].filter(Boolean);
      const playHref = type === "movie" ? `/detail/movie/${id}/${id}` : `/detail/series/${id}`;
      return `
        <div class="dx-hero-slide" data-i="${i}">
          <div class="dx-hero-backdrop" style="${esc(`background-image:url(${JSON.stringify(this.background(m))})`)}"></div>
          <div class="dx-hero-content">
            <div class="dx-hero-kicker"><b>HANK</b>${esc(type === "series" ? labels.series : labels.movie)}</div>
            ${logo ? `<img class="dx-hero-logo" src="${esc(logo)}" alt="${esc(m.name)}" draggable="false">` : `<h1 class="dx-hero-title">${esc(m.name)}</h1>`}
            <div class="dx-hero-meta">${metaBits.join("")}</div>
            <p class="dx-hero-desc">${esc(m.description)}</p>
            <div class="dx-hero-actions">
              <button class="dx-btn dx-btn-primary" data-href="${playHref}">${ICONS.play}<span>${esc(labels.play)}</span></button>
              <button class="dx-btn dx-btn-secondary" data-href="/detail/${type}/${id}">${ICONS.info}<span>${esc(labels.more)}</span></button>
            </div>
          </div>
        </div>`;
    },

    show(i, instant) {
      if (!this.el || !this.items.length) return;
      this.index = (i + this.items.length) % this.items.length;
      this.el.classList.toggle("is-first", !!instant);
      this.el.querySelectorAll(".dx-hero-slide").forEach((slide, n) => {
        const backdrop = slide.querySelector(".dx-hero-backdrop");
        if (n === this.index) {
          clearTimeout(backdrop._kbOff);
          if (!slide.classList.contains("is-active")) {
            backdrop.classList.remove("kb");
            void backdrop.offsetWidth; // restart the slow zoom from the beginning
            backdrop.classList.add("kb");
          }
          slide.classList.add("is-active");
        } else if (slide.classList.contains("is-active")) {
          slide.classList.remove("is-active");
          // keep zooming while it fades out, then reset quietly
          backdrop._kbOff = setTimeout(() => backdrop.classList.remove("kb"), 1400);
        }
      });
      this.el.querySelectorAll(".dx-hero-dot").forEach((d, n) => {
        d.classList.remove("is-active");
        if (n === this.index) {
          void d.offsetWidth; // restart the progress animation
          d.classList.add("is-active");
        }
      });
      if (!instant) preload(this.background(this.items[(this.index + 1) % this.items.length]));
      this.schedule();
    },

    schedule() {
      clearTimeout(this.timer);
      const seconds = calm() ? 0 : parseInt(settings.billboardInterval, 10);
      if (!seconds || this.items.length < 2) return;
      this.timer = setTimeout(() => this.tick(), seconds * 1000);
    },

    tick() {
      const visible = this.el && this.el.isConnected && currentRoute() === "board" && !document.hidden;
      if (!visible) {
        // Off screen: stop here and resume with a fresh slide when Home is visible again
        this.stalled = true;
        return;
      }
      // A title picked with the keyboard stays up: its buttons can't slide away mid-choice
      if (this.el.querySelector(".dx-hero-slide.is-active .dx-btn:focus")) {
        this.schedule();
        return;
      }
      this.show(this.index + 1);
    },

    resumeIfStalled() {
      if (this.stalled && this.el && this.el.isConnected && currentRoute() === "board" && !document.hidden) {
        this.stalled = false;
        this.show(this.index + 1);
      }
    },

    remove() {
      clearTimeout(this.timer);
      if (this.el) this.el.remove();
      this.el = null;
    },

    reset() {
      this.revision++;
      this.retryAt = 0;
      this.remove();
      this.items = [];
      this.loading = null;
      this.index = 0;
      scheduleSync();
    },
  };

