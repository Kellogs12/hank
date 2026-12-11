  // ---------------------------------------------------------------------------
  // Discover: Surprise me opens a random title from what the filters show
  // ---------------------------------------------------------------------------
  const surprise = {
    ensure() {
      const inputs = currentRoute() === "discover" ? document.querySelector('#app [class*="discover-content"] [class*="selectable-inputs-container"]') : null;
      if (!inputs || inputs.querySelector(".dxd-surprise")) return;
      ensureExtrasStyle();
      const b = document.createElement("button");
      b.className = "dxl-opt dxd-surprise";
      b.textContent = t("Surprise me");
      b.addEventListener("click", () => this.pick(inputs.parentElement));
      // before Stremio's filter button, which grows to fill the row and would push this off it
      const filters = inputs.querySelector('[class*="filter-container"]');
      if (filters) filters.before(b);
      else inputs.append(b);
    },

    // only the cards on screen, so Stremio's filters and dx.bi's hidden watched titles already apply
    // shortcut: picks from the pages loaded so far (Stremio loads more on scroll), fine for a random pick
    pick(page) {
      const cards = [...page.querySelectorAll('[class*="meta-items-container"] [class*="meta-item-container"]')].filter((c) => c.offsetParent !== null);
      const info = cards.length ? cardInfo(cards[Math.floor(Math.random() * cards.length)]) : null;
      if (info) location.hash = info.href;
    },
  };

  const LIB_ORDERS = { new: "Newest", old: "Oldest", rated: "Top rated" };

  const librarySort = {
    info: new Map(), // "type:id" → { year, rating, genres }
    key: "",

    prefs() {
      const p = store.get(viewers.key("librarySort"), null) || {};
      return { order: LIB_ORDERS[p.order] ? p.order : "", genre: typeof p.genre === "string" ? p.genre : "" };
    },

    ensure() {
      const lib = currentRoute() === "library" ? document.querySelector('#app [class*="library-container"]') : null;
      const inputs = lib && lib.querySelector('[class*="selectable-inputs-container"]');
      if (!inputs) return;
      let tools = lib.querySelector(".dxl-tools");
      if (!settings.librarySort) {
        if (tools) { tools.remove(); this.reset(lib); }
        return;
      }
      if (!tools) {
        ensureExtrasStyle();
        tools = document.createElement("div");
        tools.className = "dxl-tools";
        tools.addEventListener("click", (e) => this.onClick(e));
        tools.addEventListener("change", (e) => {
          if (!e.target.matches("select")) return;
          store.set(viewers.key("librarySort"), { ...this.prefs(), genre: e.target.value });
          this.key = "";
          this.ensure();
        });
        // its own row under Stremio's filters, so theirs keep their layout
        inputs.after(tools);
      }
      if (!this.listening) {
        this.listening = true;
        document.addEventListener("click", this.onStremioSort, true);
      }
      this.apply(lib, tools);
    },

    // picking one of Stremio's own sorts hands the order back to it
    onStremioSort: (e) => {
      if (!e.target.closest('#app [class*="library-container"] [class*="selectable-inputs-container"] [class*="chip-"]')) return;
      if (!librarySort.prefs().order) return;
      store.set(viewers.key("librarySort"), { ...librarySort.prefs(), order: "" });
      librarySort.key = "";
      scheduleSync();
    },

    onClick(e) {
      const b = e.target.closest("[data-order]");
      if (!b) return;
      const p = this.prefs();
      store.set(viewers.key("librarySort"), { ...p, order: p.order === b.dataset.order ? "" : b.dataset.order });
      this.key = "";
      this.ensure();
    },

    apply(lib, tools) {
      const cards = [...lib.querySelectorAll('[class*="meta-items-container"] > [class*="meta-item-container"]')];
      const p = this.prefs();
      const ids = cards.map((c) => { const i = cardInfo(c); return i ? `${i.type}:${i.id}` : ""; });
      const key = `${p.order}|${p.genre}|${ids.join(",")}|${this.info.size}`;
      if (key === this.key) return;
      this.key = key;
      // fetch what we don't know yet (from the cache dx.bi already keeps for ratings)
      const missing = ids.filter((k) => k && !this.info.has(k));
      if (missing.length) {
        for (const k of missing) this.info.set(k, null);
        Promise.all(missing.map((k) => {
          const [type, ...rest] = k.split(":");
          const id = rest.join(":");
          return getInfo(type, id).then(async (m) => {
            // ids Cinemeta doesn't know: ask the addon they came from
            if (!m || !m.releaseInfo || !(m.genres && m.genres.length)) {
              const full = await addonMeta(type, id);
              if (full) m = { ...full, ...(m || {}), releaseInfo: (m && m.releaseInfo) || full.releaseInfo || full.year || full.released, genres: (m && m.genres && m.genres.length ? m.genres : full.genres || full.genre || []) };
            }
            const s = scoreOf(m);
            this.info.set(k, { year: parseInt(String((m && m.releaseInfo) || ""), 10) || 0, rating: s ? s.value : 0, genres: (m && m.genres) || [] });
          }).catch(() => this.info.set(k, { year: 0, rating: 0, genres: [] }));
        })).then(() => { this.key = ""; scheduleSync(); });
      }
      const known = ids.map((k) => this.info.get(k) || { year: 0, rating: 0, genres: [] });
      const genres = [...new Set(known.flatMap((x) => x.genres))].sort((a, b) => a.localeCompare(b));
      tools.innerHTML = `${Object.entries(LIB_ORDERS).map(([v, label]) => `<button class="dxl-opt${p.order === v ? " is-on" : ""}" data-order="${v}">${esc(t(label))}</button>`).join("")}
        <select class="dxl-select" aria-label="${esc(t("Genre"))}"><option value="">${esc(t("All genres"))}</option>${genres.concat(p.genre && !genres.includes(p.genre) ? [p.genre] : []).map((g) => `<option${g === p.genre ? " selected" : ""}>${esc(g)}</option>`).join("")}</select>`;
      lib.classList.toggle("dxl-sorted", !!p.order);
      const rank = cards.map((c, i) => i);
      if (p.order) {
        const val = (i) => (p.order === "rated" ? known[i].rating : known[i].year);
        rank.sort((a, b) => {
          const va = val(a);
          const vb = val(b);
          // unknown years and ratings go last either way
          if (!va !== !vb) return va ? -1 : 1;
          return (p.order === "old" ? va - vb : vb - va) || a - b;
        });
      }
      const pos = new Map(rank.map((cardIdx, n) => [cardIdx, n]));
      cards.forEach((c, i) => {
        c.style.order = p.order ? String(pos.get(i)) : "";
        c.classList.toggle("dxl-off", !!p.genre && !known[i].genres.includes(p.genre));
      });
    },

    reset(lib) {
      if (!lib) return;
      lib.classList.remove("dxl-sorted");
      lib.querySelectorAll('[class*="meta-item-container"]').forEach((c) => { c.style.order = ""; c.classList.remove("dxl-off"); });
      this.key = "";
    },
  };

  // Stremio's Library "Watched" and "Not watched" only reorder the list (watched titles first, or
  // last), so a watched title still showed under "Not watched". Here each shows only what it says.
  const libraryWatched = {
    flags: new Map(), // library item id → watched
    at: 0,
    busy: false,

    ensure() {
      const lib = currentRoute() === "library" ? document.querySelector('#app [class*="library-container"]') : null;
      if (!lib) return;
      const sort = new URLSearchParams(location.hash.split("?")[1] || "").get("sort") || "";
      const want = sort === "watched" ? true : sort === "notwatched" ? false : null;
      if (want !== null) this.refresh();
      const cards = [...lib.querySelectorAll('[class*="meta-items-container"] > [class*="meta-item-container"]')];
      let shown = 0;
      for (const c of cards) {
        const info = cardInfo(c);
        const watched = info ? this.flags.get(info.id) : undefined;
        // (until Stremio's answer first arrives, nothing: the wrong titles flashed up otherwise)
        const off = want !== null && (this.at === 0 || (watched !== undefined && watched !== want));
        c.classList.toggle("dxl-watch-off", off);
        if (!off) shown++;
      }
      // nothing left to show: say so, rather than an empty page
      let note = lib.querySelector(".dxl-empty");
      const empty = want !== null && this.at > 0 && cards.length > 0 && shown === 0;
      if (empty && !note) {
        note = document.createElement("div");
        note.className = "dxl-empty";
        (lib.querySelector('[class*="meta-items-container"]') || lib).before(note);
      }
      if (note) {
        if (!empty) note.remove();
        else {
          // (only when it differs: rewriting the same text is still a page change, which brought
          // this straight back here, for ever — the Library froze once everything was watched)
          const text = t(want ? "Nothing in your library is watched yet." : "You've watched everything in your library.");
          if (note.textContent !== text) note.textContent = text;
        }
      }
    },

    // Stremio's own record of what's watched (the same one behind its watched marks)
    refresh() {
      if (this.busy || Date.now() - this.at < 1500) return;
      this.busy = true;
      core().getState("library").then((state) => {
        const next = new Map(((state && state.catalog) || []).map((item) => [item._id, !!item.watched]));
        const changed = next.size !== this.flags.size || [...next].some(([id, w]) => this.flags.get(id) !== w);
        this.flags = next;
        this.at = Date.now();
        if (changed) scheduleSync();
      }).catch(() => { /* core busy: next sync */ }).finally(() => { this.busy = false; });
    },
  };

