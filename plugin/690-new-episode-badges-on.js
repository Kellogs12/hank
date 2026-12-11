  // ---------------------------------------------------------------------------
  // "New episode" badges on posters of library shows
  // ---------------------------------------------------------------------------

  // Anime catalogs' cover art (Kitsu, MyAnimeList, AniList) rarely has the title on it, and rows
  // show artwork only: the name goes at the bottom of the card
  const ANIME_ID = /^(kitsu|mal|anilist|anidb)[:_]/i;
  function isAnimeCard(card, info) {
    if (ANIME_ID.test(info.id || "")) return true;
    const href = card.closest('[class*="meta-row-container"]')?.querySelector('[class*="header-container"] a[href^="#/discover/"]')?.getAttribute("href");
    return !!href && decodeURIComponent(href.split("/")[3] || "").toLowerCase() === "anime";
  }

  function animeCaption(card, info, poster) {
    const want = settings.animeTitles && !!info && !!info.title
      && !!card.closest('[class*="board-content-"]:not([class*="board-content-container"]), [class*="search-content"]')
      && !card.closest('[class*="continue-watching-row"]') && isAnimeCard(card, info)
      // artwork with ratings printed along its bottom (RPDB, Top Posters…): the strip would hide them
      && !RATED_POSTER.test(info.poster || "") && !RATED_POSTER.test(poster.querySelector("img")?.src || "");
    let cap = poster.querySelector(":scope > .dx-anime-title");
    if (!want) {
      if (cap) cap.remove();
      return;
    }
    if (!cap) {
      cap = document.createElement("div");
      cap.className = "dx-anime-title";
      poster.append(cap);
    }
    if (cap.textContent !== info.title) cap.textContent = info.title;
  }

  function newEpisodeBadge(card, info, poster) {
    const want = settings.newEpisodes && info && info.type === "series" && episodes.isNew(info.id);
    const badge = poster.querySelector(":scope > .dxe-new-ep");
    if (want && !badge) {
      const b = document.createElement("div");
      b.className = "dxe-new-ep";
      b.textContent = t("New episode");
      poster.append(b);
    } else if (!want && badge) {
      badge.remove();
    }
  }

  function communitySync() {
    navMenu.ensure();
    if (currentRoute() === "board") airing.ensure();
    if (currentRoute() === "detail") filler.ensureDetail();
    playback.ensure();
    sleepTimer.ensure();
    stats.ensure();
    scrobble.ensure();
    upNext.ensure();
    if (settings.newEpisodes) episodes.refresh();
  }

