  // ---------------------------------------------------------------------------
  // More like this: a title's page offers others of its kind, picked the way Because you watched is
  // ---------------------------------------------------------------------------
  const moreLike = {
    data: new Map(), // "type:id" → titles (or the promise of them)
    el: null,
    key: "",

    ensure() {
      const title = currentRoute() === "detail" && !viewers.current().kids ? reviews.current() : null;
      if (!title || (this.el && this.key !== title.key)) this.close();
      const row = title && /^tt\d/.test(title.id) && (title.type === "movie" || title.type === "series") ? dpage.actions() : null;
      let b = document.querySelector(".dx-like-btn");
      if (b && b.parentElement !== row) {
        b.remove();
        b = null;
      }
      if (!row) return;
      if (!b) {
        b = document.createElement("div");
        b.className = "dx-hide-btn dx-like-btn";
        b.setAttribute("role", "button");
        b.tabIndex = 0;
        b.innerHTML = `${ICONS.similar}<span>${esc(t("More like this"))}</span>`;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const now = reviews.current();
          if (now) this.open(now);
        });
        b.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          b.click();
        });
        const after = row.querySelector(":scope > .dx-reviews-btn:not(.dx-anime-link)");
        row.insertBefore(b, after ? after.nextSibling : row.firstChild);
      }
      dpage.native(b, row);
    },

    titles(title) {
      if (!this.data.has(title.key)) {
        const found = forYou.similar({ _id: title.id, type: title.type });
        this.data.set(title.key, found);
        found.then((list) => { if (!list.length) this.data.delete(title.key); }, () => this.data.delete(title.key));
      }
      return this.data.get(title.key);
    },

    async open(title) {
      this.close();
      ensureExtrasStyle();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      el.innerHTML = `<div class="dxe-sheet is-wide" role="dialog" aria-label="${esc(t("More like this"))}">
        <div class="dxe-head"><b>${esc(t("More like this"))}<small>${esc(dpage.logoName())}</small></b><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button></div>
        <div class="dxr-body"><div class="dxr-loading">${esc(t("Finding titles…"))}</div></div>
      </div>`;
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => e.stopPropagation());
      // (a title's link opens its page, and ensure() closes this on the way)
      el.addEventListener("click", (e) => { if (e.target === el || e.target.closest("[data-act=close]")) this.close(); });
      this._esc = (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close();
      };
      window.addEventListener("keydown", this._esc, true);
      document.body.append(el);
      this.el = el;
      this.key = title.key;
      sfx.play("menu");
      const list = await this.titles(title).catch(() => []);
      if (this.el !== el) return;
      el.querySelector(".dxr-body").innerHTML = list.length
        ? `<div class="dx-like-grid">${list.map((m) => {
          const id = encodeURIComponent(m._id);
          const poster = artworkUrl(m.poster || `https://images.metahub.space/poster/small/${m._id}/img`);
          return `<a href="#/detail/${esc(m.type)}/${id}${m.type === "series" ? "" : `/${id}`}" title="${esc(m.name)}"><img src="${esc(poster)}" alt="" loading="lazy"><span>${esc(m.name)}</span></a>`;
        }).join("")}</div>`
        : `<p class="dxr-note">${esc(t("Nothing similar found. Check your internet connection, then try again."))}</p>`;
      if (IN_TV) el.querySelector(".dx-like-grid a")?.focus({ preventScroll: true });
    },

    close() {
      if (this._esc) window.removeEventListener("keydown", this._esc, true);
      this._esc = null;
      if (this.el) this.el.remove();
      this.el = null;
    },
  };

