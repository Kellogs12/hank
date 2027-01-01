  // ---------------------------------------------------------------------------
  // Keyboard browsing: Stremio already moves between titles with the arrow keys. While you do,
  // the mouse pointer hides and stops counting (a resting pointer would keep its own title
  // highlighted and previewed), and the highlighted title gets the hover card instead. Moving
  // the mouse, scrolling or clicking hands control straight back to it.
  // ---------------------------------------------------------------------------

  const NAV_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Tab"];
  // Stremio's top bar: its tabs (the vertical nav bar, drawn along the top) and its header. Not
  // any <nav>: Settings' own menu is one, and counted as the bar it sent Right from the menu up to
  // the tabs instead of into the settings beside it
  const TOP_BAR = '[class*="vertical-nav-bar"], [class*="horizontal-nav-bar"]';

  // The billboard's first button on the picture showing (the others' slides are hidden and can't be
  // focused, though they can count as visible while they fade)
  function heroButton() {
    const btn = document.querySelector(".dx-hero-slide.is-active .dx-btn");
    // (Home stays in the page, hidden, behind Search: its button can't take focus from there)
    if (btn) return btn.checkVisibility() ? btn : null;
    return [...document.querySelectorAll(".dx-hero .dx-btn")].find((b) => b.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  }

  // TV: the ring around what the remote is on is drawn just outside it, and a box that clips what
  // spills out of it (a row of cast names, a calendar grid, a scroll list) cut the ring off: half a
  // ring looked broken. When that would happen the ring is drawn just inside instead
  // ([data-dx-ring-in] in the theme). Checked once per move, on the selected control only.
  const ringRoom = {
    ROOM: 7, // the ring: 3px plus its 3px gap, and a pixel to spare
    clips: new WeakMap(), // box → -1 (doesn't clip) or how far past its edge it still draws
    onFocus: (e) => ringRoom.fit(e.target),

    fit(el) {
      if (!(el instanceof Element) || el === document.body || !el.matches(":focus-visible")) return;
      // titles draw their own ring inside the poster
      if (el.closest('[class*="meta-item-container"]')) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const room = this.ROOM;
      let inside = false;
      for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
        // (whether a box clips is read once per box: reading styles on every move cost a stick ~4 ms)
        let margin = this.clips.get(p);
        if (margin === undefined) {
          const cs = getComputedStyle(p);
          margin = cs.overflowX === "visible" && cs.overflowY === "visible" ? -1 : cs.overflowX === "clip" || cs.overflowY === "clip" ? parseFloat(cs.overflowClipMargin) || 0 : 0;
          this.clips.set(p, margin);
        }
        if (margin < 0) continue;
        const pr = p.getBoundingClientRect();
        // (an edge counts only where the control sits against it: a row scrolled sideways isn't one)
        const near = (gap) => gap > -2 && gap < room - margin;
        if (near(r.left - pr.left) || near(pr.right - r.right) || near(r.top - pr.top) || near(pr.bottom - r.bottom)) {
          inside = true;
          break;
        }
      }
      if (el.hasAttribute("data-dx-ring-in") !== inside) el.toggleAttribute("data-dx-ring-in", inside);
    },
  };

  const keyNav = {
    on: false,
    lastPress: -Infinity,
    shield: null,
    from: null,

    onKey: (e) => keyNav.key(e),
    onFocus: (e) => keyNav.focus(e),

    key(e) {
      this.lastPress = performance.now();
      if (e.key === "Escape" && this.on && preview.el && preview.el.contains(document.activeElement)) {
        this.fromPreview(document.activeElement, e);
        return;
      }
      // the player has its own pointer hiding, and the arrows seek there until you step into its controls
      if (currentRoute() === "player") {
        this.player(e);
        return;
      }
      this.afterPick(e);
      if (!NAV_KEYS.includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      // A held direction on a TV remote repeats faster than a stick can draw: the presses queued up
      // and the selection kept going after the button was let go. Repeats pass at a steady pace.
      // On a slow box presses can sit in a queue and all land at once, long after the button was
      // pressed: a late press is dropped so the selection only moves when it's asked to
      if (IN_TV && performance.now() - e.timeStamp > 350) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (IN_TV && e.repeat) {
        const now = performance.now();
        if (now - (this.lastRepeat || 0) < 140) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        this.lastRepeat = now;
      }
      // Stremio picks the next title by checking what's on screen at each spot: the shield steps
      // aside until it has looked (its handler may run after any of ours, so wait for the next
      // task), and is back before the pointer's hover is next updated
      const entering = !this.on;
      if (entering) this.enter();
      this.clear();
      this.reach();
      if (e.key === "Tab" || this.keeps(e.target, e.key)) return;
      // Start from the title the mouse was on, rather than wherever focus was left
      const focused = document.activeElement;
      // Stremio's popup menus (the profile menu) hold focus with focus-lock, which undid a move made
      // during the key press and put focus back on the first entry: on the Settings page the remote
      // was stuck on "Log in / Sign up". Up/down step through the menu in order, just after the press.
      const locked = focused && focused.closest && focused.closest("[data-focus-lock-disabled]");
      if (locked && this.DIRS[e.key]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const dy = this.DIRS[e.key][1];
        if (!dy) return;
        const items = [...locked.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')]
          .filter((n) => !n.closest("[data-focus-guard]") && n.checkVisibility() && n.getBoundingClientRect().height > 4);
        // Presses that land together (a slow TV queues them while it draws) each count from where
        // the last one is going, not from where focus still is: in Settings → Default Subtitles
        // Language five presses moved one place and the list seemed stuck (report CYYCKN)
        const from = this.lockedNext && this.lockedNext.isConnected && items.includes(this.lockedNext) ? this.lockedNext : focused;
        const next = items[items.indexOf(from) + dy];
        if (!next) return;
        this.lockedNext = next;
        setTimeout(() => {
          if (this.lockedNext === next) this.lockedNext = null;
          if (next.isConnected) {
            next.focus({ preventScroll: true });
            // (the list scrolls along only as far as needed, as a mouse wheel would)
            next.scrollIntoView({ block: "nearest" });
          }
        }, 0);
        return;
      }
      const hovered = entering && (preview.card || document.querySelector('#app [class*="meta-item-container"]:hover'));
      if (hovered && !hovered.contains(focused) && (!focused || focused === document.body || focused.closest('[class*="meta-item-container"]'))) {
        if (this.go(hovered, e)) return;
      }
      // Inside the hover card: its buttons, then back out to the title
      if (preview.el && preview.el.contains(focused)) {
        this.fromPreview(focused, e);
        return;
      }
      // Titles: dx.bi moves between them itself, so rows page smoothly and titles out of view
      // (or under the hover card) can still be reached. Everything else is Stremio's.
      if (focused && focused.closest && this.fromFilters(focused, e)) return;
      const card = focused && focused.closest && focused.closest('#app [class*="meta-item-container"]');
      // (false: nothing among the titles that way, so the nearest of anything else is looked for)
      if (card && this.fromCard(card, e) !== false) return;
      // A row's See All (reached past its last title): Right stays, Left and Down go back to the
      // titles, Up to the row above
      const allRow = focused && focused.closest && focused.matches('[class*="see-all-container"]') && focused.closest('[class*="meta-row-container"]');
      if (allRow && [...carouselRows()].includes(allRow) && this.DIRS[e.key]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === "ArrowRight") return;
        const rows = this.rows();
        const target = e.key === "ArrowUp" ? rows[rows.indexOf(allRow) - 1] : allRow;
        const btn = !target && heroButton();
        if (target) this.toRow(target, e.key === "ArrowUp" ? null : window.innerWidth, e);
        else if (btn) btn.focus({ preventScroll: true });
        // Up from the first row with no billboard (Search): the search box and top bar, as anywhere
        if (target || btn || !IN_TV) return;
      }
      if (e.key === "ArrowDown" && focused && focused.closest && focused.closest(".dx-hero")) {
        const row = this.rows()[0];
        if (row && this.toRow(row, null, e)) return;
      }
      // Everything else: a list (streams, episodes…) steps one item at a time; otherwise the nearest
      // thing on screen that way. Reached without the browser's jump (it scrolled the billboard up
      // whenever one of its buttons took focus). Nothing found: Stremio's own navigation takes it.
      // (a whole page counts as nothing: when a dialog closes, Stremio can leave focus on its page
      // container, and from a box the size of the screen there was nothing "that way" — the
      // remote did nothing until the app was restarted)
      const box0 = focused && focused !== document.body && focused.getBoundingClientRect();
      const lost = !focused || focused === document.body || (box0 && box0.width >= window.innerWidth * 0.8 && box0.height >= window.innerHeight * 0.6);
      if (lost) {
        // Nothing selected yet: start on the page itself (the billboard, or its first title), or in
        // whatever dialog is showing over it. Only what can actually be seen counts.
        // TV: the billboard's first button when it's in sight and nothing covers it, without
        // checking every button on the page (half a second on a stick)
        if (IN_TV && currentRoute() === "board") {
          const btn = heroButton();
          const r = btn && btn.getBoundingClientRect();
          const hit = r && r.width && r.bottom > 0 && r.top < window.innerHeight && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (hit && btn.contains(hit)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            btn.focus({ preventScroll: true });
            return;
          }
        }
        const pick = this.start();
        if (!pick) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        pick.focus({ preventScroll: true });
        return;
      }
      // Left and right stay out of the top bar (Up reaches it), and stay in it once there
      const bar = TOP_BAR;
      const inBar = !!focused.closest(bar);
      // Settings, two columns (the menu, and the page beside it): up and down stay in theirs or go up
      // to the top bar, and left and right stay in the row or cross to the other column. Down past a
      // page's last setting had dropped into the menu, and Left from a switch went to a control in
      // another row up the page
      const column = currentRoute() === "settings" && focused.closest('[class*="settings-content"] > *');
      const a0 = focused.getBoundingClientRect();
      const inColumn = (n) => {
        if (!column || !column.contains(n)) return !column || !!n.closest(bar) || !!this.DIRS[e.key][0];
        if (!this.DIRS[e.key][0]) return true;
        const r = n.getBoundingClientRect();
        return r.bottom > a0.top && r.top < a0.bottom;
      };
      const look = (within) => this.nearestSeen(focused, e, (n) => (!this.DIRS[e.key][0] || !!n.closest(bar) === inBar) && inColumn(n) && (!within || within.contains(n)));
      let next = this.listStep(focused, e);
      const listed = next !== undefined;
      if (!listed) next = look();
      // ...and Left back to the menu lands on the page it's showing
      if (column && e.key === "ArrowLeft" && next && !column.contains(next) && next.closest("nav")) {
        next = next.closest("nav").querySelector('a[class*="selected"]') || next;
      }
      // TV: the top bar is only for the top of the page. Lower rows can be off screen above, where
      // the search above can't see them
      if (IN_TV && next && !inBar && next.closest(bar) && this.DIRS[e.key][1] && this.scroller(focused, e)) next = null;
      if (!next && IN_TV) {
        // TV: nothing that way on screen. Stremio's own navigation would search the whole page
        // first (over half a second on a stick, mostly to find nothing): what can scroll that way
        // does, and the nearest thing is looked for again; otherwise the selection stays put.
        e.preventDefault();
        e.stopImmediatePropagation();
        const box = this.scroller(focused, e);
        if (!box) return;
        const [dx, dy] = this.DIRS[e.key];
        box.scrollBy({ left: dx * box.clientWidth * 0.6, top: dy * box.clientHeight * 0.6, behavior: "instant" });
        next = look(box);
      }
      if (!next) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (next === focused) return;
      if (next.tabIndex < 0) next.tabIndex = 0;
      next.focus({ preventScroll: true });
      // the billboard stays put; anything else slides into view only as far as needed
      // (a long list keeps its selection in the middle, so what comes next is always in sight)
      if (next.closest(".dx-hero") || next.closest(bar)) return;
      // TV, up or down into a row of titles: the whole row, its heading too, settles just under the
      // top bar (scroll-margin-top in the theme), so no heading is left half under the bar
      const row = IN_TV && this.DIRS[e.key][1] && !listed ? next.closest('[class*="board-row"], [class*="search-row"], .dxe-airing') : null;
      if (row) {
        row.scrollIntoView({ block: "start", behavior: SCROLL });
        next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: SCROLL });
      } else next.scrollIntoView({ block: listed && this.DIRS[e.key][1] ? "center" : "nearest", inline: "nearest", behavior: SCROLL });
    },

    // Where the remote starts on a screen, among what can be seen: the billboard, the first stream
    // or episode, or the first title; otherwise the top of the page before the top bar
    start() {
      const seen = this.onScreen(document.body);
      const top = (n) => n.getBoundingClientRect().top;
      return seen.find((n) => n.matches(".dx-hero .dx-btn"))
        || seen.filter((n) => n.matches(`${dpage.ITEM}, ${dpage.VIDEO}`)).sort((a, b) => top(a) - top(b))[0]
        || seen.find((n) => n.closest('[class*="meta-item-container"]'))
        || seen.find((n) => n.matches(".dx-next .is-primary"))
        || seen.filter((n) => !n.closest(TOP_BAR))
          .sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.top + ra.left / 4) - (rb.top + rb.left / 4); })[0]
        || seen[0];
    },

    // The nearest box around `from` that can still scroll the key's way (the page itself last)
    scroller(from, e) {
      const [dx, dy] = this.DIRS[e.key];
      for (let n = from.parentElement; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        const page = n === document.scrollingElement;
        const canY = dy && (page || /(auto|scroll)/.test(cs.overflowY)) && (dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 2 : n.scrollTop > 2);
        const canX = dx && (page || /(auto|scroll)/.test(cs.overflowX)) && (dx > 0 ? n.scrollLeft + n.clientWidth < n.scrollWidth - 2 : n.scrollLeft > 2);
        if (canY || canX) return n;
      }
      return null;
    },

    // Items of one list (same kind, same parent, stacked one way): the next one, on screen or not.
    // undefined when the focus isn't in such a list, or is at its end.
    listStep(focused, e) {
      const [dx, dy] = this.DIRS[e.key];
      const parent = focused.parentElement;
      const kind = (n) => (String(n.className).split(" ")[0] || "").replace(/-[A-Za-z0-9_]{5}$/, "");
      const k = kind(focused);
      if (!parent || !k) return undefined;
      // (in the order they're seen: the stream list is sorted on screen only, and in page order Up from
      // the top stream went down a row and the sort buttons above couldn't be reached)
      const items = [...parent.children].filter((n) => n.checkVisibility())
        .map((n) => ({ n, r: n.getBoundingClientRect() }))
        .sort((x, y) => (Math.abs(x.r.top - y.r.top) < 4 ? x.r.left - y.r.left : x.r.top - y.r.top))
        .map((x) => x.n);
      const i = items.indexOf(focused);
      if (items.length < 2 || i < 0 || items.some((n) => kind(n) !== k)) return undefined;
      const a = focused.getBoundingClientRect();
      const b = items[i + 1 < items.length ? i + 1 : i - 1].getBoundingClientRect();
      const vertical = Math.abs(b.left - a.left) < 4 && Math.abs(b.top - a.top) >= a.height / 2;
      const horizontal = Math.abs(b.top - a.top) < 4 && Math.abs(b.left - a.left) >= a.width / 2;
      if ((vertical && dy) || (horizontal && dx)) return items[i + (dy || dx)];
      return undefined;
    },

    // Everything that can take focus and can be seen right now (a dialog covers what's behind it)
    onScreen(focused) {
      return this.inView(focused).filter((n) => this.seen(n));
    },

    // What can take focus and lies within the screen (covered or not)
    inView(focused) {
      const sel = 'a[href], button:not([disabled]), input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';
      const out = [];
      for (const n of document.querySelectorAll(sel)) {
        if (n === focused || n.contains(focused) || n.closest(".dx-keyshield, .dx-arrow")) continue;
        const r = n.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.right <= 0 || r.top >= window.innerHeight || r.left >= window.innerWidth) continue;
        out.push(n);
      }
      return out;
    },

    // Not covered by anything: the page shows it at its middle or a corner
    seen(n) {
      const r = n.getBoundingClientRect();
      const points = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 3, r.top + 3], [r.right - 3, r.bottom - 3]];
      return points.some(([x, y]) => { const hit = document.elementFromPoint(x, y); return hit && (hit === n || n.contains(hit)); });
    },

    // nearest() among what can be seen. Only the nearest few are checked for being covered: checking
    // every button on the page took a TV stick a fifth of a second per press.
    nearestSeen(focused, e, keep) {
      const pool = this.inView(focused).filter(keep);
      for (;;) {
        const best = this.nearest(pool, focused, e);
        if (!best || this.seen(best)) return best;
        pool.splice(pool.indexOf(best), 1);
      }
    },

    // Stremio leaves much out of keyboard reach: its top bar (Home, Discover…, fullscreen,
    // profile), settings toggles and choices, and more. Anything that isn't part of something
    // reachable already (a title's inner buttons, say) is let in.
    reach() {
      for (const n of document.querySelectorAll('#app [tabindex="-1"]')) {
        if (n.parentElement && !n.matches(".dx-arrow") && !n.parentElement.closest('a[href], [tabindex="0"], [class*="player-container"]')) n.tabIndex = 0;
      }
    },

    // Fields keep the arrows they use: text boxes their caret (left/right), text areas everything,
    // sliders left/right. Up/down leave a one-line field; a dropdown is left with any arrow.
    keeps(t, key) {
      if (!t || !t.tagName) return false;
      if (t.isContentEditable || t.tagName === "TEXTAREA") return true;
      if (t.tagName !== "INPUT") return false;
      if (/^(checkbox|radio|button|submit|reset|color|file)$/.test(t.type) || t.readOnly) return false;
      return key === "ArrowLeft" || key === "ArrowRight";
    },

    DIRS: { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] },

    // Focus a title's link without the browser's instant jump; scrolling is done smoothly by the caller
    go(card, e) {
      const link = card && card.querySelector('a[href], [tabindex]');
      if (!link) return false;
      e.preventDefault();
      e.stopImmediatePropagation();
      link.focus({ preventScroll: true });
      return true;
    },

    cards(track) {
      return [...track.children].filter((n) => n.matches('[class*="meta-item-container"]') && n.offsetWidth > 0);
    },

    // Where a title rests: a neighbour's open hover card pushes it aside for a moment
    rest(card) {
      const r = card.getBoundingClientRect();
      let shift = 0;
      if (card.dataset.dxPushed) try { shift = new DOMMatrixReadOnly(getComputedStyle(card).transform).m41 || 0; } catch (_) { /* no transform */ }
      return { left: r.left - shift, right: r.right - shift, top: r.top, bottom: r.bottom, width: r.width, height: r.height, x: r.left - shift + r.width / 2, y: r.top + r.height / 2 };
    },

    // The part of a row its titles show in (inside the gutters)
    view(track) {
      const r = track.getBoundingClientRect();
      const cs = getComputedStyle(track);
      return { left: r.left + (parseFloat(cs.paddingLeft) || 0), right: r.right - (parseFloat(cs.paddingRight) || 0) };
    },

    rows() {
      const rows = [...carouselRows()].filter((row) => row.offsetParent && row.querySelector(':scope > [class*="meta-items-container"] > [class*="meta-item-container"]'));
      // Customise Home moves rows on screen only: their page order is still Stremio's
      return homeLayout.active() ? rows.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top) : rows;
    },

    // The hover card's buttons (play, My List, more info, trailer sound and full screen)
    previewButtons() {
      const el = preview.el;
      if (!el || !el.classList.contains("is-open")) return [];
      return [...el.querySelectorAll("button")].filter((b) => b.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    },

    // The nearest of `items` from `here` in the key's direction
    nearest(items, here, e) {
      const [dx, dy] = this.DIRS[e.key];
      const a = here.getBoundingClientRect();
      let best = null;
      let bestScore = Infinity;
      for (const n of items) {
        if (n === here) continue;
        const r = n.getBoundingClientRect();
        // wholly that way (a hair of overlap allowed), then how far: the gap between the two, and
        // how far off to the side it sits (nothing when they overlap side-on)
        if (dx > 0 ? r.left < a.right - 4 : dx < 0 ? r.right > a.left + 4 : dy > 0 ? r.top < a.bottom - 4 : r.bottom > a.top + 4) continue;
        const along = Math.max(0, dx > 0 ? r.left - a.right : dx < 0 ? a.left - r.right : dy > 0 ? r.top - a.bottom : a.top - r.bottom);
        const across = dx ? Math.max(0, r.top - a.bottom, a.top - r.bottom) : Math.max(0, r.left - a.right, a.left - r.right);
        const score = along + across * 3;
        if (score < bestScore) { bestScore = score; best = n; }
      }
      return best;
    },

    fromPreview(focused, e) {
      const card = preview.card;
      if (e.key === "Escape") {
        // back to the title, rather than Stremio's back
        if (card && this.go(card, e)) return;
      }
      if (!this.DIRS[e.key]) return;
      const next = this.nearest(this.previewButtons(), focused, e);
      e.preventDefault();
      e.stopImmediatePropagation();
      if (next) {
        next.focus({ preventScroll: true });
        return;
      }
      if (!card || !card.isConnected) return;
      if (e.key === "ArrowUp") this.go(card, e);
      else if (e.key === "ArrowDown") {
        const rows = this.rows();
        const row = card.closest('[class*="meta-row-container"]');
        const target = rows[rows.indexOf(row) + 1];
        if (target) this.toRow(target, this.rest(card).x, e);
      }
    },

    // Player: the arrows seek and change the volume as usual. Enter steps into the controls (Stremio
    // leaves them out of keyboard reach); there the arrows move between buttons and through their
    // menus, Enter presses, and Escape steps back out (rather than leaving the player).
    PLAYER_ITEMS: '[class*="control-bar-button-"], [class*="control-bar-buttons-menu-button-"], [class*="player-button-"], .dx-seek[role="button"], .dxp-player-btn, [class*="menu-layer"] [tabindex], [class*="menu-layer"] [class*="button-container"]',

    // (hidden controls still count: they're on their way back as the keyboard wakes them)
    playerItems(root, menu) {
      return [...(menu || root).querySelectorAll(this.PLAYER_ITEMS)].filter((n) => (menu || !n.closest('[class*="menu-layer"]')) && n.checkVisibility() && n.getBoundingClientRect().width > 0);
    },

    // Controls show while the pointer moves: keep them up while the keyboard is in them
    wake(root) {
      const r = root.getBoundingClientRect();
      root.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    },

    player(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || keys.typing(e)) return;
      const root = document.querySelector('[class*="player-container"]');
      if (!root) return;
      const at = document.activeElement;
      const menu = root.querySelector('[class*="menu-layer"]');
      const inside = at && at !== document.body && root.contains(at) && at.matches(this.PLAYER_ITEMS);
      const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      if (!inside) {
        if (e.key !== "Enter") return;
        const first = this.playerItems(root, null).find((n) => n.matches('[class*="control-bar-button-"]'));
        if (!first) return;
        stop();
        this.wake(root);
        first.tabIndex = 0;
        first.focus({ preventScroll: true });
        return;
      }
      if (e.key === "Escape") {
        stop();
        if (menu && this.opener && this.opener.isConnected) {
          this.opener.click();
          this.opener.focus({ preventScroll: true });
        } else at.blur();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        stop();
        this.wake(root);
        if (!at.closest('[class*="menu-layer"]')) this.opener = at;
        at.click();
        // A menu that opens gets the keyboard; one that closes hands it back to its button
        setTimeout(() => {
          const open = root.querySelector('[class*="menu-layer"]');
          if (open && !open.contains(document.activeElement)) {
            const items = this.playerItems(root, open);
            const pick = items.find((n) => /selected|active|checked/.test(n.className)) || items[0];
            if (pick) pick.focus({ preventScroll: true });
          } else if (!open && (!document.activeElement || document.activeElement === document.body) && this.opener && this.opener.isConnected) {
            this.opener.focus({ preventScroll: true });
          }
        }, 120);
        return;
      }
      if (!this.DIRS[e.key]) return;
      stop();
      this.wake(root);
      const next = this.nearest(this.playerItems(root, at.closest('[class*="menu-layer"]')), at, e);
      if (next) {
        if (next.tabIndex < 0) next.tabIndex = 0;
        next.focus({ preventScroll: true });
      } else if (e.key === "ArrowUp" && !menu) at.blur();
    },

    fromCard(card, e) {
      const track = card.parentElement;
      const [dx, dy] = this.DIRS[e.key];
      // The open hover card's buttons sit below the title: Down steps into them
      if (dy > 0 && preview.card === card && preview.el && preview.el.classList.contains("is-open")) {
        const first = preview.el.querySelector(".dx-preview-actions button");
        if (first) {
          e.preventDefault();
          e.stopImmediatePropagation();
          first.focus({ preventScroll: true });
          return;
        }
      }
      const row = track && track.parentElement && track.parentElement.closest('[class*="meta-row-container"]');
      const carousel = row && [...carouselRows()].includes(row);
      if (carousel) {
        if (dx) {
          const list = this.cards(track);
          const next = list[list.indexOf(card) + dx];
          if (!next) {
            // the end of the row: its See All (the whole catalog), otherwise stay put rather than
            // wander off to something else
            e.preventDefault();
            e.stopImmediatePropagation();
            const all = dx > 0 && row.querySelector('[class*="see-all-container"]');
            if (all) all.focus({ preventScroll: true });
            return;
          }
          this.go(next, e);
          // Past the edge, the row turns to its next page, the same as its arrows
          const v = this.view(track);
          const r = this.rest(next);
          if (r.right > v.right + 2 || r.left < v.left - 2) page(row, dx);
          return;
        }
        const rows = this.rows();
        const target = rows[rows.indexOf(row) + dy];
        if (dy > 0) homeRows.ahead(rows.indexOf(row) + 1);
        if (target) {
          this.toRow(target, this.rest(card).x, e);
          return;
        }
        if (dy < 0 && rows.indexOf(row) === 0) {
          const btn = heroButton();
          if (btn) {
            e.preventDefault();
            e.stopImmediatePropagation();
            btn.focus({ preventScroll: true });
            btn.closest(".dx-hero").scrollIntoView({ block: "start", behavior: SCROLL });
            return;
          }
        }
        // TV: past the first or last row, whatever else is that way (the search box, See All…)
        return IN_TV ? false : undefined;
      }
      // A grid (Discover, Library): the nearest title that way, on screen or not
      const here = this.rest(card);
      let best = null;
      let bestScore = Infinity;
      for (const n of this.cards(track)) {
        if (n === card) continue;
        const r = this.rest(n);
        const along = dx ? (r.x - here.x) * dx : (r.y - here.y) * dy;
        const across = dx ? Math.abs(r.y - here.y) : Math.abs(r.x - here.x);
        if (along < (dx ? here.width : here.height) / 2) continue;
        if (dx && across > here.height / 2) continue;
        const score = along + across * 2;
        if (score < bestScore) { bestScore = score; best = n; }
      }
      if (best && this.go(best, e)) {
        best.scrollIntoView({ block: "nearest", inline: "nearest", behavior: SCROLL });
        return;
      }
      if (!best && dy < 0 && this.filterRows(track).length) {
        // Up off the grid's first row: its filters. A held Up stops at the first row (it used to run
        // on into the filters and the top bar); the column is kept for the way back down.
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        this.gridColumn = { track, x: here.x };
        const rows = this.filterRows(track);
        this.toFilter(rows[rows.length - 1], here.x);
        return;
      }
      if (!best && IN_TV) {
        // the end of a grid row stays put, rather than jumping to a title in another row
        if (dx) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        return false;
      }
    },

    // A grid's filters (Library, Discover): Stremio's type menu and sort chips, then dx.bi's own
    // sort buttons and genre menu. Each is a row of its own: left and right stay in it, up and down
    // move between them, and down from the last goes back to the grid in the column it was left from.
    FILTERS: '[class*="selectable-inputs-container"], .dxl-tools',

    filterRows(track) {
      const page = track.closest('[class*="library-container"], [class*="discover-container"]');
      if (!page) return [];
      return [...page.querySelectorAll(this.FILTERS)].filter((r) => r.checkVisibility() && this.filterItems(r).length);
    },

    filterItems(row) {
      return [...row.querySelectorAll('a[href], button:not([disabled]), select, input:not([type="hidden"]), [tabindex]:not([tabindex="-1"])')]
        .filter((n) => !n.closest(".dx-keyshield, [role=\"listbox\"]") && n.checkVisibility() && n.getBoundingClientRect().width > 1 && !n.parentElement.closest('[tabindex]:not([tabindex="-1"]), button, a[href]'))
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    },

    toFilter(row, x) {
      const items = this.filterItems(row);
      let pick = items[0];
      for (const n of items) {
        const r = n.getBoundingClientRect(), p = pick.getBoundingClientRect();
        if (Math.abs(r.left + r.width / 2 - x) < Math.abs(p.left + p.width / 2 - x)) pick = n;
      }
      if (!pick) return false;
      if (pick.tabIndex < 0) pick.tabIndex = 0;
      pick.focus({ preventScroll: true });
      pick.scrollIntoView({ block: "nearest", inline: "nearest", behavior: SCROLL });
      return true;
    },

    // A choice picked in a filter menu: Stremio redraws the page, and the selection goes back to the menu
    afterPick(e) {
      const focused = document.activeElement;
      const row = this.on && e.key === "Enter" && focused && focused.closest && focused.closest('[role="listbox"]') && focused.closest(this.FILTERS);
      if (row) {
        const menus = () => [...document.querySelectorAll('#app [class*="library-container"] [aria-haspopup="listbox"], #app [class*="discover-container"] [aria-haspopup="listbox"]')];
        // (Discover has several menus: back to the one used)
        const which = Math.max(0, menus().indexOf(focused.closest('[role="listbox"]').parentElement.querySelector('[aria-haspopup="listbox"]')));
        for (const ms of [120, 400, 900]) setTimeout(() => {
          const btn = menus()[which];
          // (Stremio leaves the focus on the page's container, or nowhere)
          const at = document.activeElement;
          if (btn && (!at || at === document.body || at.contains(btn))) btn.focus({ preventScroll: true });
        }, ms);
      }
    },

    fromFilters(focused, e) {
      const row = focused.closest(this.FILTERS);
      const [dx, dy] = this.DIRS[e.key] || [0, 0];
      if (!row || (!dx && !dy)) return false;
      const page = row.closest('[class*="library-container"], [class*="discover-container"]');
      const track = page && page.querySelector('[class*="meta-items-container"]');
      if (!track) return false;
      // An open menu (Stremio's type menu): up and down go through its choices, OK picks one
      const open = row.querySelector('[aria-expanded="true"]');
      const list = open && open.parentElement.querySelector('[role="listbox"]');
      if (list) {
        const options = [...list.querySelectorAll('[role="option"], [aria-selected]')].filter((n) => n.checkVisibility());
        const at = options.findIndex((n) => n === focused || n.contains(focused));
        const step = (n) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!n) return true;
          if (n.tabIndex < 0) n.tabIndex = 0;
          n.focus({ preventScroll: true });
          n.scrollIntoView({ block: "nearest", behavior: SCROLL });
          return true;
        };
        if (at >= 0) {
          if (dx) return step(null);
          return step(at + dy >= 0 ? options[at + dy] : open);
        }
        if (focused === open && dy > 0) return step(options.find((n) => n.getAttribute("aria-selected") === "true") || options[0]);
        // anywhere else: the menu closes and the move goes ahead
        open.click();
      }
      const rows = this.filterRows(track);
      const i = rows.indexOf(row);
      if (i < 0) return false;
      const r = focused.getBoundingClientRect();
      const x = r.left + r.width / 2;
      if (dx) {
        const items = this.filterItems(row);
        const at = items.findIndex((n) => n === focused || n.contains(focused));
        const next = items[at + dx];
        e.preventDefault();
        e.stopImmediatePropagation();
        if (next) {
          if (next.tabIndex < 0) next.tabIndex = 0;
          next.focus({ preventScroll: true });
          next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: SCROLL });
        }
        return true;
      }
      // up from the first row: the top bar, as anywhere else
      if (dy < 0 && i === 0) return false;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (rows[i + dy]) return this.toFilter(rows[i + dy], x) || true;
      const cards = this.cards(track);
      if (!cards.length) return true;
      const top = Math.min(...cards.map((n) => this.rest(n).top));
      const first = cards.filter((n) => Math.abs(this.rest(n).top - top) < 4);
      const want = this.gridColumn && this.gridColumn.track === track ? this.gridColumn.x : x;
      let pick = first[0];
      for (const n of first) if (Math.abs(this.rest(n).x - want) < Math.abs(this.rest(pick).x - want)) pick = n;
      if (this.go(pick, e)) pick.scrollIntoView({ block: "nearest", inline: "nearest", behavior: SCROLL });
      return true;
    },

    // Into another row: the title nearest the one you were on, among those it shows
    toRow(row, x, e) {
      const track = row.querySelector(':scope > [class*="meta-items-container"]');
      const list = this.cards(track);
      const v = this.view(track);
      const shown = list.filter((n) => { const r = this.rest(n); return r.left >= v.left - 2 && r.right <= v.right + 2; });
      const pool = shown.length ? shown : list;
      let pick = pool[0];
      if (x != null) {
        for (const n of pool) if (Math.abs(this.rest(n).x - x) < Math.abs(this.rest(pick).x - x)) pick = n;
      }
      if (!this.go(pick, e)) return false;
      // TV: the row settles just under the top bar, its heading in sight (scroll-margin-top in the
      // theme); centred, the row above was left half under the bar
      row.scrollIntoView({ block: IN_TV ? "start" : "center", behavior: SCROLL });
      return true;
    },

    focus(e) {
      if (!this.on || !(e.target instanceof Element)) return;
      if (preview.el && preview.el.contains(e.target)) return;
      preview.onFocus(e.target.closest('[class*="meta-item-container"]'));
    },

    // A scroll closes the hover card; when the keyboard caused it (a row scrolling its highlighted
    // title into view), the card comes back once the row settles
    onScroll() {
      if (!this.on) return;
      const card = document.activeElement && document.activeElement.closest && document.activeElement.closest('[class*="meta-item-container"]');
      if (card) preview.onFocus(card);
    },

    // Whatever lights up under the mouse lights up the same way when the keyboard selects it:
    // every hover style of Stremio's (and any theme's) gets a :focus-visible twin. dx.bi's own
    // styles already have theirs. Built once, the first time the keyboard is used.
    looks() {
      const sheets = [...document.styleSheets].filter((sh) => !(sh.ownerNode && /^dx-/.test(sh.ownerNode.id || "")));
      if (this.looked === sheets.length) return;
      this.looked = sheets.length;
      const out = [];
      const twin = (rules, wrap) => {
        for (const rule of rules) {
          if (rule.cssRules && rule.media) {
            twin(rule.cssRules, (css) => wrap(`@media ${rule.media.mediaText} { ${css} }`));
            continue;
          }
          const sel = rule.selectorText;
          if (!sel || !sel.includes(":hover")) continue;
          const parts = [];
          let depth = 0, cur = "";
          for (const ch of sel) {
            if (ch === "(") depth++;
            if (ch === ")") depth--;
            if (ch === "," && !depth) { parts.push(cur); cur = ""; } else cur += ch;
          }
          parts.push(cur);
          const twins = parts.filter((p) => p.includes(":hover") && !p.includes(":not(")).map((p) => p.replace(/:hover/g, ":focus-visible").trim());
          if (twins.length) out.push(wrap(`${twins.join(", ")} { ${rule.style.cssText} }`));
        }
      };
      for (const sh of sheets) {
        try { twin(sh.cssRules, (css) => css); } catch (_) { /* a sheet from another origin: skip it */ }
      }
      let el = document.getElementById("dx-focus-style");
      if (!el) {
        el = document.createElement("style");
        el.id = "dx-focus-style";
        document.head.append(el);
      }
      el.textContent = out.join("\n");
    },

    clear() {
      if (!this.shield) return;
      // the hover card steps aside too, or the titles it covers couldn't be reached
      if (preview.el) preview.el.style.pointerEvents = "none";
      this.shield.style.display = "none";
      clearTimeout(this.solidTimer);
      this.solidTimer = setTimeout(() => this.solid(), 0);
    },

    solid() {
      if (this.shield) this.shield.style.display = "";
      if (preview.el) preview.el.style.pointerEvents = "";
    },

    // A clear layer over the app takes the resting pointer's place: the title under it loses its
    // hover, and the cursor is hidden without restyling the page
    enter() {
      this.on = true;
      this.from = null;
      ensureExtrasStyle();
      this.looks();
      // A TV has no mouse to hide: and stepping the shield aside on every press redrew the whole
      // screen a second time
      if (IN_TV) return;
      const el = document.createElement("div");
      el.className = "dx-keyshield";
      el.addEventListener("pointermove", (e) => {
        // the page moving under a still pointer also sends moves, and a resting mouse can drift a
        // pixel or two: only a real move counts
        if (!this.from) this.from = { x: e.screenX, y: e.screenY };
        else if (Math.abs(e.screenX - this.from.x) + Math.abs(e.screenY - this.from.y) > 12) this.exit();
      });
      el.addEventListener("wheel", (e) => {
        e.preventDefault();
        this.exit();
        wheelScroll(document.elementFromPoint(e.clientX, e.clientY), e);
      }, { passive: false });
      // a click without moving first still lands where it was aimed
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.exit();
        const at = document.elementFromPoint(e.clientX, e.clientY);
        window.addEventListener("pointerup", (up) => {
          if (at && at === document.elementFromPoint(up.clientX, up.clientY)) at.click();
        }, { once: true, capture: true });
      });
      document.body.append(el);
      this.shield = el;
    },

    exit() {
      if (!this.on) return;
      this.on = false;
      if (this.shield) this.shield.remove();
      this.shield = null;
      // a card the keyboard opened gives way to whatever the mouse points at next
      if (preview.card) preview.scheduleClose();
    },
  };

