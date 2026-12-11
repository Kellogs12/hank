  // ---------------------------------------------------------------------------
  // Sharper posters: addons mostly link 300 px posters. Screens that can show more get bigger ones,
  // swapped in once they've loaded. A TV keeps the small ones for browsing: only the title you're on
  // is upgraded, and only the last few stay upgraded, so a weak stick doesn't run out of memory.
  // ---------------------------------------------------------------------------
  // ---- A title's own colour on its page and in its player. Taken once per piece of artwork from a
  // tiny copy: the most colourful hue that covers a fair part of it, set to a brightness white text
  // can be read on. Artwork with little colour, or that can't be read, leaves the viewer's accent.
  const titleColour = {
    colours: new Map(),
    route: "",

    // (Stremio keeps a title's page under its player)
    root(route) {
      return route === "player" ? document.querySelector('[class*="player-container"]') : dpage.root();
    },

    clear() {
      if (!this.route) return;
      for (const root of document.querySelectorAll("[data-dx-tint]")) delete root.dataset.dxTint;
      this.route = "";
    },

    async ensure() {
      const hash = location.hash;
      const route = currentRoute();
      if (!settings.posterAccent || settings.accent === "white" || (route !== "detail" && route !== "player")) return this.clear();
      const root = this.root(route);
      if (!root) return;
      // Stremio can rebuild the page for the same title
      if (this.route === hash && root.dataset.dxTint !== undefined) return;
      if (this.route === hash && (this.pending || this.plain)) return;
      if (this.route !== hash) delete root.dataset.dxTint;
      this.route = hash;
      this.pending = true;
      this.plain = false;
      try {
        const url = await this.artwork(route);
        if (!url) { this.route = ""; return; }
        if (!this.colours.has(url)) {
          if (this.colours.size >= 200) this.colours.delete(this.colours.keys().next().value);
          this.colours.set(url, await this.read(url));
        }
        const colour = this.colours.get(url);
        this.plain = !colour;
        const now = this.root(route);
        if (colour && now && location.hash === hash && settings.posterAccent) {
          now.style.setProperty("--dx-title-colour", colour);
          now.dataset.dxTint = "";
        }
      } finally {
        this.pending = false;
      }
    },

    async artwork(route) {
      const s = await core().getState(route === "player" ? "player" : "meta_details");
      const item = s && s.metaItem;
      // (a title's page nests it one level deeper than the player)
      const ready = item && (item.type ? item : item.content);
      const meta = ready && ready.type === "Ready" ? ready.content : null;
      return meta ? meta.background || meta.poster || "" : "";
    },

    async read(url) {
      try {
        const response = await fetch(url);
        if (!response.ok) return "";
        const image = await createImageBitmap(await response.blob(), { resizeWidth: 48, resizeHeight: 27, resizeQuality: "low" });
        const canvas = document.createElement("canvas");
        canvas.width = 48;
        canvas.height = 27;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);
        image.close();
        return this.pick(ctx.getImageData(0, 0, 48, 27).data);
      } catch (_) {
        return ""; // a site that doesn't allow it, or no connection
      }
    },

    linear: (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),

    pick(data) {
      const BINS = 24;
      const bins = Array.from({ length: BINS }, () => ({ weight: 0, a: 0, b: 0, n: 0 }));
      let coloured = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]].map((c) => this.linear(c / 255));
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
        const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
        const n = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * n;
        const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * n;
        const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * n;
        const chroma = Math.hypot(A, B);
        if (chroma < 0.05 || L < 0.22 || L > 0.93) continue;
        coloured++;
        const bin = bins[Math.floor(((Math.atan2(B, A) / (2 * Math.PI) + 1) % 1) * BINS) % BINS];
        bin.weight += chroma * chroma;
        bin.a += A;
        bin.b += B;
        bin.n++;
      }
      if (coloured < data.length / 4 * 0.06) return "";
      const score = (i) => bins[i].weight + 0.5 * (bins[(i + 1) % BINS].weight + bins[(i + BINS - 1) % BINS].weight);
      const top = bins[bins.map((_, i) => i).sort((x, y) => score(y) - score(x))[0]];
      if (!top.n) return "";
      let hue = Math.atan2(top.b, top.a);
      const degrees = ((hue * 180) / Math.PI + 360) % 360;
      // Yellow can't be dark enough for white text without turning olive: amber instead
      if (degrees > 85 && degrees < 115) hue = (70 * Math.PI) / 180;
      return this.fit(hue, Math.min(0.19, Math.max(0.11, (Math.hypot(top.a, top.b) / top.n) * 1.25)));
    },

    // The lightest shade of the hue that white text reads on (4.5:1), which also keeps it clear of
    // the dark page behind it
    fit(hue, chroma) {
      const srgb = (L, c) => {
        const a = c * Math.cos(hue);
        const b = c * Math.sin(hue);
        const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
        const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
        const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
        return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
      };
      for (let L = 0.8; L > 0.3; L -= 0.01) {
        let c = chroma;
        while (c > 0.02 && srgb(L, c).some((v) => v < 0 || v > 1)) c -= 0.005;
        const rgb = srgb(L, c).map((v) => Math.min(1, Math.max(0, v)));
        const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
        if (luminance <= 0.179) return "#" + rgb.map((v) => Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, "0")).join("");
      }
      return "";
    },
  };

  const crisp = {
    timer: null,
    recent: [],
    KEEP: 10,
    lean: IN_TV && !(window.__dxbiTv && window.__dxbiTv.phone),

    bigger(src, need) {
      const wide = need > 520;
      if (/images\.metahub\.space\/poster\/small\//.test(src)) return src.replace("/poster/small/", wide ? "/poster/large/" : "/poster/medium/");
      if (/image\.tmdb\.org\/t\/p\/w(92|154|185|342)\//.test(src)) return src.replace(/\/t\/p\/w\d+\//, wide ? "/t/p/w780/" : "/t/p/w500/");
      return "";
    },

    swap(img, url) {
      const small = img.getAttribute("src");
      const big = new Image();
      big.onload = () => {
        if (img.getAttribute("src") !== small) return; // the card moved on to another title
        img.dataset.dxSmall = small;
        img.src = url;
      };
      big.src = url;
    },

    card(card) {
      if (!settings.crispPosters || lite.on || this.lean) return;
      const img = card.querySelector('img[class*="poster-image"]');
      if (!img || img.dataset.dxSmall === img.getAttribute("src") || !img.getAttribute("src")) return;
      const need = card.clientWidth * (window.devicePixelRatio || 1);
      const url = need > 300 ? this.bigger(img.getAttribute("src"), need) : "";
      if (url) this.swap(img, url);
    },

    onFocus(e) {
      if (!settings.crispPosters || lite.on) return;
      const card = e.target.closest && e.target.closest('[class*="meta-item-container"]');
      clearTimeout(this.timer);
      if (!card) return;
      // once the remote settles: not for every title passed on the way
      this.timer = setTimeout(() => {
        const img = card.querySelector('img[class*="poster-image"]');
        const url = img && !img.dataset.dxSmall && this.bigger(img.getAttribute("src") || "", 500);
        if (!url) return;
        this.swap(img, url);
        this.recent.push(img);
        if (this.recent.length > this.KEEP) {
          const old = this.recent.shift();
          if (old.dataset.dxSmall) {
            old.src = old.dataset.dxSmall;
            delete old.dataset.dxSmall;
          }
        }
      }, 300);
    },
  };

