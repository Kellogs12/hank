  // ---------------------------------------------------------------------------
  // Metadata from the user's own addons (via Stremio's core state), so previews, ratings and
  // My List work for every catalog — TMDB, anime, streaming catalogs — not just Cinemeta.
  // ---------------------------------------------------------------------------

  const coreMeta = {
    map: new Map(),
    at: 0,
    loading: null,
    MODELS: ["board", "discover", "search", "library", "continue_watching_preview"],

    refresh(force) {
      metadataSource.refresh();
      const { getState } = core();
      if (!getState) return Promise.resolve();
      if (!force && Date.now() - this.at < 4000) return this.loading || Promise.resolve();
      this.at = Date.now();
      const generation = metadataSource.generation;
      this.loading = (async () => {
        for (const model of this.MODELS) {
          try {
            const state = await getState(model);
            if (generation !== metadataSource.generation) return;
            this.collect(state, 0);
          } catch (_) { /* model not loaded yet */ }
        }
      })();
      return this.loading;
    },

    // Walk a state tree and remember anything that looks like a title
    collect(node, depth) {
      if (!node || typeof node !== "object" || depth > 7) return;
      if (Array.isArray(node)) {
        for (const item of node) this.collect(item, depth + 1);
        return;
      }
      const id = node.id || node._id;
      if (typeof id === "string" && typeof node.type === "string" && typeof node.name === "string" && ("poster" in node || "posterShape" in node)) {
        this.remember(id, node);
        return;
      }
      for (const value of Object.values(node)) {
        if (value && typeof value === "object") this.collect(value, depth + 1);
      }
    },

    remember(id, item) {
      const links = Array.isArray(item.links) ? item.links : [];
      const imdbLink = links.find((l) => l && l.category === "imdb");
      const imdbFromUrl = imdbLink && /tt\d+/.exec(imdbLink.url || "");
      // The Kitsu addon puts its own score in the "imdb" link (pointing at kitsu.io): label it as Kitsu
      const kitsuScored = imdbLink && /kitsu\./i.test(imdbLink.url || "");
      const rating = imdbLink && !kitsuScored && parseFloat(imdbLink.name);
      const kitsu = kitsuScored && parseFloat(imdbLink.name);
      const genres = links.filter((l) => l && l.category === "Genres").map((l) => l.name).slice(0, 4);
      const key = `${item.type}:${id}`;
      const prev = this.map.get(key) || {};
      this.map.set(key, {
        name: item.name || prev.name,
        description: item.description || prev.description || "",
        releaseInfo: item.releaseInfo || prev.releaseInfo || "",
        runtime: item.runtime || prev.runtime || "",
        genres: genres.length ? genres : prev.genres || [],
        imdbRating: rating || prev.imdbRating || null,
        score: kitsu ? { label: "Kitsu", value: kitsu } : prev.score || null,
        imdbId: isImdb(id) ? id : (imdbFromUrl ? imdbFromUrl[0] : prev.imdbId || null),
        background: item.background || prev.background || null,
        logo: item.logo || prev.logo || null,
        poster: item.poster || prev.poster || null,
        inLibrary: typeof item.inLibrary === "boolean" ? item.inLibrary : prev.inLibrary,
      });
    },

    get(type, id) {
      return this.map.get(`${type}:${id}`) || null;
    },
  };

  // Posters that already print a rating on the artwork — don't add a second one
  const RATED_POSTER = /ratingposterdb|\/rpdb\/|top-?posters|toppostersapi|easyratings|ratings?[-_]?posters?/i;

  // Everything we know about a title: the addon's own data first, Cinemeta fills the gaps
  async function getInfo(type, id, catalogMeta, scoreOnly) {
    await metadataSource.refresh();
    const generation = metadataSource.generation;
    await coreMeta.refresh();
    const fromAddon = coreMeta.get(type, id);
    let imdbId = isImdb(id) ? id : fromAddon && fromAddon.imdbId;
    let info = fromAddon ? { ...fromAddon } : {};
    if (catalogMeta) {
      info = mergeMetadata(info, slimMeta(catalogMeta));
      info.logo = catalogMeta.logo || null;
    }
    const configured = scoreOnly ? null : await addonMeta(type, id, false);
    if (configured) {
      info = mergeMetadata(info, slimMeta(configured));
      info.logo = configured.logo || null;
      const externalId = configured.imdb_id || configured.id;
      if (!imdbId && isImdb(externalId)) imdbId = externalId;
    }
    if (generation !== metadataSource.generation) return {};
    info._configuredMeta = !!configured;
    const missing = !info.imdbRating || !(info.genres && info.genres.length) || !info.releaseInfo;
    if (imdbId && missing) {
      const cinemeta = await getMeta(type, imdbId);
      if (cinemeta) {
        for (const [k, v] of Object.entries(cinemeta)) {
          if (k === "logo" && (configured || catalogMeta)) continue;
          const have = info[k];
          if (have === undefined || have === null || have === "" || (Array.isArray(have) && !have.length)) info[k] = v;
        }
      }
    }
    info.imdbId = imdbId || null;
    info.background = artworkUrl(info.background);
    info.logo = artworkUrl(info.logo);
    if (!info.imdbRating && !info.score && animeScore.parse(id)) info.score = await animeScore.get(id);
    if (generation !== metadataSource.generation) return {};
    return info;
  }

  // The rating to show for a title: IMDb when known, otherwise an anime score
  function scoreOf(info) {
    if (!info) return null;
    const imdb = parseFloat(info.imdbRating);
    if (imdb) return { label: "IMDb", value: imdb };
    return info.score && info.score.value ? info.score : null;
  }

  // Artwork for a title: addon-provided first, then MetaHub via its IMDb id
  function artFor(info, id, kind) {
    const imdbId = isImdb(id) ? id : info && info.imdbId;
    if (kind === "background") return artworkUrl(info && info.background) || (imdbId ? art.backgroundMedium(imdbId) : null);
    if (kind === "logo") return artworkUrl(info && info.logo) || (imdbId && metadataSource.englishArtFits(info?._configuredMeta) ? art.logo(imdbId) : null);
    return null;
  }

