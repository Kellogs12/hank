  // ---------------------------------------------------------------------------
  // Device clock: times on screen follow the clock the device itself shows. Chromium's built-in
  // time zone rules go stale when a place changes its own (British Columbia kept summer time from
  // November 2026 and dx.bi showed an hour behind the Mac's clock), so the app and the TV app pass
  // the system's own offset from UTC. Stremio Enhanced has no way to ask: browser time there.
  // ---------------------------------------------------------------------------

  const deviceClock = {
    offset: null, // minutes ahead of UTC, from the system
    checked: 0,
    pending: null,

    refresh() {
      if (this.pending) return this.pending;
      this.checked = Date.now();
      this.pending = (async () => {
        let v = null;
        try {
          if (window.__dxbiTv && typeof window.__dxbiTv.utcOffset === "function") v = window.__dxbiTv.utcOffset();
          else if (IN_APP && window.StremioEnhancedAPI && typeof window.StremioEnhancedAPI.deviceUtcOffset === "function") v = await window.StremioEnhancedAPI.deviceUtcOffset();
        } catch (_) { /* older app: browser time */ }
        this.offset = typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 18 * 60 ? v : null;
        this.pending = null;
      })();
      return this.pending;
    },

    // The device's offset for this moment, when it disagrees with the browser's; else null
    shift(date) {
      if (Date.now() - this.checked > 60000) this.refresh(); // clocks change at DST and when you travel
      const browser = -date.getTimezoneOffset();
      return this.offset === null || this.offset === browser ? null : this.offset;
    },

    // A date whose UTC fields read as the device's wall clock
    wall(date) {
      const off = this.shift(date);
      const d = new Date(date.getTime() + (off === null ? -date.getTimezoneOffset() : off) * 60000);
      return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), day: d.getUTCDay(), utc: d };
    },

    time(date, opts) {
      const off = this.shift(date);
      if (off === null) return date.toLocaleTimeString(undefined, opts);
      return new Date(date.getTime() + off * 60000).toLocaleTimeString(undefined, { ...opts, timeZone: "UTC" });
    },
  };
  deviceClock.refresh();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) deviceClock.refresh(); });

  function whenText(at) {
    const d = new Date(at);
    const a = deviceClock.wall(d), b = deviceClock.wall(new Date(Date.now()));
    const days = Math.round((Date.UTC(a.y, a.m, a.d) - Date.UTC(b.y, b.m, b.d)) / 86400000);
    const dayName = days === 0 ? t("Today") : days === 1 ? t("Tomorrow") : days === -1 ? t("Yesterday") : a.utc.toLocaleDateString(undefined, { weekday: "long", timeZone: "UTC" });
    // dates without a real time come through as midnight UTC: show the day only
    const hasTime = !(d.getUTCHours() === 0 && d.getUTCMinutes() === 0);
    return hasTime ? `${dayName} ${deviceClock.time(d, { hour: "2-digit", minute: "2-digit" })}` : dayName;
  }

  function countdownText(at) {
    const ms = at - Date.now();
    if (ms <= 0) return t("Out now");
    const h = Math.floor(ms / 3600000);
    if (h >= 48) return t("in {n} days", { n: Math.round(h / 24) });
    if (h >= 1) return t("in {h}h {m}m", { h, m: Math.floor((ms % 3600000) / 60000) });
    return t("in {m}m", { m: Math.max(1, Math.floor(ms / 60000)) });
  }

  // Stremio's Calendar only gets episodes from Cinemeta, which knows shows by their IMDb id: shows
  // in your library under another id (from the TMDB addon's rows, Kitsu's anime…) never appeared, and
  // a library full of them left the Calendar empty. dx.bi puts their episodes in the month too.
  const calendarFill = {
    month: "",

    async ensure() {
      const grid = currentRoute() === "calendar" ? document.querySelector('#app [class*="calendar"] [class*="grid"]') : null;
      if (!grid) return;
      const { getState } = core();
      if (!getState) return;
      let state;
      try { state = await getState("calendar"); } catch (_) { return; }
      const sel = state && state.selected;
      if (!sel || !sel.year || !sel.month) return;
      const month = `${sel.year}-${sel.month}`;
      if (month !== this.month) {
        document.querySelectorAll(".dx-cal-item").forEach((n) => n.remove());
        this.month = month;
      }
      // the shows Stremio already has this month (by name: the same show can have several ids)
      const norm = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
      const shown = new Set((state.items || []).flatMap((d) => (d.items || []).map((i) => norm(i.name))));
      episodes.refresh(true);
      const cells = new Map();
      for (const cell of grid.querySelectorAll('[class*="cell-"]')) {
        const day = parseInt(cell.querySelector('[class*="day-"]')?.textContent || "", 10);
        const items = cell.querySelector('[class*="items-"]');
        if (day && items) cells.set(day, items);
      }
      // Stremio's own look for the posters, when there's one on the page to copy
      const sample = grid.querySelector('a[class*="item-"]:not(.dx-cal-item)');
      const itemClass = sample ? sample.className : "";
      const posterClass = sample && sample.querySelector("img") ? sample.querySelector("img").className : "";
      for (const [id, e] of episodes.index) {
        if (/^tt\d+$/.test(id) || shown.has(norm(e.name)) || !e.all) continue;
        for (const ep of e.all) {
          const d = new Date(ep.t);
          if (d.getFullYear() !== sel.year || d.getMonth() + 1 !== sel.month) continue;
          const items = cells.get(d.getDate());
          const key = `${id}|${ep.id}`;
          if (!items || items.querySelector(`[data-dx-cal="${CSS.escape(key)}"]`)) continue;
          const a = document.createElement("a");
          a.className = `${itemClass} dx-cal-item`.trim();
          a.dataset.dxCal = key;
          a.tabIndex = -1;
          a.href = `#/detail/series/${encodeURIComponent(id)}/${encodeURIComponent(ep.id)}`;
          a.title = `${e.name || ""} · S${ep.s} E${ep.e}`;
          a.innerHTML = `<img class="${esc(posterClass || "dx-cal-poster")}" alt="${esc(e.name || "")}" loading="lazy" src="${esc(e.poster || "")}">`;
          items.append(a);
        }
      }
    },
  };

  // "Ends at 9:42 PM" on a film's page and hover card: when it would finish if you started now (or
  // carried on from where you stopped)
  function runtimeMinutes(runtime) {
    const t = String(runtime || "");
    const h = /(\d+)\s*h/i.exec(t), m = /(\d+)\s*m/i.exec(t);
    if (h || m) return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0);
    const n = parseInt(t.replace(/[^\d]/g, ""), 10);
    return n > 0 && n < 1000 ? n : 0;
  }

  function endsAtText(minutesLeft) {
    if (!(minutesLeft > 0)) return "";
    const end = new Date(Date.now() + minutesLeft * 60000);
    return t("Ends at {time}", { time: deviceClock.time(end, { hour: "numeric", minute: "2-digit" }) });
  }

  const endsAt = {
    async ensure() {
      const box = currentRoute() === "detail" ? dpage.hero() : null;
      const info = box && dpage.facts(box);
      const t = info && restrict.titleOnScreen();
      if (!t || t.type !== "movie") {
        document.querySelectorAll(".dx-ends").forEach((n) => n.remove());
        return;
      }
      let left = 0;
      try {
        const s = await core().getState("meta_details");
        const meta = s && s.metaItem && s.metaItem.content && s.metaItem.content.type === "Ready" ? s.metaItem.content.content : null;
        if (!meta || meta.id !== t.id) return;
        left = runtimeMinutes(meta.runtime);
        // part watched: what's left of it
        const st = s.libraryItem && s.libraryItem.state;
        if (st && st.timeOffset > 0 && st.duration > st.timeOffset) left = Math.ceil((st.duration - st.timeOffset) / 60000);
      } catch (_) { return; }
      const text = endsAtText(left);
      let chip = info.querySelector(":scope > .dx-ends");
      if (!text) { if (chip) chip.remove(); return; }
      if (!chip) {
        ensureExtrasStyle();
        chip = document.createElement("div");
        chip.className = "dx-ends";
        info.append(chip);
      }
      if (chip.textContent !== text) chip.textContent = text;
    },
  };

  // "Airing this week" row on Home
  const airing = {
    el: null,
    builtFor: -1,

    ensure() {
      const host = hero.host();
      if (!settings.airingRow || !host || currentRoute() !== "board") {
        if (!settings.airingRow) this.remove();
        return;
      }
      episodes.refresh();
      // One card per show: its next episode (or the one just out), with a count of the rest this week.
      // The same show can sit in the library under several ids (Cinemeta, TMDB, Kitsu): keep one.
      const byShow = new Map();
      for (const [id, e] of episodes.index) {
        const eps = e.upcoming || [];
        if (!eps.length) continue;
        const ep = eps[0];
        const key = String(e.name || id).toLowerCase().replace(/[^a-z0-9]+/g, "");
        const prev = byShow.get(key);
        if (!prev || ep.t < prev.ep.t) byShow.set(key, { id, e, ep, more: eps.length - 1 });
      }
      const items = [...byShow.values()].sort((a, b) => a.ep.t - b.ep.t);
      if (!items.length) {
        this.remove();
        return;
      }
      if (!this.el || this.builtFor !== `${episodes.version}|${reminders.version}|${viewers.current().id}`) this.build(items.slice(0, 12));
      // after the billboard, before the first row
      const heroEl = host.querySelector(":scope > .dx-hero");
      if (heroEl) {
        if (heroEl.nextElementSibling !== this.el) heroEl.after(this.el);
      } else if (host.firstElementChild !== this.el) {
        host.prepend(this.el);
      }
      // keep the countdowns fresh
      this.el.querySelectorAll("[data-t]").forEach((n) => {
        const text = countdownText(+n.dataset.t);
        if (n.textContent !== text) n.textContent = text;
      });
    },

    build(items) {
      ensureExtrasStyle();
      const el = this.el || document.createElement("section");
      el.className = "dxe-airing";
      el.innerHTML = `
        <div class="dxe-airing-head"><h2>${esc(t("Airing this week"))}</h2><span>${esc(t("New episodes of shows in your library"))}</span></div>
        <div class="dxe-airing-track">${items.map(({ id, e, ep, more }) => {
          const out = ep.t <= Date.now();
          const backdrop = e.background || (/^tt/.test(id) ? art.backgroundMedium(id) : e.poster || "");
          // episode stills only exist once an episode is out; the backdrop sits underneath either way
          // (artworkUrl: http(s) only, with its quotes encoded. An escaped quote alone is a quote again
          // once the style attribute is read, and would end the url)
          const layers = [out && artworkUrl(ep.th), artworkUrl(backdrop)].filter(Boolean).map((u) => `url('${esc(u)}')`).join(", ");
          const title = ep.n && !/^episode\s*\d+$/i.test(ep.n) ? ep.n : "";
          return `
          <button class="dxe-air${out ? " is-out" : ""}" data-href="/detail/series/${encodeURIComponent(id)}">
            <span class="dxe-air-art" style="background-image:${layers || "none"}"></span>
            ${out ? `<span class="dxe-air-badge">${esc(t("NEW"))}</span>` : ""}
            ${reminders.has(id) ? `<span class="dxe-air-bell" role="img" aria-label="${esc(t("Reminder on"))}" title="${esc(t("You'll be told when it's out"))}">${ICONS.bell}</span>` : ""}
            <span class="dxe-air-text">
              <b>${esc(e.name || "")}</b>
              <span>S${esc(ep.s)} · E${esc(ep.e)}${title ? ` · ${esc(title)}` : ""}${more > 0 ? ` · ${esc(t("+{n} more", { n: more }))}` : ""}</span>
              <em>${esc(whenText(ep.t))} · <i data-t="${ep.t}">${esc(countdownText(ep.t))}</i></em>
            </span>
          </button>`;
        }).join("")}</div>`;
      if (!el.dataset.wired) {
        el.dataset.wired = "1";
        el.addEventListener("click", (ev) => {
          const go = ev.target.closest("[data-href]");
          if (go) navigate(go.dataset.href);
        });
      }
      this.el = el;
      this.builtFor = `${episodes.version}|${reminders.version}|${viewers.current().id}`;
    },

    remove() {
      if (this.el) this.el.remove();
      this.el = null;
      this.builtFor = -1;
    },
  };

