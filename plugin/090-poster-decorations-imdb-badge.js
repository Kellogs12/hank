  // ---------------------------------------------------------------------------
  // Poster decorations: IMDb badge + wide Continue Watching art
  // ---------------------------------------------------------------------------

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        io.unobserve(entry.target);
        decorate(entry.target);
      }
    },
    { rootMargin: "300px 600px" }
  );

  // Home rows whose catalog isn't films or shows (Real-Debrid downloads, YouTube channels, "other")
  const VIDEO_TYPES = new Set(["movie", "series", "anime", "collections", "tv"]);
  const OTHER_TYPES = new Set(["other", "channel", "events"]);
  // Addons can give a catalog any type (Trakt lists, AIOMetadata's "all"), so what's in the row
  // decides. An empty row stays: Stremio only loads a row once it's on screen, so hiding it
  // would keep it empty for ever.
  function isVideoRow(row, type) {
    if (!type || VIDEO_TYPES.has(type.toLowerCase())) return true;
    const cards = row.querySelectorAll('a[href*="/detail/"]');
    if (!cards.length) return !OTHER_TYPES.has(type.toLowerCase());
    return [...cards].some((a) => VIDEO_TYPES.has(decodeURIComponent(a.getAttribute("href").split("/detail/")[1].split("/")[0]).toLowerCase()));
  }
  // Stremio titles rows "Popular - Movie": named the way Netflix would ("Popular Films"). English
  // only (other languages translate the type), and the same text node, so React's own updates still land
  const ROW_TYPE_NAMES = { Movie: "Films", Series: "Series" };
  function rowTitles() {
    // (the title text sits in an inner element on Stremio's current site, straight in the container on
    // the public release dx.bi builds itself)
    for (const box of document.querySelectorAll('#app :is([class*="board-row"], [class*="search-row"]) [class*="header-container"] [class*="title-container"]')) {
      const t = box.querySelector(':scope > [class*="title"]') || box;
      const node = [...t.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim());
      if (!node) continue;
      const m = /^(.+) - (.+)$/.exec(node.nodeValue);
      if (!m) continue;
      const plain = (x) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
      // (a name that already says it, "Public Domain Movies" or "Star Wars Saga - StarWars", keeps just
      // the name; so do channels, whose cards say what they are)
      if (ROW_TYPE_NAMES[m[2]] && /^(popular|top|featured|new|trending)$/i.test(m[1]) && box.closest('[class*="search-row"]')) node.nodeValue = ROW_TYPE_NAMES[m[2]]; // (what was found isn't a chart)
      else if (ROW_TYPE_NAMES[m[2]]) node.nodeValue = /\b(movies?|films?|series|shows?|anime)\b/i.test(m[1]) ? m[1] : `${m[1]} ${ROW_TYPE_NAMES[m[2]]}`;
      else if (m[2] === "TV channel" || (plain(m[2]) && plain(m[1]).includes(plain(m[2])))) node.nodeValue = m[1];
      else continue;
      // (its tooltip too, where it has one)
      if (box.title && box.title !== node.nodeValue) box.title = node.nodeValue;
    }
  }

  function filterRows() {
    if (currentRoute() === "search") rowTitles();
    if (currentRoute() !== "board") return;
    rowTitles();
    for (const row of document.querySelectorAll('[class*="board-content-"]:not([class*="board-content-container"]) > [class*="board-row"]')) {
      const href = row.querySelector('[class*="header-container"] a[href^="#/discover/"]')?.getAttribute("href");
      const type = href ? decodeURIComponent(href.split("/")[3] || "") : "";
      const hide = (settings.videoRowsOnly && !isVideoRow(row, type)) || homeLayout.hides(row);
      if (row.classList.contains("dx-row-off") !== hide) row.classList.toggle("dx-row-off", hide);
    }
    // Top 10: the first catalog row still showing is numbered (Continue Watching and My List aren't rankings)
    // (Customise Home moves rows on screen only, so it is the first by position)
    const shown = settings.topTen ? [...homeLayout.rows()].filter((r) => !r.classList.contains("dx-row-off")) : [];
    const first = homeLayout.active() ? shown.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0] : shown[0];
    for (const row of document.querySelectorAll(".dx-top10")) if (row !== first) row.classList.remove("dx-top10");
    if (first && !first.classList.contains("dx-top10")) first.classList.add("dx-top10");
  }

  function allCards() {
    return document.querySelectorAll('#app [class*="meta-item-container"]');
  }

  function isWideRow(card) {
    return settings.wideContinue && !!card.closest('[class*="continue-watching-row"]');
  }

  function decorate(card) {
    const info = cardInfo(card);
    const poster = card.querySelector('[class*="poster-container"]');
    if (!info || !poster) return;
    // a channel's picture is wide artwork, or just its logo
    const channel = info.type !== "tv" ? "" : /poster-shape-landscape/.test(card.className) ? "art" : "logo";
    const mark = (el, name) => {
      if ((el.dataset[name] || "") === channel) return;
      if (channel) el.dataset[name] = channel;
      else delete el.dataset[name];
    };
    mark(poster, "dxChannel");
    // (the row too: its cards still off screen aren't decorated yet, and would hold the row at a square's height)
    const line = card.closest('[class*="meta-row"]:not([class*="continue-watching-row"]) > [class*="meta-items-container"]');
    if (line) mark(line, "dxChannels");
    crisp.card(card);
    const key = `${info.type}:${info.id}`;
    const known = coreMeta.get(info.type, info.id);

    // Wide art for Continue Watching
    const wantWide = isWideRow(card);
    let wide = poster.querySelector(":scope > .dx-wide-art");
    if (wantWide) {
      const generation = metadataSource.generation;
      const wideKey = `${generation}:${key}`;
      if (!wide || wide.dataset.key !== wideKey) {
        if (wide) wide.remove();
        wide = document.createElement("div");
        wide.className = "dx-wide-art";
        wide.dataset.key = wideKey;
        const target = wide;
        const posterUrl = artworkUrl(info.poster);
        const fallback = posterUrl ? `url('${posterUrl}')` : "none";
        const useFallback = (meta) => {
          target.classList.add("is-fallback");
          target.innerHTML =
            (posterUrl ? `<div class="dx-wide-blur" style="background-image:${fallback}"></div><img class="dx-wide-thumb" alt="" src="${esc(posterUrl)}">` : "") +
            `<div class="dx-wide-name">${esc(meta?.name || info.title)}</div>`;
        };
        const paint = (meta) => {
          if (generation !== metadataSource.generation) return;
          const bg = artFor(meta, info.id, "background");
          const logoUrl = artFor(meta, info.id, "logo");
          if (!bg) { useFallback(meta); return; }
          preload(bg).then((ok) => {
            if (!target.isConnected || generation !== metadataSource.generation) return;
            if (!ok) { useFallback(meta); return; }
            target.classList.remove("is-fallback");
            const title = meta?.name || info.title;
            target.style.backgroundImage = `url('${bg}')`;
            target.innerHTML = logoUrl ? `<img class="dx-wide-logo" alt="" src="${esc(logoUrl)}">` : `<div class="dx-wide-name">${esc(title)}</div>`;
            target.querySelector(".dx-wide-logo")?.addEventListener("error", (ev) => {
              ev.target.replaceWith(Object.assign(document.createElement("div"), { className: "dx-wide-name", textContent: title }));
            }, { once: true });
          });
        };
        if (known || isImdb(info.id)) paint(known);
        if (!known || metadataSource.addons.some((a) => !metadataSource.isDefault(a) && addonServes(a.manifest, "meta", info.type, info.id))) getInfo(info.type, info.id).then(paint);
        poster.prepend(wide);
        // the row's landscape layout keys off this (see syncCards)
        const row = card.closest('[class*="continue-watching-row"]');
        if (row && !row.hasAttribute("data-dx-wide-row")) row.setAttribute("data-dx-wide-row", "");
      }
    } else if (wide) {
      wide.remove();
    }

    newEpisodeBadge(card, info, poster);
    animeCaption(card, info, poster);

    // IMDb rating badge (posters only, and never on artwork that already shows a rating)
    let badge = poster.querySelector(":scope > .dx-badge");
    if (!settings.ratings || wantWide || RATED_POSTER.test(info.poster)) {
      if (badge) badge.remove();
      return;
    }
    if (badge && badge.dataset.key === key) return;
    if (badge) badge.remove();
    const place = (score) => {
      const current = cardInfo(card);
      // (switched off while the score was on its way)
      if (!score || !settings.ratings || !current || `${current.type}:${current.id}` !== key) return;
      if (poster.querySelector(":scope > .dx-badge")) return;
      const b = document.createElement("div");
      b.className = score.label === "IMDb" ? "dx-badge" : "dx-badge is-anime";
      b.dataset.key = key;
      b.innerHTML = `<i>${esc(score.label)}</i>${score.value.toFixed(1)}`;
      poster.append(b);
    };
    if (scoreOf(known)) place(scoreOf(known));
    else getInfo(info.type, info.id, null, true).then((meta) => place(scoreOf(meta))); // no addon fetch per card for a badge
  }

  // A series opens on its episodes. Stremio's Continue Watching cards go straight to the last episode's
  // stream list instead. (Its play and remove buttons keep Stremio's native behavior.)
  function seriesOpensOnEpisodes(card, link = card.querySelector('a[class*="meta-item-link"]')) {
    const m = link && /^#\/detail\/series\/([^/?]+)\/[^/?]/.exec(link.getAttribute("href") || "");
    if (!m) return;
    link.setAttribute("href", `#/detail/series/${m[1]}`);
    link.setAttribute("data-dx-episodes", "");
  }

  // Stremio navigates from its own copy of the link, so the click has to be caught before it
  const onCardOpen = (e) => {
    const link = e.target.closest && e.target.closest("a[data-dx-episodes]");
    if (!link || e.target.closest('[class*="play-icon"], [class*="dismiss-icon-layer"]')) return;
    e.preventDefault();
    e.stopPropagation();
    navigate(link.getAttribute("href").slice(1));
  };

  function syncCards() {
    coreMeta.refresh();
    // Plain marker attributes instead of CSS :has(): a :has() that looks inside rows makes the
    // browser re-check the whole page on every change there (hover cards, trailers, progress)
    const markWatched = settings.watchedTitles !== "show";
    for (const row of document.querySelectorAll('#app [class*="continue-watching-row"]')) {
      const wide = !!row.querySelector(".dx-wide-art");
      if (wide !== row.hasAttribute("data-dx-wide-row")) row.toggleAttribute("data-dx-wide-row", wide);
    }
    // Switched off: every badge goes at once (titles out of view were only redone when scrolled to)
    if (!settings.ratings) document.querySelectorAll('#app [class*="poster-container"] > .dx-badge').forEach((b) => b.remove());
    if (!settings.newEpisodes) document.querySelectorAll("#app .dxe-new-ep").forEach((b) => b.remove());
    if (!settings.animeTitles) document.querySelectorAll("#app .dx-anime-title").forEach((b) => b.remove());
    const marks = `${settings.ratings}|${settings.newEpisodes}|${settings.animeTitles}|${episodes.version}|${metadataSource.generation}`;
    // Every card on every sync, so each is looked into as little as can be: one look for its link,
    // one for its row (cardInfo's title and poster aren't needed here: this halves a Home sync's lookups)
    for (const card of allCards()) {
      const link = card.querySelector('a[class*="meta-item-link"]');
      seriesOpensOnEpisodes(card, link);
      const inContinue = !!card.closest('[class*="continue-watching-row"]');
      if (markWatched) {
        // Continue Watching is never dimmed or hidden
        const watched = !inContinue && !!card.querySelector('[class*="watched-icon-layer"]');
        if (watched !== card.hasAttribute("data-dx-watched")) card.toggleAttribute("data-dx-watched", watched);
      }
      const info = parseDetailHref((link || card.querySelector("a[href]"))?.getAttribute("href")); // (as cardInfo finds it)
      restrict.card(card, info);
      const key = info ? `${info.type}:${info.id}` : "";
      const wide = String(settings.wideContinue && inContinue); // (isWideRow)
      if (card.dataset.dxKey === key && card.dataset.dxWide === wide && card.dataset.dxRatings === marks) continue;
      card.dataset.dxKey = key;
      card.dataset.dxWide = wide;
      card.dataset.dxRatings = marks;
      if (IN_TV) {
        decorateLater.add(card);
        continue;
      }
      io.unobserve(card);
      io.observe(card);
    }
    restrict.rows();
  }

  // TV: cards are decorated a few at a time while the stick is idle, top rows first. Watching each
  // one come into view instead cost every frame about 9 ms (two checks of nearly 200 cards).
  const decorateLater = {
    queue: new Set(),
    timer: null,

    add(card) {
      this.queue.add(card);
      if (!this.timer) this.timer = setTimeout(() => this.run(), 50);
    },

    run() {
      this.timer = null;
      let n = 0;
      for (const card of this.queue) {
        this.queue.delete(card);
        if (card.isConnected) decorate(card);
        if (++n === 12) break;
      }
      if (this.queue.size) this.timer = (window.requestIdleCallback || setTimeout)(() => this.run(), { timeout: 300 });
    },
  };

