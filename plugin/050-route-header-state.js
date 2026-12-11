  // ---------------------------------------------------------------------------
  // Route + header state
  // ---------------------------------------------------------------------------

  function currentRoute() {
    const hash = (location.hash || "#/").replace(/^#/, "");
    const first = hash.split(/[/?]/).filter(Boolean)[0] || "board";
    return first;
  }

  function updateRoute() {
    const route = currentRoute();
    if (document.body.dataset.dxRoute !== route) {
      document.body.dataset.dxRoute = route;
      setScrolled(false);
      preview.close(true);
      if (route === "player") keyNav.exit();
      miniPlayer.onRoute(route);
      if (route === "board") homeRows.preload();
    }
  }

  // TV: Stremio fetches each Home row as it scrolls into view, and rebuilding Home for it mid-scroll
  // froze a TV stick for up to a second. Asking for every row instead made Home seven times bigger,
  // and Stremio redraws all of it at each change. So the first rows come as Home opens, then the next
  // ones a few rows ahead of the remote (way of working from Nathflix, by Lavagnou). A rearranged Home
  // needs them all to know the order: a few at a time, never while the remote is moving.
  const homeRows = {
    timer: null,
    BATCH: 8,
    get FIRST() { return lite.on ? 3 : 6; },
    LOW: 3,
    get AHEAD() { return lite.on ? 3 : 6; },

    preload(tries = 4) {
      const all = homeLayout.active();
      if (!IN_TV && !all) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(async () => {
        const { getState, dispatch } = core();
        if (!getState || !dispatch || currentRoute() !== "board") return;
        let board;
        try { board = await getState("board"); } catch (_) { /* not loaded yet */ }
        const count = board && Array.isArray(board.catalogs) ? board.catalogs.length : 0;
        if (!count) {
          if (tries > 1) this.preload(tries - 1);
          return;
        }
        const next = board.catalogs.findIndex((c) => !c || !c.content);
        if (next < 0) return;
        if (!all) return this.load(board, this.FIRST);
        if (performance.now() - keyNav.lastPress > 1200) {
          dispatch({ action: "CatalogsWithExtra", args: { action: "LoadRange", args: { start: next, end: Math.min(next + this.BATCH, count) } } }, "board");
        }
        this.preload();
      }, 1500);
    },

    // The remote came down to the row at `index`: the next few are asked for in one go (one row per
    // press rebuilt Home at every press)
    async ahead(index) {
      if (!IN_TV || homeLayout.active()) return;
      const { getState } = core();
      if (!getState || currentRoute() !== "board") return;
      let board;
      try { board = await getState("board"); } catch (_) { return; }
      const catalogs = board && Array.isArray(board.catalogs) ? board.catalogs : [];
      const ready = catalogs.findIndex((c) => !c || !c.content);
      if (ready < 0 || ready - index > this.LOW) return;
      this.load(board, ready + this.AHEAD);
    },

    load(board, end) {
      const { dispatch } = core();
      const start = board.catalogs.findIndex((c) => !c || !c.content);
      end = Math.min(end, board.catalogs.length);
      if (dispatch && start >= 0 && start < end) dispatch({ action: "CatalogsWithExtra", args: { action: "LoadRange", args: { start, end } } }, "board");
    },
  };

  // The top bar turns solid once the page is scrolled. It's marked on the bar itself: a class on
  // <body> restyles the whole page, and on a TV that took most of a second on every scroll.
  // (called on every scroll event: the bars are only looked up again when something changed)
  let scrolledState = null;
  let scrolledNavs = [];
  function setScrolled(on) {
    if (on === scrolledState && scrolledNavs.length && scrolledNavs.every((n) => n.isConnected)) return;
    scrolledState = on;
    if (!IN_TV) document.body.classList.toggle("dx-scrolled", on);
    scrolledNavs = [...document.querySelectorAll('#app [class*="main-nav-bars-container"] > nav[class*="horizontal-nav-bar"]')];
    for (const nav of scrolledNavs) {
      if (nav.hasAttribute("data-dx-scrolled") !== on) nav.toggleAttribute("data-dx-scrolled", on);
    }
  }

  const onCardFocus = (e) => crisp.onFocus(e);

  function onScroll(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    preview.close(true);
    keyNav.onScroll();
    if (target.matches('[class*="board-content-"]:not([class*="board-content-container"]), [class*="discover-content"] [class*="meta-items-container"], [class*="library-content"] [class*="meta-items-container"], [class*="search-content"], [class*="settings-content"] [class*="sections-container"], [class*="addons-list-container"], [class*="calendar"] [class*="content"]')) {
      setScrolled(target.scrollTop > 8);
    }
    if (target.matches('[class*="meta-row"] > [class*="meta-items-container"]')) {
      arrowsSoon(target.parentElement);
    }
  }

  // A gliding row sends a scroll event every frame: its arrows and page dots catch up once a frame
  const arrowRows = new Set();
  function arrowsSoon(row) {
    if (!arrowRows.size) {
      requestAnimationFrame(() => {
        for (const r of arrowRows) updateArrows(r);
        arrowRows.clear();
      });
    }
    arrowRows.add(row);
  }

