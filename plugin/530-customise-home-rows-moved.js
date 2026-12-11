  // ---------------------------------------------------------------------------
  // Customise Home: rows moved, hidden and renamed for this viewer, whichever addon they're from.
  // Rows belong to Stremio's page, so they're only moved on screen (CSS order), never in the page.
  // ---------------------------------------------------------------------------
  const homeLayout = {
    el: null,
    catalogs: [],
    byLink: new Map(), // a row's See All link → its key (the link can hold debrid keys: never kept or shown)
    readFor: -1,

    storeKey: () => `homeLayout:${viewers.current().id}`,
    data() {
      return { order: [], hidden: [], names: {}, ...(store.get(this.storeKey(), null) || {}) };
    },
    save(data) {
      const empty = !data.order.length && !data.hidden.length && !Object.keys(data.names).length;
      store.set(this.storeKey(), empty ? null : data);
      this.apply();
      filterRows();
    },
    active() {
      return !!store.get(this.storeKey(), null);
    },

    key: (c) => `${(c.addon && c.addon.manifest && c.addon.manifest.id) || ""}/${c.type}/${c.id}`,
    rows: () => document.querySelectorAll('[class*="board-content-"]:not([class*="board-content-container"]) > [class*="board-row"]:not(.dxe-mylist):not([class*="continue-watching-row"])'),
    link: (row) => (row.querySelector('[class*="header-container"] a[href^="#/discover/"]')?.getAttribute("href") || "").replace(/\?$/, ""),
    hides(row) {
      return this.active() && this.data().hidden.includes(this.byLink.get(this.link(row)));
    },

    // Which row is which comes from Stremio's list of catalogs
    async read() {
      const { getState } = core();
      const board = getState ? await getState("board") : null;
      // (every row Home shows: other types too, unless "video rows only" hides them. Rows from addons
      // with their own types couldn't be moved or renamed)
      this.catalogs = board && Array.isArray(board.catalogs) ? board.catalogs.filter((c) => c && (!settings.videoRowsOnly || VIDEO_TYPES.has(String(c.type).toLowerCase()))) : [];
      this.byLink = new Map(this.catalogs.filter((c) => c.deepLinks && c.deepLinks.discover).map((c) => [c.deepLinks.discover.replace(/\?$/, ""), this.key(c)]));
    },

    ensure() {
      if (!this.active()) {
        if (this.readFor !== -1) this.apply();
        this.readFor = -1;
        return;
      }
      const count = this.rows().length;
      if (count !== this.readFor) {
        this.readFor = count;
        this.read().then(() => { this.apply(); filterRows(); }).catch(() => { this.readFor = -1; });
        homeRows.preload();
      }
      // every pass: Stremio swaps a row's page element when its catalog finishes loading
      this.apply();
    },

    // Keys in their order on Home: the saved order first, anything new after it
    ordered() {
      const keys = this.catalogs.map((c) => this.key(c));
      const saved = this.data().order.filter((k) => keys.includes(k));
      return [...saved, ...keys.filter((k) => !saved.includes(k))];
    },

    apply() {
      const content = document.querySelector('[class*="board-content-"]:not([class*="board-content-container"])');
      if (!content) return;
      const on = this.active();
      if (content.hasAttribute("data-dx-ordered") !== on) content.toggleAttribute("data-dx-ordered", on);
      const { names, order } = this.data();
      const place = new Map(this.ordered().map((k, i) => [k, i + 1]));
      for (const row of this.rows()) {
        const key = on ? this.byLink.get(this.link(row)) : null;
        const at = order.length && key ? String(place.get(key) || "") : "";
        if (row.style.order !== at) row.style.order = at;
        const title = row.querySelector('[class*="title-container"] > [class*="title-"]');
        if (!title) continue;
        if (!title.dataset.dxName) title.dataset.dxName = title.textContent;
        const text = (key && names[key]) || title.dataset.dxName;
        // the same text node, so Stremio can still update it
        if (title.textContent !== text && title.firstChild) title.firstChild.nodeValue = text;
      }
    },

    async open() {
      ensureExtrasStyle();
      // opened twice at once (OK on a remote as Enter and click): only the last one shows, or the first
      // stays on screen without this.el and swallows every key
      const ticket = (this.opening = (this.opening || 0) + 1);
      this.close();
      await this.read().catch(() => { /* an empty list says so */ });
      if (ticket !== this.opening) return;
      this.close();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      el.innerHTML = `<div class="dxe-sheet" role="dialog" aria-label="${esc(t("Customise Home"))}">
        <div class="dxe-head"><b>${esc(t("Customise Home"))}<small>${esc(t("Move, hide or rename rows, whichever addon they come from. Saved for this viewer."))}</small></b></div>
        <div class="dxe-list"></div>
        <div class="dxe-foot"><button class="dxe-btn" data-act="reset">${esc(t("Reset"))}</button><span class="dxe-spacer"></span><button class="dxe-btn is-primary" data-act="close">${esc(t("Done"))}</button></div>
      </div>`;
      el.addEventListener("keydown", (e) => this.onKey(e));
      for (const type of ["keyup", "keypress"]) el.addEventListener(type, (e) => e.stopPropagation());
      el.addEventListener("click", (e) => {
        if (e.target === el) return this.close();
        const act = e.target.closest("[data-act]");
        if (act) this.action(act.dataset.act, act.closest("[data-row]")?.dataset.row);
      });
      document.body.append(el);
      this.el = el;
      this.render();
      // the menu it was opened from hands focus back a moment after closing: take it again
      for (const ms of [0, 150, 450]) setTimeout(() => { if (this.el === el && !el.contains(document.activeElement)) this.focus(); }, ms);
    },

    close() {
      if (this.el) this.el.remove();
      this.el = null;
      // Stremio's focus falls back to the search button, which opens the search bar on a phone
      if (window.__dxbiTv && window.__dxbiTv.phone) setTimeout(() => document.activeElement && document.activeElement.blur(), 0);
    },

    focus(row, act) {
      if (!this.el) return;
      const target = (row && this.el.querySelector(`[data-row="${CSS.escape(row)}"] [data-act="${act}"]:not(:disabled)`))
        || (row && this.el.querySelector(`[data-row="${CSS.escape(row)}"] [data-act]:not(:disabled)`))
        || this.el.querySelector("[data-row] [data-act]:not(:disabled)")
        || this.el.querySelector('[data-act="close"]');
      if (target) target.focus();
    },

    render() {
      const list = this.el && this.el.querySelector(".dxe-list");
      if (!list) return;
      const data = this.data();
      const byKey = new Map(this.catalogs.map((c) => [this.key(c), c]));
      const keys = this.ordered();
      const type = (kind) => ({ movie: t("Movie"), series: t("Series") }[kind] || kind);
      list.innerHTML = keys.map((k, i) => {
        const c = byKey.get(k);
        const hidden = data.hidden.includes(k);
        return `<div class="dxe-row dxh-row${hidden ? " is-off" : ""}" data-row="${esc(k)}">
          <div class="dxe-name">${esc(data.names[k] || `${c.name} - ${type(c.type)}`)}<span>${esc((c.addon && c.addon.manifest && c.addon.manifest.name) || "")}${hidden ? " · " + esc(t("Hidden")) : ""}</span></div>
          <button class="dxe-move" data-act="rename" title="${esc(t("Rename"))}">${ICONS.pencil}</button>
          <button class="dxe-move" data-act="toggle" title="${esc(t(hidden ? "Show" : "Hide"))}">${hidden ? ICONS.eyeOff : ICONS.eye}</button>
          <button class="dxe-move" data-act="up" title="${esc(t("Move up"))}"${i ? "" : " disabled"}>${ICONS.chevronUp}</button>
          <button class="dxe-move" data-act="down" title="${esc(t("Move down"))}"${i < keys.length - 1 ? "" : " disabled"}>${ICONS.chevronDown}</button>
        </div>`;
      }).join("") || `<div class="dxe-msg">${esc(t("Home has no rows yet. Open Home first, or add a catalog addon."))}</div>`;
    },

    action(act, key) {
      if (act === "close") return this.close();
      const data = this.data();
      if (act === "reset") {
        store.set(this.storeKey(), null);
        this.apply();
        filterRows();
        this.render();
        return this.focus();
      }
      if (act === "toggle") {
        data.hidden = data.hidden.includes(key) ? data.hidden.filter((k) => k !== key) : [...data.hidden, key];
      } else if (act === "up" || act === "down") {
        const keys = this.ordered();
        const from = keys.indexOf(key);
        const to = from + (act === "up" ? -1 : 1);
        if (from < 0 || to < 0 || to >= keys.length) return;
        [keys[from], keys[to]] = [keys[to], keys[from]];
        data.order = keys;
      } else if (act === "rename") {
        return this.rename(key);
      }
      this.save(data);
      this.render();
      this.focus(key, act);
    },

    rename(key) {
      const row = this.el.querySelector(`[data-row="${CSS.escape(key)}"]`);
      const name = row.querySelector(".dxe-name");
      const input = document.createElement("input");
      input.className = "dxh-rename";
      input.type = "text";
      input.maxLength = 40;
      input.value = name.firstChild.nodeValue;
      const original = input.value;
      name.replaceWith(input);
      row.querySelectorAll("button").forEach((b) => b.remove());
      let done = false;
      const finish = (keep) => {
        if (done) return;
        done = true;
        const data = this.data();
        const text = input.value.trim();
        if (keep && text && text !== original) {
          data.names[key] = text;
          this.save(data);
        }
        this.render();
        this.focus(key, "rename");
      };
      input.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); finish(e.key === "Enter"); }
      });
      input.addEventListener("blur", () => finish(true));
      input.focus();
    },

    // Arrows with a remote or keyboard: up and down through the rows, left and right along one
    onKey(e) {
      e.stopPropagation();
      if (!this.el || e.currentTarget !== this.el) { e.currentTarget.remove(); return; }
      if (e.key === "Escape") return this.close();
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) || e.target.tagName === "INPUT") return;
      e.preventDefault();
      const items = [...this.el.querySelectorAll("[data-act]:not(:disabled)")];
      const here = document.activeElement;
      const box = here.getBoundingClientRect();
      const across = e.key === "ArrowLeft" || e.key === "ArrowRight";
      const ahead = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
      const best = items.filter((b) => b !== here).map((b) => {
        const r = b.getBoundingClientRect();
        const along = across ? r.left - box.left : r.top - box.top;
        const off = across ? Math.abs(r.top - box.top) : Math.abs(r.left - box.left);
        return { b, along: along * ahead, off };
      }).filter((c) => c.along > 4 && (!across || c.off < 8)).sort((x, y) => (x.along + x.off * (across ? 0 : 3)) - (y.along + y.off * (across ? 0 : 3)))[0];
      if (best) {
        best.b.focus();
        best.b.scrollIntoView({ block: "nearest" });
      }
    },
  };

