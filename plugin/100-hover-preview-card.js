  // ---------------------------------------------------------------------------
  // Hover preview card
  // ---------------------------------------------------------------------------

  const preview = {
    el: null,
    card: null,
    openTimer: null,
    closeTimer: null,
    token: 0,
    library: { ids: new Set(), at: 0 },

    eligible(card) {
      if (!settings.previews || lite.on) return false;
      // Continue Watching stays calm: the card lifts and shows play / remove, nothing pops out
      if (card.closest('[class*="continue-watching-row"]')) return false;
      // a title cut off by the edge of the screen stays in its row: no card popping out over the edge
      const seen = (card.querySelector('[class*="poster-container"]') || card).getBoundingClientRect();
      // where it rests, not where a neighbour's open card has pushed it
      let shift = 0;
      if (card.dataset.dxPushed) try { shift = new DOMMatrixReadOnly(getComputedStyle(card).transform).m41 || 0; } catch (_) { /* no transform */ }
      const r = { left: seen.left - shift, right: seen.right - shift, top: seen.top, bottom: seen.bottom, width: seen.width, height: seen.height };
      const navBottom = 4.25 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
      const seenW = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
      const seenH = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, navBottom);
      if (seenW < r.width * 0.92 || seenH < r.height * 0.85) return false;
      // not in Library: a plain grid there, no cards popping out
      if (!card.closest('[class*="board-content-"]:not([class*="board-content-container"]), [class*="search-content"]')) return false;
      return !!cardInfo(card);
    },

    onOver(e) {
      const card = e.target.closest && e.target.closest('[class*="meta-item-container"]');
      // Stremio's own poster tooltips stay hidden while a poster is pointed at. The flag goes on the
      // tooltip box itself: a class on <html> or <body> would restyle the whole page each time.
      const tips = document.querySelector(".tooltips-items-container");
      if (tips && !!card !== tips.hasAttribute("data-dx-hide")) tips.toggleAttribute("data-dx-hide", !!card);
      if (!card) return;
      // Continue Watching's remove tab: never cover it with the hover card
      if (e.target.closest('[class*="dismiss-icon-layer"]')) {
        clearTimeout(this.openTimer);
        if (card === this.card && this.el && this.el.classList.contains("is-open")) this.close(true);
        return;
      }
      // already open for this title (a card that never finished opening doesn't count)
      if (card === this.card && this.el && this.el.classList.contains("is-open")) {
        clearTimeout(this.closeTimer);
        return;
      }
      if (keyNav.on || !this.eligible(card)) return;
      clearTimeout(this.openTimer);
      this.prepare(card);
      const warm = this.el && this.el.classList.contains("is-open");
      // Moving between titles: keep the current card up until the next one replaces it,
      // otherwise its close would cancel the open that's on its way
      if (warm) clearTimeout(this.closeTimer);
      this.openTimer = setTimeout(() => {
        if (card.isConnected && card.matches(":hover") && !card.querySelector('[class*="dismiss-icon-layer"]:hover')) this.open(card);
        else if (warm) this.scheduleClose();
      }, warm ? 160 : 600);
    },

    // The title the card is for is still the one in use: pointed at, or highlighted with the keyboard
    active(card) {
      if (!card.isConnected) return false;
      if (!keyNav.on) return card.matches(":hover");
      const at = document.activeElement;
      return card.contains(at) || (card === this.card && !!this.el && this.el.contains(at));
    },

    // Keyboard: the highlighted title previews the same way a pointed-at one does. Checked when the
    // timer fires, not now: highlighting a title often scrolls its row, and the card waits for that.
    onFocus(card) {
      clearTimeout(this.openTimer);
      const open = this.el && this.el.classList.contains("is-open");
      if (!card || !settings.previews || lite.on || !cardInfo(card)) {
        if (open) this.scheduleClose();
        return;
      }
      if (card === this.card && open) {
        clearTimeout(this.closeTimer);
        return;
      }
      if (open) clearTimeout(this.closeTimer);
      this.prepare(card);
      this.openTimer = setTimeout(() => {
        if (this.active(card) && this.eligible(card)) this.open(card);
        else if (open) this.close();
        // a TV waits for the remote to rest a little longer: cards opening on every title passed
        // while browsing quickly kept the stick busy and covered the next titles
      }, IN_TV ? 1100 : open ? 300 : 600);
    },

    // Do the heavy work while the pointer rests, before anything moves: the title's details,
    // and its artwork fully decoded, so the card opens without a single slow frame
    prepare(card) {
      const info = cardInfo(card);
      if (!info) return null;
      const generation = metadataSource.generation;
      const key = `${generation}:${info.type}:${info.id}`;
      if (this.prep && this.prep.key === key) return this.prep.promise;
      let timedOut = false;
      const details = getInfo(info.type, info.id);
      details.then((meta) => {
        if (timedOut && generation === metadataSource.generation && this.prep?.key === key) this.prep.promise = Promise.resolve(meta);
      });
      const promise = (async () => {
        const received = await Promise.race([details, new Promise((r) => setTimeout(() => r(undefined), 900))]);
        timedOut = received === undefined;
        const meta = received || coreMeta.get(info.type, info.id) || {};
        const urls = [artFor(meta, info.id, "background"), artFor(meta, info.id, "logo"), info.poster].filter(Boolean);
        await Promise.race([Promise.all(urls.map((u) => decodeImage(u))), new Promise((r) => setTimeout(r, 1200))]);
        return meta;
      })();
      this.prep = { key, promise };
      return promise;
    },

    onOut(e) {
      const card = e.target.closest && e.target.closest('[class*="meta-item-container"]');
      if (!card || card.contains(e.relatedTarget)) return;
      clearTimeout(this.openTimer);
      // passed over a title on the way somewhere else: close unless we're heading into the card
      const open = this.el && this.el.classList.contains("is-open");
      if (open && card !== this.card && !this.el.contains(e.relatedTarget)) this.scheduleClose();
    },

    ensureEl() {
      if (this.el && this.el.isConnected) return this.el;
      const el = document.createElement("div");
      el.className = "dx-preview";
      // (the keyboard's pointer shield going up counts as leaving: the keyboard decides then)
      el.addEventListener("mouseleave", () => { if (!keyNav.on) this.scheduleClose(); });
      el.addEventListener("mouseenter", () => clearTimeout(this.closeTimer));
      // The card floats above the page, so the wheel would scroll nothing: pass it on to what's
      // underneath (the row for sideways scrolling, the page otherwise) and get out of the way
      el.addEventListener("wheel", (e) => this.passWheel(e), { passive: false });
      el.addEventListener("click", (e) => {
        const list = e.target.closest("[data-list]");
        if (list) {
          this.toggleList(list);
          return;
        }
        if (e.target.closest("[data-hide]")) {
          const card = this.card;
          const info = card && cardInfo(card);
          this.close(true);
          if (info) {
            restrict.toggleHidden({ ...info, name: info.title || (coreMeta.get(info.type, info.id) || {}).name });
            hideButton.toast(info);
          }
          return;
        }
        if (e.target.closest("[data-dismiss]")) {
          // Stremio's own remove button on the card does the work
          const dismiss = this.card && this.card.querySelector('[class*="dismiss-icon-layer"]');
          this.close(true);
          if (dismiss) dismiss.click();
          return;
        }
        if (e.target.closest(".dxe-trailer-full")) {
          trailer.fullscreen(this.el);
          return;
        }
        const go = e.target.closest("[data-href]");
        if (go) {
          this.close(true);
          navigate(go.dataset.href);
        }
      });
      document.body.append(el);
      this.el = el;
      return el;
    },

    passWheel(e) {
      const card = this.card;
      e.preventDefault();
      this.close(true);
      if (card && card.isConnected) wheelScroll(card.parentElement, e);
    },

    async refreshLibrary() {
      const { getState } = core();
      if (Date.now() - this.library.at < 15000 || !getState) return;
      this.library.at = Date.now();
      try {
        const state = await getState("library");
        this.library.ids = new Set((state.catalog || []).map((i) => i._id || i.id));
      } catch (_) { /* library not available — the button still works */ }
    },

    toggleList(button) {
      const { dispatch } = core();
      if (!dispatch) return;
      const { id, type, name, poster } = button.dataset;
      const inList = this.library.ids.has(id);
      try {
        dispatch({
          action: "Ctx",
          args: inList
            ? { action: "RemoveFromLibrary", args: id }
            : { action: "AddToLibrary", args: { id, type, name, poster: poster || null, posterShape: "poster" } },
        });
      } catch (err) {
        log("library update failed", err);
        return;
      }
      if (inList) this.library.ids.delete(id);
      else this.library.ids.add(id);
      sfx.play(inList ? "remove" : "confirm");
      this.paintList(button);
      button.classList.remove("is-pop");
      void button.offsetWidth;
      button.classList.add("is-pop");
    },

    paintList(button) {
      const on = this.library.ids.has(button.dataset.id);
      button.innerHTML = on ? ICONS.check : ICONS.plus;
      button.setAttribute("aria-label", t(on ? "Remove from My List" : "Add to My List"));
      button.dataset.tip = t(on ? "Remove from My List" : "Add to My List");
    },

    // A channel's picture is its logo (some addons send it as the background too)
    channelArt(info) {
      return info.type === "tv" && !!info.link?.closest?.('[class*="poster-shape-landscape"]');
    },
    channelLogo(info, meta) {
      if (info.type !== "tv" || this.channelArt(info)) return "";
      const bg = artFor(meta, info.id, "background");
      const logo = artFor(meta, info.id, "logo");
      const poster = artworkUrl(info.poster);
      return !bg || bg === logo || bg === poster ? poster || logo || "" : "";
    },

    render(info, meta) {
      const name = meta.name || info.title;
      const href = info.href.replace(/^#/, "");
      const playHref = info.type === "movie" ? `/detail/movie/${info.id}/${info.id}` : href;
      const bg = artFor(meta, info.id, "background");
      const channel = this.channelLogo(info, meta);
      const art = this.channelArt(info);
      const logoUrl = art ? "" : channel || artFor(meta, info.id, "logo");
      const poster = artworkUrl(info.poster); // (straight from the card's img: an addon's link, unchecked)
      const media = [!channel && !art && bg && `url('${bg}')`, !channel && poster && `url('${poster}')`].filter(Boolean).join(", ") || "none";
      const score = scoreOf(meta);
      const length = info.type === "series"
        ? (meta.seasons ? t(meta.seasons > 1 ? "{n} Seasons" : "1 Season", { n: meta.seasons }) : "")
        : formatRuntime(meta.runtime);
      const facts = [
        score ? `<span class="dx-match">${score.value.toFixed(1)} ${esc(score.label)}</span>` : "",
        meta.releaseInfo ? `<span>${esc(String(meta.releaseInfo).replace(/^(.*)–$/, (m, start) => t("{start}–now", { start })))}</span>` : "",
        length ? `<span>${esc(length)}</span>` : "",
        info.type === "movie" && runtimeMinutes(meta.runtime) ? `<span class="dx-ends-at">${esc(endsAtText(runtimeMinutes(meta.runtime)))}</span>` : "",
      ].join("");
      const genres = (meta.genres || []).slice(0, 3);
      const plot = synopsis(meta);
      // (esc too: an addon's link can carry "&#39;", which the style attribute would read as a quote)
      return `<div class="dx-preview-aura" style="background-image:${esc(media)}"></div>
      <div class="dx-preview-inner">
        <div class="dx-preview-ghost"></div>
        <div class="dx-preview-media${channel ? " is-channel" : art ? " is-art" : ""}" data-href="${esc(href)}"${channel ? "" : ` style="background-image:${esc(media)}"`}>
          ${logoUrl ? `<img alt="" src="${esc(logoUrl)}">` : ""}
          <div class="dx-preview-name">${esc(name)}</div>
        </div>
        <div class="dx-preview-body">
          <div class="dx-preview-actions">
            <button class="dx-round is-primary" data-href="${esc(playHref)}" aria-label="${esc(t("Play"))}" data-tip="${esc(t("Play"))}">${ICONS.playSmall}</button>
            <button class="dx-round" data-list data-id="${esc(info.id)}" data-type="${esc(info.type)}" data-name="${esc(name)}" data-poster="${esc(info.poster)}"></button>
            ${info.canDismiss ? `<button class="dx-round is-end dx-remove" data-dismiss aria-label="${esc(t("Remove from Continue Watching"))}" data-tip="${esc(t("Remove from Continue Watching"))}">${ICONS.remove}</button>` : ""}
            <button class="dx-round" data-hide aria-label="${esc(t("Hide this title"))}" data-tip="${esc(t("Hide this title"))}">${ICONS.eyeOff}</button>
            <button class="dx-round${info.canDismiss ? "" : " is-end"}" data-href="${esc(href)}" aria-label="${esc(t("More info"))}" data-tip="${esc(t("Episodes & info"))}">${ICONS.chevronDown}</button>
          </div>
          ${art ? `<div class="dx-preview-channel">${esc(name)}</div>` : ""}
          <div class="dx-preview-facts">${facts}</div>
          ${genres.length ? `<div class="dx-preview-genres">${genres.map((g) => `<span>${esc(g)}</span>`).join("")}</div>` : ""}
          ${plot ? `<p class="dx-preview-desc">${esc(plot)}</p>` : ""}
        </div>
      </div>`;
    },

    async open(card) {
      const info = cardInfo(card);
      if (!info) return;
      info.canDismiss = !!card.querySelector('[class*="dismiss-icon-layer"]');
      const token = ++this.token;
      this.card = card;
      const el = this.ensureEl();
      this.refreshLibrary();

      // Details and artwork were fetched and decoded while the pointer rested (never more than ~1s)
      const metaPromise = getInfo(info.type, info.id);
      const meta = (await this.prepare(card)) || {};
      if (token !== this.token) return;
      if (!this.active(card)) {
        // the pointer (or the keyboard) moved on while the details loaded: forget this card so it can open next time
        if (this.card === card) this.card = null;
        return;
      }
      // Stremio knows whether it's already in the library
      if (typeof meta.inLibrary === "boolean") {
        if (meta.inLibrary) this.library.ids.add(info.id);
        else this.library.ids.delete(info.id);
      }

      el.innerHTML = this.render(info, meta);
      this.wire(el);
      trailer.schedule(el, info, meta, token);
      metaPromise.then((late) => {
        if (late && token === this.token && this.el.classList.contains("is-open")) {
          this.refreshDetails(el, info, late);
          if (!el.querySelector(".dxe-trailer")) trailer.schedule(el, info, late, token);
        }
      });

      // Final geometry: wider than the card, centred on it, always fully on screen. Measured where
      // the card rests, not where it is mid-glide: moving along a row, the next card may still be
      // pushed aside by the previous one, and it slides home as this one opens.
      const seen = (card.querySelector('[class*="poster-container"]') || card).getBoundingClientRect();
      let shift = 0;
      try { shift = new DOMMatrixReadOnly(getComputedStyle(card).transform).m41 || 0; } catch (_) { /* no transform */ }
      const rect = { left: seen.left - shift, right: seen.right - shift, top: seen.top, bottom: seen.bottom, width: seen.width, height: seen.height };
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      // Posters (2:3): wide enough that the panel covers the tall poster. Landscape cards (Continue
      // Watching): grow about 1.4x like Netflix, with the artwork centred on the card and the
      // details unfolding below it.
      const landscape = rect.width > rect.height * 1.2;
      const width = landscape
        ? Math.round(Math.min(Math.max(rect.width * 1.4, 22 * rem), 38 * rem))
        : Math.round(Math.min(Math.max(rect.width * 1.72, 19 * rem), 30 * rem));
      el.classList.remove("is-open", "is-closing");
      el.style.transition = "none";
      el.style.width = width + "px";
      el.style.minHeight = landscape ? "" : Math.min(Math.ceil(rect.height), window.innerHeight - 24) + "px";
      el.style.left = "0px";
      el.style.top = "0px";
      el.style.transform = "none";
      el.style.visibility = "hidden";
      const height = el.offsetHeight;
      const margin = 12;
      const navBottom = 4.25 * rem + 8;
      // centred on its title; at either end of the screen it grows inwards from the title's own edge
      let left = rect.left + rect.width / 2 - width / 2;
      if (left < margin) left = Math.max(margin, rect.left);
      else if (left + width > window.innerWidth - margin) left = Math.min(window.innerWidth - margin, rect.right) - width;
      let top = landscape
        ? rect.top + rect.height / 2 - (width * 9) / 16 / 2
        : rect.top + rect.height / 2 - height / 2;
      top = Math.max(navBottom, Math.min(top, window.innerHeight - height - margin));
      el.style.left = Math.round(left) + "px";
      el.style.top = Math.round(top) + "px";

      // Unfold from the card: the panel is revealed from the poster's exact outline outwards while
      // the poster itself cross-fades into the backdrop, and the row's other titles make room
      const inner = el.querySelector(".dx-preview-inner");
      const px = (v) => Math.max(0, Math.round(v)) + "px";
      const from = `inset(${px(rect.top - top)} ${px(left + width - rect.right)} ${px(top + height - rect.bottom)} ${px(rect.left - left)} round 8px)`;
      const ghost = el.querySelector(".dx-preview-ghost");
      if (ghost) {
        const wideArt = card.querySelector(".dx-wide-art");
        const art = (wideArt && wideArt.style.backgroundImage) || (artworkUrl(info.poster) ? `url("${artworkUrl(info.poster)}")` : "none");
        Object.assign(ghost.style, { left: Math.round(rect.left - left) + "px", top: Math.round(rect.top - top) + "px", width: Math.round(rect.width) + "px", height: Math.round(rect.height) + "px", backgroundImage: art });
      }
      if (inner) inner.style.clipPath = from;
      el.style.transform = "none";
      el.style.visibility = "";
      const pushes = this.plan(card, rect.left - left, left + width - rect.right);
      void el.offsetWidth;
      el.style.transition = "";
      requestAnimationFrame(() => {
        if (token !== this.token) return;
        el.classList.add("is-open");
        if (inner) inner.style.clipPath = "inset(0 round 8px)";
        // the title's own poster steps out once the card has grown over it: its edges showed
        // around the card as a second, smaller frame
        document.querySelectorAll("[data-dx-covered]").forEach((n) => { if (n !== card) n.removeAttribute("data-dx-covered"); });
        card.setAttribute("data-dx-covered", "");
        this.marked = true;
        this.applyPushes(pushes);
        sfx.play("pop", 0.9);
      });

      clearTimeout(this.closeTimer);
      if (!this._leave) {
        this._leave = (ev) => {
          if (keyNav.on || (this.el && this.el.contains(ev.relatedTarget))) return;
          this.scheduleClose();
        };
      }
      card.addEventListener("mouseleave", this._leave);
    },

    // Titles either side of the open card glide outwards to make room (horizontal rows only).
    // plan() only reads the layout; applyPushes() only writes, so the first animated frame never
    // has to stop and measure.
    plan(card, leftExtra, rightExtra) {
      const row = card.parentElement;
      const cs = row && getComputedStyle(row);
      const sideways = cs && cs.display.includes("flex") && cs.flexWrap === "nowrap" && cs.flexDirection.startsWith("row");
      const items = sideways ? [...row.children] : [];
      const at = items.indexOf(card);
      const a = items[0], b = items[1];
      const gap = a && b ? Math.max(4, b.offsetLeft - a.offsetLeft - a.offsetWidth) : 10;
      return { row, at, moves: at < 0 ? [] : items.map((n, i) => [n, i === at ? 0 : i < at ? -(Math.max(0, leftExtra) + gap) : Math.max(0, rightExtra) + gap]) };
    },

    applyPushes({ row, moves }) {
      for (const n of document.querySelectorAll("[data-dx-pushed]")) {
        if (n.parentElement !== row) this.release(n);
      }
      // Rows snap to their titles. Pushing titles aside moves those snap points, so a row that had
      // been scrolled would re-snap, and that scroll closed the card the moment it opened (a blip).
      // Snapping waits while titles are pushed aside.
      if (row && moves.length && !row.hasAttribute("data-dx-nosnap")) {
        clearTimeout(row._dxSnapTimer);
        row.setAttribute("data-dx-nosnap", "");
        row.style.scrollSnapType = "none";
      }
      for (const [n, dx] of moves) {
        if (!dx) { if (n.dataset.dxPushed) this.release(n); continue; }
        n.dataset.dxPushed = "1";
        n.style.transition = "transform .46s cubic-bezier(.2,.85,.25,1)";
        n.style.transform = `translate3d(${Math.round(dx)}px,0,0)`;
      }
    },

    release(n) {
      n.style.transform = "";
      delete n.dataset.dxPushed;
      // drop the inline transition once they've glided back, and let the row snap again
      setTimeout(() => { if (!n.dataset.dxPushed) n.style.transition = ""; }, 500);
      const row = n.parentElement;
      if (row && row.hasAttribute("data-dx-nosnap")) {
        clearTimeout(row._dxSnapTimer);
        row._dxSnapTimer = setTimeout(() => {
          if (row.querySelector(":scope > [data-dx-pushed]")) return;
          row.removeAttribute("data-dx-nosnap");
          row.style.scrollSnapType = "";
        }, 500);
      }
    },

    unpush() {
      for (const n of document.querySelectorAll("[data-dx-pushed]")) this.release(n);
    },

    // Update late metadata without restarting the card's reveal. Removing an English logo must
    // also reveal the text title; otherwise the old has-logo class keeps the translated name hidden.
    refreshDetails(el, info, meta) {
      const fresh = document.createElement("div");
      fresh.innerHTML = this.render(info, meta);
      const body = el.querySelector(".dx-preview-body");
      const next = fresh.querySelector(".dx-preview-body");
      if (body && next && !body.isEqualNode(next)) body.replaceWith(next); // keeps focus on a TV
      const title = el.querySelector(".dx-preview-name");
      if (title && meta.name) title.textContent = meta.name;
      const media = el.querySelector(".dx-preview-media");
      const logo = media?.querySelector("img");
      const logoUrl = this.channelArt(info) ? "" : this.channelLogo(info, meta) || artFor(meta, info.id, "logo");
      if (!logoUrl) { logo?.remove(); media?.classList.remove("has-logo"); }
      else if (logo && logo.src !== logoUrl) { media.classList.remove("has-logo"); logo.src = logoUrl; }
      this.wire(el);
    },

    wire(el) {
      el.querySelector(".dx-preview-media img")?.addEventListener("load", (ev) => {
        ev.target.closest(".dx-preview-media")?.classList.add("has-logo");
      }, { once: true });
      el.querySelector(".dx-preview-media img")?.addEventListener("error", (ev) => ev.target.remove(), { once: true });
      const list = el.querySelector("[data-list]");
      if (list) this.paintList(list);
    },

    scheduleClose() {
      clearTimeout(this.closeTimer);
      this.closeTimer = setTimeout(() => {
        if (this.el && this.el.matches(":hover")) return;
        this.close();
      }, 120);
    },

    close(immediate) {
      clearTimeout(this.openTimer);
      clearTimeout(this.closeTimer);
      trailer.stop();
      this.token++;
      if (this.card && this._leave) this.card.removeEventListener("mouseleave", this._leave);
      // (every scroll closes it: the page is only searched when a card has been marked)
      if (this.marked) {
        this.marked = false;
        document.querySelectorAll("[data-dx-covered]").forEach((n) => n.removeAttribute("data-dx-covered"));
        this.unpush();
      }
      this.card = null;
      if (!this.el || !this.el.classList.contains("is-open")) return;
      const el = this.el;
      el.classList.remove("is-open");
      // a TV closes it at once: fading out over the last title read as that title still selected
      if (immediate || IN_TV) {
        el.style.transition = "none";
        el.style.visibility = "hidden";
        el.classList.remove("is-closing");
        return;
      }
      el.classList.add("is-closing");
      setTimeout(() => el.classList.remove("is-closing"), 200);
    },
  };

  // Scroll what's under a floating layer (the hover card, the keyboard's pointer shield) by a wheel
  // event it caught: the nearest row for sideways scrolling, the page otherwise
  function wheelScroll(from, e) {
    const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY) || (e.shiftKey && !e.deltaX);
    const scale = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1;
    let node = from;
    while (node && node !== document.body) {
      const cs = getComputedStyle(node);
      const canX = node.scrollWidth > node.clientWidth + 2 && /(auto|scroll)/.test(cs.overflowX);
      const canY = node.scrollHeight > node.clientHeight + 2 && /(auto|scroll)/.test(cs.overflowY);
      if (sideways && canX) {
        node.scrollBy({ left: (e.deltaX || e.deltaY) * scale });
        return;
      }
      if (!sideways && canY) {
        node.scrollBy({ top: e.deltaY * scale });
        return;
      }
      node = node.parentElement;
    }
  }

