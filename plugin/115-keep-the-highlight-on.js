  // ---------------------------------------------------------------------------
  // TV: something is always highlighted. Opening a title, going Back, hiding a title or a page
  // drawing itself again took away what the remote was on, and nothing was lit until the next press
  // (which then started from the top of the page). Each screen's last place is kept, so Back returns
  // to the title you opened.
  // ---------------------------------------------------------------------------
  const highlight = {
    spots: new Map(), // address → { el, href, x, y }
    DIALOGS: '.dxe-modal, .dxtv-modal, .dxe-who, .dxe-report, .dxe-theatre, .dxp-panel.is-open, .dxp-joining.is-on, .dx-still, [class*="modal-container"], [class*="menu-container"], [role="listbox"]',
    since: 0,
    tries: 0,
    timer: 0,
    pointer: -Infinity,
    landed: false, // Home's first highlight is settled
    lit: null, // known to be a real highlight: not measured again on every check

    start() {
      // (the phone apps draw their own screens; this page is out of sight there)
      if (!IN_TV || document.documentElement.classList.contains("dx-phone")) return;
      document.addEventListener("focusin", highlight.onFocus, true);
      window.addEventListener("pointermove", highlight.onPointer, { passive: true });
      this.timer = setInterval(() => this.check(), 250);
    },

    stop() {
      clearInterval(this.timer);
      document.removeEventListener("focusin", highlight.onFocus, true);
      window.removeEventListener("pointermove", highlight.onPointer);
    },

    onPointer: () => { highlight.pointer = performance.now(); },
    onFocus: (e) => highlight.keep(e.target),

    keep(el) {
      this.since = 0;
      this.tries = 0;
      this.lit = this.nowhere(el) ? null : el;
      // a preview card's button goes when the card closes: the title it belongs to stays
      if (preview.el && preview.el.contains(el)) el = preview.card && preview.card.querySelector("a[href], [tabindex]");
      // (nor is Try again a place to come back to: the page it brings starts afresh)
      if (!el || this.nowhere(el) || el.closest(this.DIALOGS) || el.closest(".dx-next")) return;
      const r = el.getBoundingClientRect();
      this.spots.delete(location.hash);
      this.spots.set(location.hash, { el, href: el.getAttribute("href"), x: r.left + r.width / 2, y: r.top + r.height / 2 });
      if (this.spots.size > 20) this.spots.delete(this.spots.keys().next().value);
    },

    // Nothing highlighted: no focus, or focus on Stremio's page container (the size of the screen)
    nowhere(el) {
      if (!el || el === document.body) return true;
      const r = el.getBoundingClientRect();
      return r.width >= window.innerWidth * 0.8 && r.height >= window.innerHeight * 0.6;
    },

    check() {
      if (!this.landed) this.land();
      if (this.lit && document.activeElement === this.lit) return;
      const route = currentRoute();
      // (an air mouse is moving its own pointer: no highlight until a direction is pressed)
      if (!this.nowhere(document.activeElement) || route === "player" || document.hidden || this.pointer > keyNav.lastPress || document.querySelector(".dx-splash")) {
        this.since = 0;
        return;
      }
      const now = performance.now();
      if (!this.since) this.since = now;
      // Stremio's own moves come first, and a title's streams or episodes are worth a short wait
      const page = this.spots.get(location.hash);
      const loading = !page && route === "detail" && !document.querySelector(`${dpage.ITEM}, ${dpage.VIDEO}`);
      if (now - this.since < (loading ? 4000 : 240) + this.tries * 1000) return;
      if (this.tries < 5) this.tries++;
      const next = this.pick(page);
      // (only the top bar so far: the page itself is still being drawn)
      if (!next || (next.closest(TOP_BAR) && !(page && page.el === next) && now - this.since < 4000)) return;
      if (next.tabIndex < 0) next.tabIndex = 0;
      next.focus({ preventScroll: true });
      if (!next.closest(".dx-hero")) next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    },

    // A slow TV has the top bar or a poster up before Home's billboard: Play takes over when it
    // comes, unless something has been pressed by then
    land() {
      if (keyNav.lastPress > -Infinity || this.pointer > -Infinity || currentRoute() !== "board") return void (this.landed = true);
      const play = heroButton();
      if (!play || document.querySelector(".dx-splash") || this.dialog()) return;
      play.focus({ preventScroll: true });
      if (document.activeElement !== play) return; // (still fading in: the next check tries again)
      this.landed = true;
      play.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    },

    dialog() {
      return [...document.querySelectorAll(this.DIALOGS)].some((n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    },

    pick(spot) {
      const drawn = (n) => n.isConnected && n.checkVisibility({ visibilityProperty: true });
      if (!spot || this.dialog()) return keyNav.start();
      if (drawn(spot.el)) return spot.el;
      const far = (n) => { const r = n.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - spot.x, r.top + r.height / 2 - spot.y); };
      const nearest = (list) => list.reduce((a, b) => (a && far(a) <= far(b) ? a : b), null);
      // the same title drawn again, else whatever took its place
      return nearest(spot.href ? [...document.querySelectorAll(`#app a[href="${CSS.escape(spot.href)}"]`)].filter(drawn) : [])
        || nearest(keyNav.onScreen(document.body).filter((n) => !n.closest(TOP_BAR)))
        || keyNav.start();
    },
  };

