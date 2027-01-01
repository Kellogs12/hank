  // ---------------------------------------------------------------------------
  // Live TV (profile menu): the channels in your addons' "tv" catalogs, with what's on now and
  // next when their metadata says. A channel opens on its Stremio page, as from Discover.
  // ---------------------------------------------------------------------------
  const liveTv = {
    el: null,

    open() {
      ensureExtrasStyle();
      this.close();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      el.innerHTML = `<div class="dxe-sheet is-wide dxtv-sheet" role="dialog" aria-label="${esc(t("Live TV"))}">
        <div class="dxe-head"><b>${esc(t("Live TV"))}<small>${esc(t("Channels from your addons"))}</small></b><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button></div>
        <div class="dxtv-body"><p class="dxe-empty">${esc(t("Loading channels…"))}</p></div></div>`;
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") this.close();
      });
      el.addEventListener("click", (e) => {
        const ch = e.target.closest("[data-ch]");
        if (e.target === el || e.target.closest("[data-act=close]")) this.close();
        else if (e.target.closest("[data-act=again]")) this.open();
        else if (e.target.closest("[data-act=addons]")) { this.close(); location.hash = "#/addons"; }
        else if (ch) {
          this.close();
          location.hash = `#/detail/tv/${encodeURIComponent(ch.dataset.ch)}`;
        }
      });
      document.body.append(el);
      this.el = el;
      this.load(el).catch(() => {
        if (this.el === el) this.nothing(el, t("Couldn't load the channels. Try again in a moment."), "again");
      });
    },

    // Why there are no channels, and what to do about it (the remote goes to it)
    nothing(el, text, act) {
      el.querySelector(".dxtv-body").innerHTML = `<p class="dxe-empty">${esc(text)}</p><div class="dxe-next"><button class="dxe-btn is-primary" data-act="${act}">${esc(t(act === "again" ? "Try again" : "Find addons"))}</button></div>`;
      if (IN_TV) el.querySelector(".dxe-next button").focus({ preventScroll: true });
    },

    close() {
      if (this.el) this.el.remove();
      this.el = null;
    },

    async load(el) {
      await metadataSource.refresh();
      const lists = [];
      for (const addon of metadataSource.addons) {
        for (const c of Array.isArray(addon.manifest.catalogs) ? addon.manifest.catalogs : []) {
          if (!c || c.type !== "tv" || (Array.isArray(c.extra) ? c.extra : []).some((x) => x && x.isRequired)) continue;
          const url = metadataSource.url(addon, "catalog", "tv", c.id);
          if (url) lists.push({ addon, url, name: [addon.manifest.name, c.name].filter(Boolean).join(" · ") });
        }
      }
      const body = el.querySelector(".dxtv-body");
      if (!lists.length) {
        this.nothing(el, t("None of your addons has TV channels."), "addons");
        return;
      }
      await Promise.all(lists.map(async (l) => {
        const j = await fetch(l.url, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        l.metas = (Array.isArray(j && j.metas) ? j.metas : []).filter((m) => m && typeof m.id === "string" && typeof m.name === "string").slice(0, 200);
      }));
      if (this.el !== el) return;
      const found = lists.filter((l) => l.metas.length);
      if (!found.length) {
        this.nothing(el, t("Your TV addons have no channels right now."), "again");
        return;
      }
      body.innerHTML = found.map((l) => `<div class="dxe-section"><div class="dxe-label">${esc(l.name)}</div><div class="dxtv-grid">${l.metas.map((m) => {
        const img = [m.logo, m.poster].find((u) => typeof u === "string" && /^https:\/\//.test(u));
        return `<button class="dxtv-ch" data-ch="${esc(m.id)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : "<i></i>"}<b>${esc(m.name)}</b><span class="dxtv-on">${this.lines(tvNowNext(m))}</span></button>`;
      }).join("")}</div></div>`).join("");
      // Catalogs often list channels without their schedule: ask the channel's own addon, a few
      // at a time. shortcut: the first 60 channels only, enough for a screen or two; fetch the rest
      // as they scroll into view if people keep big channel lists
      const todo = [];
      for (const l of found) for (const m of l.metas) {
        const known = tvNowNext(m);
        if (!known.now && !known.next && addonServes(l.addon.manifest, "meta", "tv", m.id)) todo.push({ addon: l.addon, m });
      }
      const queue = todo.slice(0, 60);
      const worker = async () => {
        for (let job; (job = queue.shift()) && this.el === el;) {
          const url = metadataSource.url(job.addon, "meta", "tv", job.m.id);
          const j = url ? await fetch(url, { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
          const html = j && j.meta ? this.lines(tvNowNext(j.meta)) : "";
          const spot = html && [...el.querySelectorAll(".dxtv-ch")].find((b) => b.dataset.ch === job.m.id);
          if (spot) spot.querySelector(".dxtv-on").innerHTML = html;
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    },

    // "Now" and "Next" as two short lines; nothing when the channel doesn't say
    lines({ now, next }) {
      const time = (at) => (at ? `${new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ` : "");
      return [now && `<em>${esc(t("Now"))}</em> ${esc(now.title)}`, next && `<em>${esc(t("Next"))}</em> ${esc(time(next.at))}${esc(next.title)}`].filter(Boolean).join("<br>");
    },
  };

