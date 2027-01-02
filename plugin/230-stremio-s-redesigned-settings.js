  // ---------------------------------------------------------------------------
  // Stremio's redesigned Settings (Nov 2026: a menu of pages instead of one long list) has no place
  // for the old dx.bi section, in a browser or on a TV. dx.bi gets a "dx.bi" group in that menu, which
  // opens #/settings/dxbi: Stremio quietly draws its fallback page there, which is hidden and replaced
  // by dx.bi's. In a browser that page is dx.bi's options; on a TV it's the list of dx.bi entries the
  // TV app adds to any "sections-container" in Settings (dx.bi settings, Who's watching, Customise
  // Home, streaming server, Report a problem, Support). The desktop app has its own (newSettings.ts).
  // Stremio Enhanced 1.2 puts its Themes/Plugins section in the old Settings only, so there the
  // redesigned one left no way to change dx.bi's options: it gets the same page, saved through
  // Enhanced (themes and plugins themselves are still managed in Enhanced's own folders).
  // ---------------------------------------------------------------------------
  const settingsPage = {
    // (the TV app gives the plugin an Enhanced-style API too)
    on: IN_TV || !IN_APP,
    HASH: /^#\/settings\/dxbi(?:[/?]|$)/,
    stripped: null, // Stremio's own menu item we took the "selected" mark from

    ensure() {
      if (!this.on || currentRoute() !== "settings") return;
      const content = document.querySelector('#app [class*="settings-content"]');
      const nav = content && content.querySelector('nav[class*="menu-"]');
      const pane = content && content.querySelector('[class*="pane-"]');
      if (!nav || !pane) return; // the old Settings: webSettings / the TV app handle it
      this.style();
      this.ensureNav(nav);
      const here = this.HASH.test(location.hash);
      if (content.hasAttribute("data-dxs-page") !== here) content.toggleAttribute("data-dxs-page", here);
      let page = pane.querySelector(":scope > .dxs-page");
      if (here && !page) {
        page = this.build(pane);
        if (!page) return;
        pane.append(page);
        pane.scrollTop = 0;
      }
      this.mark(nav, here);
    },

    // Stremio's class for a selected menu item (e.g. selected-S7SeK)
    selectedClass(nav) {
      for (const a of nav.querySelectorAll('a[class*="item-"]')) {
        const c = [...a.classList].find((x) => x.startsWith("selected"));
        if (c) return c;
      }
      return this.sel || "";
    },

    ensureNav(nav) {
      if (nav.querySelector(".dxs-group")) return;
      const first = nav.querySelector(':scope > [class*="group-"]');
      const label = first && first.querySelector(':scope > [class*="label-"]');
      const item = first && first.querySelector(':scope > a[class*="item-"]');
      if (!first || !label || !item) return;
      this.sel = this.selectedClass(nav);
      const group = first.cloneNode(false);
      group.classList.add("dxs-group");
      const l = label.cloneNode(false);
      l.textContent = "Hank";
      const a = item.cloneNode(true);
      [...a.classList].filter((c) => c.startsWith("selected")).forEach((c) => a.classList.remove(c));
      a.classList.add("dxs-item");
      a.setAttribute("href", "#/settings/dxbi");
      a.removeAttribute("aria-current");
      a.tabIndex = 0;
      const svg = a.querySelector("svg");
      if (svg) {
        const tmp = document.createElement("div");
        tmp.innerHTML = ICONS.sliders;
        const ours = tmp.querySelector("svg");
        if (ours) {
          ours.setAttribute("class", svg.getAttribute("class") || "");
          ours.style.fill = "none";
          ours.style.stroke = "currentColor";
          svg.replaceWith(ours);
        }
      }
      const text = a.querySelector('[class*="item-label"]') || a.lastElementChild;
      // (the copied item's title would still say Interface)
      a.title = IN_TV ? "Hank" : t("Hank settings");
      if (text) text.textContent = a.title;
      group.append(l, a);
      first.before(group);
    },

    // Stremio still marks its fallback page (Interface) as the selected one
    mark(nav, here) {
      const sel = this.selectedClass(nav);
      const ours = nav.querySelector(".dxs-item");
      if (!sel || !ours) return;
      if (here) {
        nav.querySelectorAll(`a.${CSS.escape(sel)}:not(.dxs-item)`).forEach((a) => { a.classList.remove(sel); this.stripped = a; });
        if (!ours.classList.contains(sel)) ours.classList.add(sel);
        ours.setAttribute("aria-current", "page");
      } else {
        if (ours.classList.contains(sel)) ours.classList.remove(sel);
        ours.removeAttribute("aria-current");
        // React won't put the mark back on an item whose props didn't change
        if (this.stripped && this.stripped.isConnected && !nav.querySelector(`a.${CSS.escape(sel)}`)) {
          const want = location.hash.replace(/[?].*$/, "");
          const match = [...nav.querySelectorAll('a[class*="item-"]:not(.dxs-item)')].find((a) => a.getAttribute("href") === want) || this.stripped;
          match.classList.add(sel);
        }
        if (!nav.querySelector(`a.${CSS.escape(sel)}`)) this.stripped = null;
      }
    },

    build(pane) {
      const theirs = pane.querySelector('[class*="page-"]:not([class*="page-container"])');
      const head = theirs && theirs.querySelector('[class*="head-"]');
      const page = document.createElement("div");
      page.className = `${theirs ? theirs.className : ""} dxs-page`;
      const h1 = head && head.querySelector("h1");
      const p = head && head.querySelector("p");
      page.innerHTML = `<div class="${head ? head.className : ""} dxs-head"><h1 class="${h1 ? h1.className : ""}">${IN_TV ? "Hank" : esc(t("Hank settings"))}</h1><p class="${p ? p.className : ""}">${esc(t(IN_TV ? "Settings, viewers, Home and help" : API ? "Saved by Stremio Enhanced" : "Saved in this browser"))}</p></div>`;
      if (IN_TV) {
        // the TV app fills this (dxbi-tv.js ensureSettingsEntry)
        const list = document.createElement("div");
        list.className = "dxs-sections-container";
        // (the TV app's entries go in front of this one)
        const setup = document.createElement("button");
        setup.className = "dxtv-row dxe-setup-entry";
        setup.innerHTML = `<span>${esc(t("Guided setup"))}<small>${esc(t("The first-run steps again: who's watching, Home rows, debrid and the look"))}</small></span><b>${esc(t("Start"))}</b>`;
        setup.addEventListener("click", () => guidedSetup.open());
        list.append(setup);
        page.append(list);
      } else {
        webSettings.style();
        const body = webSettings.build();
        body.querySelector(".dxw-head")?.remove();
        page.append(body);
      }
      return page;
    },

    style() {
      if (document.getElementById("dxs-settings-style")) return;
      const st = document.createElement("style");
      st.id = "dxs-settings-style";
      st.textContent = `
        [class*="settings-content"][data-dxs-page] [class*="pane-"] > :not(.dxs-page) { display: none !important; }
        [class*="settings-content"]:not([data-dxs-page]) .dxs-page { display: none !important; }
        .dxs-page { max-width: 52rem; padding-bottom: 4rem; }
        .dxs-page .dxw-settings { border-bottom: 0; margin: 1rem 0 0; }
        .dxs-sections-container { display: flex; flex-direction: column; gap: .5rem; margin-top: 1.5rem; }`;
      document.head.append(st);
    },
  };

  function scheduleSync() {
    if (syncQueued) return;
    syncQueued = true;
    setTimeout(() => {
      syncQueued = false;
      sync();
    }, 90);
  }

  function sync() {
    const steps = IN_TV
      ? [updateRoute, brandTitle, () => addonTools.ensure(), () => watchParty.ensure(), communitySync]
      : [updateRoute, brandTitle, () => player.ensure(), () => playerClock.ensure(), () => { convert.ensure().catch(() => { /* player state not ready */ }); }, () => convert.confirmHevc(), () => externalDefault.ensure(), () => externalDefault.addChoices(), () => placeholder.ensure(), () => playbackHelp.ensure(), () => scrub.ensure(), () => enhance.ensure(), () => watchParty.ensure(), () => skip.ensure(), () => tune.ensure(), () => streamInfo.ensure(), () => addonTools.ensure(), communitySync];
    steps.push(() => { titleColour.ensure().catch(() => { /* next sync */ }); }, () => webSettings.ensure(), () => settingsPage.ensure());
    if (currentRoute() === "detail") steps.push(() => tracking.ensure().catch(() => {}), () => { streamHealth.refresh().catch(() => { /* next sync */ }); }, () => streamTools.ensure(), () => streamHealth.mark(), () => streamRows.ensure(), () => quickPlay.ensure(), () => webTorrents.ensure(), () => debridCache.ensure());
    if (!IN_TV) steps.push(() => downloads.ensure());
    steps.push(() => { quickPlay.note().catch(() => { /* next sync */ }); }, () => { streamHealth.ensure().catch(() => { /* next sync */ }); }, () => reminders.check());
    steps.push(() => reviews.ensure(), () => moreLike.ensure(), () => hideButton.ensure(), () => { endsAt.ensure().catch(() => { /* next sync */ }); }, () => { calendarFill.ensure().catch(() => { /* next sync */ }); }, () => { restrict.guard().catch(() => { /* next sync */ }); });
    if (currentRoute() !== "player") {
      steps.push(() => search.ensure(), () => castTo.leftPlayer(), () => cloudSync.watch(), () => hero.ensure(), filterRows, () => homeLayout.ensure(), () => myList.ensure(), () => forYou.ensure(), () => debridCloud.ensure(), () => letterboxd.ensure(), updateAllArrows, syncCards, () => librarySort.ensure(), () => surprise.ensure(), () => libraryWatched.ensure(), () => libraryFolders.ensure(), applyWatchedTitles);
    }
    steps.push(() => { nextStep.ensure().catch(() => { /* next sync */ }); });
    // One failing step must never stop the others
    for (const step of steps) {
      try { step(); } catch (err) { log("sync step failed", err); }
    }
  }

  const mo = new MutationObserver((records) => {
    for (const r of records) {
      // Ignore changes we made ourselves
      if (r.target.closest && r.target.closest(".dx-hero, .dx-suggest, .dx-next, .dx-preview, .dx-row-pages, .dxe-airing, .dxe-upnext, .dxe-playhelp, .dxe-placeholder, .dxe-skip, .dxe-trailer, .dx-wide-art, .dx-player-title, .dx-player-flash, .dx-streambar, .dx-stream-empty, .dx-scrub, .dx-enhance-subs, .dx-player-toast, .dxp-nav-btn, .dxp-player-btn, .dxt-panel, .dx-sub2, .dxl-tools, .dxe-theatre, .dx-scores, .dx-reviews-btn, .dx-hide-btn, .dxe-kids-block, .dxe-toast, .dx-ends, .dx-cal-item, .dxe-report, .dxl-empty, .dxw-settings, .dxs-page")) continue;
      if (IN_TV && onlyCardMarks(r)) continue;
      scheduleSync();
      // Library's watched filters hide titles in the same frame Stremio draws them (a whole sync
      // later, the wrong titles were on screen for a moment)
      if (currentRoute() === "library") { try { libraryWatched.ensure(); libraryFolders.ensure(); } catch (_) { /* next sync */ } }
      // Streams get their dx.bi rows before the browser paints, so Stremio's own never show
      if (currentRoute() === "detail" && streamRows.waiting()) {
        try { streamTools.ensure(); streamRows.ensure(); } catch (_) { /* next sync */ }
      }
      // The profile menu gets dx.bi's entries in the frame it opens (a sync later, Stremio's short
      // menu showed first and then grew)
      if (records.some(menuOpened)) { try { navMenu.ensure(); } catch (_) { /* next sync */ } }
      // A page (or a title's details) just went in: dx.bi's parts go in before it's painted, so
      // Stremio's page never shows first and then shifts (Reviews/Hide buttons, Ends at, rows)
      if (records.some(pageAdded)) syncBeforePaint();
      return;
    }
  });
  // (one sync per frame at most; small changes like the player's clock keep the cheap delayed one)
  let paintQueued = false;
  function syncBeforePaint() {
    if (paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(() => {
      paintQueued = false;
      sync();
    });
  }
  // TV: a card's own marks going in or out (IMDb score, New episode, anime name, wide art) change
  // nothing a sync looks at, but each set off another whole sync while Home's cards were decorated
  const CARD_MARKS = /(^|\s)(dx-badge|dxe-new-ep|dx-anime-title|dx-wide-art)(\s|$)/;
  const onlyCardMarks = (r) => [...r.addedNodes, ...r.removedNodes].every((n) => n.nodeType === 1 && CARD_MARKS.test(n.className));
  const pageAdded = (r) => {
    for (const n of r.addedNodes) {
      if (n.nodeType === 1 && n.childElementCount && n.getElementsByTagName("*").length > 40 && !(n.className && /(^|\s)dx/.test(n.className))) return true;
    }
    return false;
  };
  const menuOpened = (r) => {
    for (const n of r.addedNodes) {
      if (n.nodeType === 1 && (/nav-menu/.test(n.className) || n.querySelector('[class*="nav-menu-container"]'))) return true;
    }
    return false;
  };

  const onResize = () => {
    preview.close(true);
    updateAllArrows(true);
  };
  const onOver = (e) => {
    arrowsHover(e);
    preview.onOver(e);
  };
  const onOut = (e) => preview.onOut(e);
  const onHash = () => { document.body.classList.remove("dx-discover-picked"); sharedLists.fromHash(); updateRoute(); scheduleSync(); };

  // Discover selects its first title by itself (for its side panel): it only shows as selected once
  // you've picked one
  function onDiscoverPick(e) {
    if (e.type === "keydown" && e.key !== "Enter") return;
    const t = e.target;
    if (t instanceof Element && t.closest('#app [class*="discover-content"] [class*="meta-item-container"]')) document.body.classList.add("dx-discover-picked");
  }
  const onTitle = new MutationObserver(brandTitle);

