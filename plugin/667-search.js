  // ---------------------------------------------------------------------------
  // Search: results while you type, popular titles before you do, and each viewer's own recent
  // searches. (Stremio waits for Enter, starts with a page of hints, and keeps one list for everyone.)
  // ---------------------------------------------------------------------------
  const search = {
    WAIT: 450,
    KEEP: 20,
    el: null,
    busy: false,
    timer: null,
    settle: null,
    pending: "", // on screen, not yet a recent search

    query() {
      const args = new URLSearchParams(location.hash.split("?")[1] || "");
      return (args.get("search") || args.get("query") || "").trim();
    },

    // (links and magnets are opened with Enter, as before; one letter finds everything and nothing)
    searchable: (text) => text.length !== 1 && !/^(magnet|https?|stremio):/i.test(text),

    onInput: (e) => {
      const box = e.target;
      if (!(box instanceof HTMLInputElement) || !/search-input/.test(box.className) || currentRoute() !== "search") return;
      clearTimeout(search.timer);
      search.timer = setTimeout(() => search.go(box.value.trim()), search.WAIT);
    },

    // The same page with another search: no extra step for Back
    go(text) {
      if (currentRoute() !== "search" || text === this.query() || !this.searchable(text)) return;
      history.replaceState(history.state, "", text ? `#/search?search=${encodeURIComponent(text)}` : "#/search");
      window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
      scheduleSync();
    },

    ensure() {
      const route = currentRoute();
      const query = route === "search" ? this.query() : "";
      document.body.classList.toggle("dx-searching", !!query);
      if (query !== this.pending) {
        clearTimeout(this.settle);
        // a result was opened: that search counts, however short its stay
        if (this.pending && route === "detail") this.remember(this.pending);
        this.pending = query;
        if (query) this.settle = setTimeout(() => this.remember(query), 4000);
      }
      const into = route === "search" && !query ? document.querySelector('#app [class*="search-content"]') : null;
      if (!into) this.clear();
      else if (!this.el || this.el.parentElement !== into) this.suggest(into).catch(() => { this.busy = false; });
    },

    // Home's own popular rows, already loaded: nothing is asked of anyone. None there: Stremio's hints stay
    async suggest(into) {
      if (this.busy) return;
      this.busy = true;
      const looks = myList.looks();
      const board = looks && (await core().getState("board").catch(() => null));
      this.busy = false;
      if (!board || !into.isConnected || currentRoute() !== "search" || this.query()) return;
      const rows = this.popular(board).map(([name, list]) => myList.row([name, list], looks));
      if (!rows.length) return;
      this.clear();
      this.el = document.createElement("div");
      this.el.className = "dx-suggest";
      for (const row of rows) {
        row.querySelector('a[href="#/library"]')?.remove();
        this.el.append(row);
      }
      into.prepend(this.el);
      into.classList.add("has-suggest");
    },

    popular(board) {
      const all = (board.catalogs || []).flat().filter((c) => c && /^(popular|top|trending)\b/i.test(c.name || "") && c.content && c.content.type === "Ready" && Array.isArray(c.content.content) && c.content.content.length);
      return [["movie", t("Popular films")], ["series", t("Popular series")]].map(([type, name]) => {
        const found = all.find((c) => c.type === type);
        return [name, found ? found.content.content.slice(0, 20).map((m) => ({ _id: m.id, type: m.type || type, name: m.name || "", poster: m.poster || "" })) : []];
      }).filter(([, list]) => list.length);
    },

    clear() {
      if (!this.el) return;
      this.el.parentElement?.classList.remove("has-suggest");
      this.el.remove();
      this.el = null;
    },

    remember(text) {
      const same = (x) => x.toLowerCase() === text.toLowerCase();
      store.set(viewers.key("searches"), [text, ...this.own().filter((x) => !same(x))].slice(0, this.KEEP));
    },

    // This viewer's searches. From before they were kept apart: the first viewer's, as far as Hank knows
    own() {
      return store.get(viewers.key("searches"), null) || (viewers.current().id === viewers.list().list[0].id ? store.get("searchesBefore", null) || [] : []);
    },

    // Stremio's list holds every search made here, half-typed ones too: only this viewer's own show.
    // shortcut: its "Clear history" empties it for every viewer, until Stremio keeps one list each
    filter(ctx) {
      if (!Array.isArray(ctx.searchHistory)) return;
      if (!store.get("searchesBefore", null)) store.set("searchesBefore", ctx.searchHistory.map((x) => String(x.query)).slice(0, this.KEEP));
      const own = new Set(this.own().map((x) => x.toLowerCase()));
      ctx.searchHistory = ctx.searchHistory.filter((x) => own.has(String(x.query).toLowerCase()));
    },
  };

