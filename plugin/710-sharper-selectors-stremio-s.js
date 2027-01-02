  // ---------------------------------------------------------------------------
  // Sharper selectors (dx.bi TV). Stremio's class names carry a build hash ("meta-row-xtlB1"), so the
  // theme names them by what they contain ([class*="meta-row"]). A browser can't sort such rules by
  // class: for every element it checks each of them, walking up the whole page doing text matching,
  // and on a TV stick that made a full restyle take about a second (a freeze on every row change).
  // Here each of those parts becomes the real class names Stremio's own stylesheet uses, once; the
  // result is kept for the next start, for as long as Stremio's build and dx.bi's styles stay the same.
  // ---------------------------------------------------------------------------

  const sharpen = {
    done: new WeakSet(),
    timer: null,
    classes: null,
    found: new Map(),

    // Stremio's stylesheet (its address changes with each Stremio build)
    stremioSheet() {
      return [...document.styleSheets].find((s) => s.href && /\/styles\/main\.css/.test(s.href));
    },

    // Fill a dx.bi style element: sharpened from an earlier start when there's a copy for this exact
    // text and Stremio build, otherwise as it is (and sharpened shortly)
    fill(el, css) {
      {
        try {
          const saved = JSON.parse(localStorage.getItem(`dxbi.sharp.${el.id}`) || "null");
          const main = this.stremioSheet();
          if (saved && main && saved.from === this.stamp(css, main)) {
            el.dataset.dxSharp = "1";
            el.textContent = saved.css;
            return;
          }
        } catch (_) { /* nothing saved */ }
        el.dataset.dxSharp = "todo";
        this.soon();
      }
      el.textContent = css;
    },

    stamp(css, main) {
      let h = 0;
      for (let i = 0; i < css.length; i++) h = (Math.imul(h, 31) + css.charCodeAt(i)) | 0;
      return `${main.href}|${navigator.userAgent}|${css.length}|${h}`;
    },

    soon() {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.run(), 300);
    },

    run() {
      const main = this.stremioSheet();
      let rules;
      try { rules = main && main.cssRules; } catch (_) { /* not readable */ }
      if (!rules) {
        this.soon();
        return;
      }
      // Only the styles it can keep a copy of: changing any stylesheet restyles the whole page
      for (const el of document.querySelectorAll('style[data-dx-sharp="todo"]')) {
        const sheet = el.sheet;
        if (!sheet) {
          this.soon();
          continue;
        }
        if (this.done.has(sheet)) continue;
        this.done.add(sheet);
        const original = el.textContent;
        let changed = false;
        try { changed = this.rules(sheet.cssRules); } catch (_) { /* leave it as it is */ }
        el.dataset.dxSharp = "1";
        if (!changed) continue;
        try {
          const css = [...sheet.cssRules].map((r) => r.cssText).join("\n");
          localStorage.setItem(`dxbi.sharp.${el.id}`, JSON.stringify({ from: this.stamp(original, main), css }));
        } catch (_) { /* storage full: it's redone next start */ }
      }
    },

    // Every class name Stremio's stylesheet, dx.bi's styles and the page use
    known() {
      if (this.classes) return this.classes;
      const set = new Set();
      const add = (text) => { for (const m of text.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) set.add(m[1]); };
      const walk = (list) => { for (const r of list) { if (r.selectorText) add(r.selectorText); if (r.cssRules) walk(r.cssRules); } };
      for (const s of document.styleSheets) {
        try { walk(s.cssRules); } catch (_) { /* another site's sheet */ }
      }
      for (const el of document.querySelectorAll("[class]")) for (const c of el.classList) set.add(c);
      return (this.classes = [...set]);
    },

    // The class names a [class*="…"] (or [class="…"]) can stand for
    matches(op, value) {
      const k = op + value;
      if (!this.found.has(k)) this.found.set(k, this.known().filter((c) => (op === "*" ? c.includes(value) : c === value)));
      return this.found.get(k);
    },

    rules(list) {
      let changed = false;
      for (const r of list) {
        if (r.cssRules) changed = this.rules(r.cssRules) || changed;
        if (!r.selectorText) continue;
        const next = splitTop(r.selectorText, ",").flatMap((s) => this.selector(s.trim())).join(", ");
        if (next !== r.selectorText) {
          r.selectorText = next;
          changed = true;
        }
      }
      return changed;
    },

    // One selector: each part's [class*="…"] becomes its class names (one selector per combination,
    // up to 48), the last part first (it decides which elements are checked at all)
    selector(sel) {
      const parts = selectorParts(sel);
      let combos = [parts];
      for (let i = parts.length - 1; i >= 0; i -= 2) {
        const options = this.compound(parts[i]);
        if (!options || combos.length * options.length > 48) continue;
        combos = combos.flatMap((c) => options.map((o) => c.map((p, j) => (j === i ? o : p))));
      }
      return combos.map((c) => c.join(""));
    },

    // A part's first [class…] outside :not()/:is()/:has(), as each of its class names (null: leave it)
    compound(part) {
      const re = /\[class(\*?)=(?:"([^"]+)"|'([^']+)'|([^\]\s]+))\]/y;
      let depth = 0;
      for (let i = 0; i < part.length; i++) {
        const ch = part[i];
        if (ch === "(") depth++;
        else if (ch === ")") depth--;
        else if (ch === "[" && !depth) {
          re.lastIndex = i;
          const m = re.exec(part);
          if (!m) continue;
          const names = this.matches(m[1] || "=", m[2] || m[3] || m[4]);
          if (!names.length || names.length > 12) return null;
          return names.map((n) => part.slice(0, i) + "." + CSS.escape(n) + part.slice(i + m[0].length));
        }
      }
      return null;
    },
  };

  // Split at `sep` where it's outside brackets, parentheses and quotes
  function splitTop(text, sep) {
    const out = [];
    let depth = 0, quote = null, from = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quote) {
        if (ch === "\\") i++;
        else if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "(" || ch === "[") depth++;
      else if (ch === ")" || ch === "]") depth--;
      else if (!depth && ch === sep) {
        out.push(text.slice(from, i));
        from = i + 1;
      }
    }
    out.push(text.slice(from));
    return out;
  }

  // A selector as [part, combinator, part, …] (combinators with their spaces, e.g. " > ")
  function selectorParts(sel) {
    const out = [];
    let depth = 0, quote = null, cur = "";
    for (let i = 0; i < sel.length; i++) {
      const ch = sel[i];
      if (quote) {
        cur += ch;
        if (ch === "\\") cur += sel[++i];
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "(" || ch === "[") depth++;
      else if (ch === ")" || ch === "]") depth--;
      if (!depth && /[\s>+~]/.test(ch)) {
        let comb = ch.trim();
        while (i + 1 < sel.length && /[\s>+~]/.test(sel[i + 1])) comb = sel[++i].trim() || comb;
        out.push(cur, comb ? ` ${comb} ` : " ");
        cur = "";
        continue;
      }
      cur += ch;
    }
    out.push(cur);
    return out;
  }

  // The theme ships inside the plugin, so installing dx.bi alone gives the whole look. It's used only
  // while no theme is applied (Enhanced's "Default"): applying the dx.bi theme file, or any other
  // theme, takes over from it.
  const builtInTheme = {
    el: null,

    ensure() {
      // dx.bi's row arrows and page dots are laid out by the dx.bi theme. Without it (built-in look off,
      // or another theme) they sat in the page as tall empty blocks under each row: hidden unless a theme
      // styles them (:where() weighs nothing, so any theme's rule wins). Report EVUDQG
      if (!document.getElementById("dx-base-style")) {
        const base = document.createElement("style");
        base.id = "dx-base-style";
        // Stremio's own billboard (Settings → Interface → Show Spotlight, Nov 2026) under dx.bi's: two
        // big screens on Home (report SW7VPE). With dx.bi's billboard off, Stremio's shows as usual.
        base.textContent = ":where(.dx-arrow, .dx-row-pages) { display: none; } .dx-hero ~ [class*=\"board-spotlight-\"] { display: none !important; }";
        document.head.prepend(base);
      }
      const link = document.getElementById("activeTheme");
      // A theme that's selected but whose file is gone (or won't load) counts as no theme
      if (link && !link.dataset.dxWatched) {
        link.dataset.dxWatched = "1";
        link.addEventListener("error", () => { link.dataset.dxFailed = "1"; this.ensure(); }, { once: true });
      }
      const want = settings.builtInTheme && (!link || link.dataset.dxFailed === "1");
      if (!want) {
        if (this.el) this.el.remove();
        this.el = null;
        return;
      }
      if (!this.el) {
        this.el = document.createElement("style");
        this.el.id = "dx-builtin-theme";
        sharpen.fill(this.el, bundledThemeCss());
      }
      // Sit where a theme link would, ahead of dx.bi's own extra styles
      const first = document.head.querySelector('style[id^="dx-"]:not(#dx-builtin-theme)');
      if (this.el.parentNode !== document.head || (first && this.el.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_PRECEDING)) {
        document.head.insertBefore(this.el, first || null);
      }
    },
  };

  // Save watch time and pending data when the app closes or reloads
  function onLeave() {
    stats.flush();
    store.flush();
  }

  function start() {
    // Windows needs a few rendering workarounds in the theme (see "WINDOWS" there)
    if (/Windows/i.test(navigator.userAgent)) document.documentElement.classList.add("dx-win");
    // …and dx.bi TV's lighter version of the look (see "WINDOWS AND TV" in the theme)
    if (IN_TV) document.documentElement.classList.add("dx-tv");
    // …and the dx.bi app's (its window has its own buttons: see "THE DX.BI APP" in the theme)
    if (IN_APP) document.documentElement.classList.add("dx-app");
    // …and the app's picture-in-picture window (see miniPlayer)
    nameLanguage();
    miniPlayer.init();
    // loadSettings applies the cached settings synchronously, so the intro sees the right accent/sound
    const loading = loadSettings();
    splash();
    loading.finally(scheduleSync);
    // Stremio's router looks through the whole page for a <base> tag for every link it draws, and there
    // is none: 3 seconds on a TV stick with 500 streams listed. An empty one, found at once, changes no address.
    if (!document.querySelector("base")) document.head.prepend(Object.assign(document.createElement("base"), { id: "dx-base" }));
    mo.observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
    const titleEl = document.querySelector("title");
    if (titleEl) onTitle.observe(titleEl, { childList: true, characterData: true, subtree: true });
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    if (crisp.lean) document.addEventListener("focusin", onCardFocus);
    document.addEventListener("mouseover", onOver, { passive: true });
    document.addEventListener("click", onCardOpen, true);
    window.addEventListener("drop", onSubtitleDrop, true);
    document.addEventListener("click", (e) => quickPlay.onClick(e), true);
    document.addEventListener("mouseout", onOut, { passive: true });
    window.addEventListener("hashchange", onHash);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onHash);
    document.addEventListener("click", onSoundClick, true);
    document.addEventListener("pointerdown", onDiscoverPick, true);
    document.addEventListener("keydown", onDiscoverPick, true);
    document.addEventListener("click", onStreamDocClick, true);
    document.addEventListener("input", search.onInput, true);
    document.addEventListener("click", externalDefault.onClick, true);
    document.addEventListener("click", facebookLogin.onClick, true);
    document.addEventListener("keydown", onSoundKey, true);
    document.addEventListener("focusin", onSoundFocus, true);
    document.addEventListener("keydown", keyNav.onKey, true);
    document.addEventListener("focusin", keyNav.onFocus, true);
    if (IN_TV) document.addEventListener("focusin", ringRoom.onFocus, true);
    highlight.start();
    dialogs.start();
    for (const type of ["pointerdown", "mousedown", "touchstart"]) window.addEventListener(type, onPortalPress, { capture: true, passive: false });
    window.addEventListener("click", onPortalClick, true);
    portalSizer.observe(document.body, { childList: true });
    themeLinkWatch.observe(document.head, { childList: true });
    ensureExtrasStyle();
    // TV: animation and transition events from dx.bi's own parts (the billboard, badges, a title its
    // card covers) stop short of Stremio's app. It has no use for them, and running its rarely used
    // handlers made a stick read Stremio's whole script back into memory first (a tenth of a second).
    if (IN_TV) {
      for (const type of ["animationstart", "animationend", "animationiteration", "animationcancel", "transitionrun", "transitionstart", "transitionend", "transitioncancel"]) {
        window.addEventListener(type, (e) => {
          const t = e.target;
          if (t instanceof Element && ((typeof t.className === "string" && /(^|\s)dx/.test(t.className)) || t.closest(".dx-hero, [data-dx-covered], [data-dx-pushed]"))) e.stopPropagation();
        }, true);
      }
    }
    // TV: the remote's focus styles are built now, while dx.bi starts, rather than on the first press
    // (a new stylesheet restyles the whole page: half a second on a stick, just as you start moving)
    if (IN_TV) keyNav.looks();
    store.load().then(() => {
      cloudSync.start();
      stats.load();
      setTimeout(() => subtitleLook.follow().then(() => subtitlesStart.apply()).catch(() => { /* core not ready */ }), 3000);
      if (!miniPlayer.info) whoIsWatching.maybeShow().catch(() => { /* nothing to show */ });
      // a shared list's link that opened Hank: shown once the intro is out of the way
      setTimeout(() => sharedLists.fromHash(), 2500);
      store.ready.then(() => restrict.apply()).catch(() => { /* next sync */ });
      scheduleSync();
    });
    window.addEventListener("keydown", keys.onKey, true);
    window.addEventListener("keydown", streamInfo.onKey, true);
    volumeTip.start();
    animeSync.start();
    tracking.start();
    sleepTimer.start();
    pauseInfo.start();
    window.addEventListener("message", trailer.onMessage);
    window.addEventListener("beforeunload", onLeave);
    fixThemeLink();
    builtInTheme.ensure();
    hwConvert.start();
    starterAddons.start();
    // Offer the Home pack after the intro (and the viewer picker), never on top of them; on a new device, the guided setup instead (the offer is one of its steps)
    setTimeout(() => { guidedSetup.maybeShow().catch(() => { /* core not ready */ }); }, 7000);
    // Prepare the sounds after the intro so they never compete with it
    setTimeout(() => { if (settings.uiSounds) sfx.ensure(); }, 4500);
    sync();
    log("ready");
  }

