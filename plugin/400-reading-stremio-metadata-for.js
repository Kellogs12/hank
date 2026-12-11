  // ---------------------------------------------------------------------------
  // Reading Stremio metadata for the pause info and the Live TV guide. Plain functions of the
  // meta, so tools/xray-livetv-test.mjs can run them on their own.
  // ---------------------------------------------------------------------------

  // Whole sentences up to `max` characters, so it reads at a glance over the video
  function shortSynopsis(text, max = 320) {
    const s = String(text || "").replace(/\s+/g, " ").trim();
    if (s.length <= max) return s;
    const cut = s.slice(0, max);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    return end > max / 2 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
  }

  // What the pause info shows, from the player's meta (Stremio's core turns an addon's cast,
  // imdbRating and so on into `links`) and the id of the video playing (an episode's own id)
  function pauseDetails(meta, videoId) {
    if (!meta || typeof meta !== "object" || typeof meta.name !== "string") return null;
    const num = (x) => (x === null || x === undefined || x === "" || !Number.isFinite(+x) ? null : +x);
    const video = (Array.isArray(meta.videos) ? meta.videos : []).find((v) => v && v.id === videoId && v.id !== meta.id) || null;
    const links = Array.isArray(meta.links) ? meta.links : [];
    const imdbLink = links.find((l) => l && l.category === "imdb");
    // (the Kitsu addon puts its own score in the "imdb" link: not an IMDb rating)
    const rating = imdbLink && !/kitsu\./i.test(imdbLink.url || "") ? parseFloat(imdbLink.name) : parseFloat(meta.imdbRating);
    const https = (u) => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);
    // Some metadata addons send app_extras.cast, with characters and photos; otherwise the names
    const extras = meta.app_extras && Array.isArray(meta.app_extras.cast) ? meta.app_extras.cast : [];
    let cast = extras.filter((p) => p && typeof p.name === "string").map((p) => ({ name: p.name.trim(), role: String(p.character || "").trim(), photo: https(p.photo) }));
    if (!cast.length) {
      const named = links.filter((l) => l && l.category === "Cast" && typeof l.name === "string").map((l) => l.name);
      cast = (named.length ? named : Array.isArray(meta.cast) ? meta.cast.filter((n) => typeof n === "string") : []).map((name) => ({ name: name.trim(), role: "", photo: null }));
    }
    const imdb = [meta.imdb_id, meta.id, imdbLink && (/tt\d+/.exec(imdbLink.url || "") || [])[0]].find((x) => /^tt\d+$/.test(x || "")) || null;
    return {
      title: meta.name.trim(),
      type: meta.type,
      imdb,
      episode: video ? { season: num(video.season), number: num(video.episode ?? video.number), name: String(video.title || video.name || "").trim() } : null,
      year: String(meta.releaseInfo || meta.year || "").trim(),
      runtime: String((video && video.runtime) || meta.runtime || "").trim(),
      rating: Number.isFinite(rating) && rating > 0 ? rating : null,
      synopsis: shortSynopsis((video && (video.overview || video.description)) || meta.description),
      cast: cast.filter((p) => p.name).slice(0, 8),
    };
  }

  // A TV channel's "now" and "next": from `videos` with `released` start times (a schedule), or
  // from the lines EPG addons write in the description ("NOW: …", "Next: …", a list under
  // "Upcoming"). { now, next }, each { title, at } (at: the start time, or null) or null.
  function tvNowNext(meta, now = Date.now()) {
    const clean = (x) => String(x || "").replace(/\s+/g, " ").trim().slice(0, 100);
    const shows = (Array.isArray(meta && meta.videos) ? meta.videos : [])
      .map((v) => ({ title: clean(v && (v.title || v.name)), at: Date.parse(v && v.released) }))
      .filter((v) => v.title && Number.isFinite(v.at))
      .sort((a, b) => a.at - b.at);
    if (shows.length) {
      const i = shows.findIndex((v) => v.at > now);
      const current = i === -1 ? shows[shows.length - 1] : shows[i - 1];
      // shortcut: nothing after it in the schedule, so the last show counts as on only for 3 hours
      // after it starts; a schedule with end times would say for sure
      const on = current && (i !== -1 || now - current.at < 3 * 3600e3) ? current : null;
      return { now: on, next: i === -1 ? null : shows[i] };
    }
    const text = String((meta && meta.description) || "");
    const line = (re) => clean((re.exec(text) || [])[1]);
    const onNow = line(/^[^\p{L}\d\n]*(?:now|on now|live now|now playing)\s*[:\-–]\s*(.+)$/imu);
    const next = line(/^[^\p{L}\d\n]*(?:next|up next|later)\s*[:\-–]\s*(.+)$/imu) || line(/upcoming\s*:?[^\n]*\n\s*(\S.*)/i);
    return { now: onNow ? { title: onNow, at: null } : null, next: next ? { title: next, at: null } : null };
  }

