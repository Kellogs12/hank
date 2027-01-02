  // ---------------------------------------------------------------------------
  // Kids profiles and hidden titles. A viewer can be a kids profile with an age limit: only titles
  // rated for that age show anywhere (rows, Discover, Search, Library, the billboard), and Settings,
  // Addons and the other viewers sit behind the parental PIN. Any viewer can also hide titles they
  // never want to see again.
  // ---------------------------------------------------------------------------

  const KID_LEVELS = [
    { age: 7, label: "up to 7", note: "Rated for all ages (G, U, TV-Y)" },
    { age: 12, label: "up to 12", note: "Up to PG and 12 (TV-PG)" },
    { age: 15, label: "up to 15", note: "Up to PG-13 and 15 (TV-14)" },
  ];
  // With no rating to go on, a title is only shown to kids when it's clearly made for them: a family
  // or children's title (animation alone isn't enough: plenty of it is for grown-ups)
  const KID_GENRES = /^(family|kids|children)$/i;
  const GROWN_GENRES = /^(horror|thriller|crime|war|mystery|reality(-tv)?|talk(-show)?|news|erotic|adult|film-noir)$/i;

  // Certificates as the youngest age they're meant for
  function ratingAge(system, label) {
    const l = String(label || "").trim().toUpperCase();
    if (!l) return null;
    if (system === "us") {
      const us = { G: 0, PG: 8, "PG-13": 13, R: 17, "NC-17": 18, "TV-Y": 0, "TV-Y7": 7, "TV-Y7-FV": 7, "TV-G": 0, "TV-PG": 8, "TV-14": 14, "TV-MA": 17, NR: null };
      return l in us ? us[l] : null;
    }
    if (system === "uk") {
      const uk = { U: 0, UC: 0, PG: 8, "12": 12, "12A": 12, "15": 15, "18": 18, R18: 18, "R18+": 18 };
      return l in uk ? uk[l] : null;
    }
    if (system === "kitsu") return { G: 0, PG: 10, R: 17, R18: 18 }[l] ?? null;
    // FSK ("FSK 12"), ClassInd ("L", "14")
    if (l === "L" || /\b0\b/.test(l)) return 0;
    const n = /(\d{1,2})/.exec(l);
    return n ? Number(n[1]) : null;
  }

  // Age ratings by title: Wikidata (films' MPA, BBFC, FSK and ClassInd certificates), Kitsu for
  // anime, and TMDB (with your key, from dx.bi settings) for series, which Wikidata rarely has.
  // Asked for in batches, kept for a month.
  const ages = {
    mem: new Map(), // "type:id" → age | null
    queue: new Map(), // "type:id" → [resolve…]
    timer: 0,
    TTL: 30 * 86400000,

    known(type, id) {
      const key = `${type}:${id}`;
      if (this.mem.has(key)) return this.mem.get(key);
      try {
        const saved = JSON.parse(localStorage.getItem("dxbi.age:" + key) || "null");
        if (saved && Date.now() - saved.t < this.TTL) {
          this.mem.set(key, saved.a);
          return saved.a;
        }
      } catch (_) { /* unreadable: ask again */ }
      return undefined;
    },

    remember(key, age) {
      this.mem.set(key, age);
      try { localStorage.setItem("dxbi.age:" + key, JSON.stringify({ a: age, t: Date.now() })); } catch (_) { /* full */ }
      for (const resolve of this.queue.get(key) || []) resolve(age);
      this.queue.delete(key);
    },

    get(type, id) {
      const have = this.known(type, id);
      if (have !== undefined) return Promise.resolve(have);
      const key = `${type}:${id}`;
      return new Promise((resolve) => {
        if (!this.queue.has(key)) this.queue.set(key, []);
        this.queue.get(key).push(resolve);
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flush(), 120);
      });
    },

    async flush() {
      const keys = [...this.queue.keys()];
      const imdb = [], kitsu = [], tmdbIds = [];
      for (const key of keys) {
        const id = key.slice(key.indexOf(":") + 1);
        const base = id.split(":")[0];
        if (isImdb(base)) imdb.push([key, base]);
        else if (/^kitsu:\d+/.test(id)) kitsu.push([key, id.split(":")[1]]);
        else if (/^tmdb:\d+$/.test(id) && settings.tmdbKey.trim()) tmdbIds.push([key, id.split(":")[1], key.startsWith("movie:") ? "movie" : "tv"]);
        else this.remember(key, null);
      }
      for (let i = 0; i < imdb.length; i += 60) await this.wikidata(imdb.slice(i, i + 60)).catch(() => { /* below */ });
      for (let i = 0; i < kitsu.length; i += 20) await this.kitsu(kitsu.slice(i, i + 20)).catch(() => { /* below */ });
      // still unknown: TMDB, when there's a key
      const left = imdb.filter(([key]) => this.queue.has(key));
      if (settings.tmdbKey.trim()) {
        for (const [key, tt] of left) await this.tmdb(key, tt).catch(() => { /* below */ });
        for (const [key, n, kind] of tmdbIds) await this.tmdb(key, null, { id: n, kind }).catch(() => { /* below */ });
      }
      for (const key of keys) if (this.queue.has(key)) this.remember(key, null);
    },

    async wikidata(pairs) {
      const values = [...new Set(pairs.map(([, tt]) => `"${tt}"`))].join(" ");
      const label = (p, v) => `OPTIONAL { ?item wdt:${p} ?${v}i . ?${v}i rdfs:label ?${v} FILTER(LANG(?${v}) = "en") }`;
      const query = `SELECT ?imdb ?mpa ?bbfc ?fsk ?ci WHERE { VALUES ?imdb { ${values} } ?item wdt:P345 ?imdb . ${label("P1657", "mpa")} ${label("P2629", "bbfc")} ${label("P1981", "fsk")} ${label("P3216", "ci")} }`;
      const r = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, { headers: { Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`Wikidata ${r.status}`);
      const rows = (await r.json()).results.bindings;
      const found = new Map();
      for (const row of rows) {
        const v = (k) => row[k] && row[k].value;
        // the US certificate when there is one, else the strictest of the others
        const us = ratingAge("us", v("mpa"));
        const others = [ratingAge("uk", v("bbfc")), ratingAge("other", v("fsk")), ratingAge("other", v("ci"))].filter((a) => a != null);
        const age = us != null ? us : others.length ? Math.max(...others) : null;
        const tt = v("imdb");
        if (age != null) found.set(tt, found.has(tt) ? Math.max(found.get(tt), age) : age);
      }
      for (const [key, tt] of pairs) if (found.has(tt)) this.remember(key, found.get(tt));
    },

    async kitsu(pairs) {
      const r = await fetch(`https://kitsu.io/api/edge/anime?filter[id]=${pairs.map(([, n]) => n).join(",")}&fields[anime]=ageRating&page[limit]=20`, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`Kitsu ${r.status}`);
      const byId = new Map(((await r.json()).data || []).map((a) => [String(a.id), ratingAge("kitsu", a.attributes && a.attributes.ageRating)]));
      for (const [key, n] of pairs) if (byId.has(n) && byId.get(n) != null) this.remember(key, byId.get(n));
    },

    async tmdb(key, tt, direct) {
      const token = settings.tmdbKey.trim();
      const auth = token.startsWith("eyJ") ? { headers: { Authorization: `Bearer ${token}` } } : { headers: {} };
      const withKey = (url) => (token.startsWith("eyJ") ? url : `${url}${url.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(token)}`);
      const get = async (url) => {
        const r = await fetch(withKey(url), { ...auth, signal: AbortSignal.timeout(12000) });
        if (!r.ok) throw new Error(`TMDB ${r.status}`);
        return r.json();
      };
      const found = direct ? { [direct.kind === "movie" ? "movie_results" : "tv_results"]: [{ id: direct.id }] }
        : await get(`https://api.themoviedb.org/3/find/${encodeURIComponent(tt)}?external_source=imdb_id`);
      const tv = (found.tv_results || [])[0], movie = (found.movie_results || [])[0];
      let age = null;
      if (tv) {
        const j = await get(`https://api.themoviedb.org/3/tv/${tv.id}/content_ratings`);
        const us = (j.results || []).find((x) => x.iso_3166_1 === "US");
        const gb = (j.results || []).find((x) => x.iso_3166_1 === "GB");
        age = us ? ratingAge("us", us.rating) : gb ? ratingAge("uk", gb.rating) : null;
      } else if (movie) {
        const j = await get(`https://api.themoviedb.org/3/movie/${movie.id}/release_dates`);
        const pick = (cc) => ((j.results || []).find((x) => x.iso_3166_1 === cc) || { release_dates: [] }).release_dates.map((d) => d.certification).find(Boolean);
        age = pick("US") ? ratingAge("us", pick("US")) : pick("GB") ? ratingAge("uk", pick("GB")) : null;
      }
      if (age != null) this.remember(key, age);
    },
  };

  const restrict = {
    genres: new Map(), // "type:id" → genres looked up for titles with no rating
    unlocked: false, // the PIN was given while this kids profile is on (until the viewer changes)

    kidsAge() {
      return Number(viewers.current().kids) || 0;
    },

    hidden() {
      return store.get(viewers.key("hidden"), null) || [];
    },

    isHidden(type, id) {
      return this.hidden().some((x) => x.key === `${type}:${id}`);
    },

    toggleHidden(info) {
      const key = `${info.type}:${info.id}`;
      const list = this.hidden();
      const next = list.some((x) => x.key === key) ? list.filter((x) => x.key !== key) : [...list, { key, type: info.type, id: info.id, name: info.name || "", poster: info.poster || "" }];
      store.set(viewers.key("hidden"), next);
      this.apply();
      return next.length > list.length;
    },

    // Titles a parent has let through for every kids profile
    allowed() {
      return store.get("kidsAllow", null) || [];
    },

    isAllowed(type, id) {
      return this.allowed().includes(`${type}:${id}`);
    },

    toggleAllowed(type, id) {
      const key = `${type}:${id}`;
      const list = this.allowed();
      store.set("kidsAllow", list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
      return !list.includes(key);
    },

    // true: show it; false: keep it out; null: not known yet (being looked up)
    verdict(type, id) {
      if (this.isHidden(type, id)) return false;
      const limit = this.kidsAge();
      if (!limit || this.isAllowed(type, id)) return true;
      const age = ages.known(type, id);
      if (age === undefined) return null;
      if (age != null) return age <= limit;
      const meta = coreMeta.get(type, id);
      const genres = (meta && meta.genres && meta.genres.length && meta.genres) || this.genres.get(`${type}:${id}`) || null;
      if (!genres) return null;
      return genres.some((g) => KID_GENRES.test(g)) && !genres.some((g) => GROWN_GENRES.test(g));
    },

    // Works the verdict out (looking up what's missing)
    async decide(type, id) {
      const now = this.verdict(type, id);
      if (now !== null) return now;
      await ages.get(type, id);
      if (this.verdict(type, id) === null) {
        // no rating: what the title is about decides (its genres; none known keeps it out)
        const info = await getInfo(type, id).catch(() => null);
        this.genres.set(`${type}:${id}`, (info && info.genres) || []);
      }
      return this.verdict(type, id) === true;
    },

    // Every title on the page, every sync: out of sight when it mustn't show
    card(card, info) {
      if (!info) return;
      const v = this.verdict(info.type, info.id);
      card.toggleAttribute("data-dx-off", v === false);
      card.toggleAttribute("data-dx-pending", v === null);
      if (v === null && !card.dataset.dxAsked) {
        card.dataset.dxAsked = "1";
        this.decide(info.type, info.id).then(() => { delete card.dataset.dxAsked; scheduleSync(); });
      }
    },

    // A row with nothing left to show goes too
    rows() {
      // nothing out of sight (and so no row marked): one look instead of every card of every row
      if (!document.querySelector("#app [data-dx-off]")) return;
      for (const row of carouselRows()) {
        const cards = [...row.querySelectorAll('[class*="meta-item-container"]')];
        const empty = cards.length > 0 && cards.every((c) => c.hasAttribute("data-dx-off"));
        if (empty !== row.hasAttribute("data-dx-off")) row.toggleAttribute("data-dx-off", empty);
      }
    },

    // Profile switched, a title hidden: everything is looked at again
    apply() {
      const kids = this.kidsAge();
      if (String(kids || "") !== (document.body.dataset.dxKids || "")) {
        if (kids) document.body.dataset.dxKids = String(kids);
        else delete document.body.dataset.dxKids;
      }
      // Titles coming back would push a row along: the browser keeps the title at its edge in place
      const tracks = [...document.querySelectorAll("#app [class*='meta-items-container']")].filter((n) => n.querySelector("[data-dx-off]")).map((n) => [n, n.scrollLeft]);
      document.querySelectorAll("#app [data-dx-off], #app [data-dx-pending]").forEach((n) => { n.removeAttribute("data-dx-off"); n.removeAttribute("data-dx-pending"); });
      for (const [track, left] of tracks) track.scrollTo({ left, behavior: "instant" });
      document.querySelectorAll("#app [class*='meta-item-container']").forEach((c) => { delete c.dataset.dxKey; });
      scheduleSync();
    },

    // Kids profiles: Settings, Addons and anything not for them stay closed
    async guard() {
      const route = currentRoute();
      const block = document.querySelector(".dxe-kids-block");
      const limit = this.kidsAge();
      if (!limit) { if (block) this.unblock(block); return; }
      if (route === "settings" || route === "addons") {
        if (block) this.unblock(block);
        if (this.unlocked) return;
        navigate("/");
        if (await parentPin.check(t("Settings and Addons need the parental PIN."))) {
          this.unlocked = true;
          navigate(`/${route}`);
        }
        return;
      }
      // the PIN opened Settings and Addons only: anywhere else, kids rules apply and the next visit asks again
      this.unlocked = false;
      const title = this.titleOnScreen();
      if (!title) { if (block) this.unblock(block); return; }
      const ok = await this.decide(title.type, title.id);
      const still = this.titleOnScreen();
      if (!still || still.key !== title.key) return;
      if (ok) { if (block) this.unblock(block); return; }
      if (block && block.dataset.key === title.key) return;
      if (block) this.unblock(block);
      this.showBlock(title);
    },

    // The title a details page or the player is showing
    titleOnScreen() {
      const parts = (location.hash || "").replace(/^#\/?/, "").split("/").map((p) => { try { return decodeURIComponent(p); } catch (_) { return p; } });
      if (parts[0] === "detail" && parts[2]) return { type: parts[1], id: parts[2], key: `${parts[1]}:${parts[2]}` };
      // #/player/<stream>/<stream addon>/<meta addon>/<type>/<id>/<video id>
      if (parts[0] === "player" && parts[5]) return { type: parts[4], id: parts[5], key: `${parts[4]}:${parts[5]}` };
      return null;
    },

    showBlock(title) {
      ensureExtrasStyle();
      document.querySelectorAll("#app video").forEach((v) => { try { v.pause(); } catch (_) { /* gone */ } });
      const el = document.createElement("div");
      el.className = "dxe-kids-block";
      el.dataset.key = title.key;
      el.innerHTML = `<div><h2>${esc(t("Not for {name}", { name: viewers.current().name }))}</h2><p>${esc(t("This title isn't rated for this profile."))}</p>
        <div><button class="dxe-who-btn" data-back>${esc(t("Go back"))}</button><button class="dxe-who-btn" data-allow>${esc(t("Allow with PIN"))}</button></div></div>`;
      el.addEventListener("click", async (e) => {
        if (e.target.closest("[data-back]")) { this.unblock(el); history.back(); }
        if (e.target.closest("[data-allow]") && await parentPin.check(t("Let {name} watch this?", { name: viewers.current().name }))) {
          this.toggleAllowed(title.type, title.id);
          this.unblock(el);
          this.apply();
        }
      });
      // (keys stop here: Stremio's player would take Space and play the video underneath)
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => e.stopPropagation());
      document.body.append(el);
      this.trap();
      el.querySelector("[data-back]").focus({ preventScroll: true });
    },

    // The page under the block stays out of reach: Tab, the remote's arrows and Hank's own row keys
    // could otherwise focus a stream behind it and play it. #app goes inert, and (for WebViews too old
    // for inert) focus that lands in it goes back to the block. The PIN prompt is outside #app.
    trap() {
      const app = document.querySelector("#app");
      if (app) app.inert = true;
      if (!this.onFocus) {
        this.onFocus = (e) => {
          const block = document.querySelector(".dxe-kids-block");
          const page = document.querySelector("#app");
          if (block && page && page.contains(e.target)) block.querySelector("[data-back]")?.focus({ preventScroll: true });
        };
        document.addEventListener("focusin", this.onFocus, true);
      }
    },

    unblock(el) {
      el.remove();
      const app = document.querySelector("#app");
      if (app && !document.querySelector(".dxe-kids-block")) app.inert = false;
    },
  };

  // Hide (any viewer) and Allow for kids (grown-ups, when there's a kids profile) on a title's page,
  // and the note that comes up after hiding one from its hover card
  const hideButton = {
    ensure() {
      const box = currentRoute() === "detail" ? dpage.hero() : null;
      const row = box && dpage.actions(box);
      const t = row && restrict.titleOnScreen();
      if (!t) {
        document.querySelectorAll(".dx-hide-btn").forEach((n) => n.remove());
        return;
      }
      ensureExtrasStyle();
      const hidden = restrict.isHidden(t.type, t.id);
      this.button(row, "hide", hidden ? "Hidden" : "Hide", hidden ? "Show it again everywhere" : "Never show this title to this viewer", () => {
        const name = dpage.logoName(box) || (coreMeta.get(t.type, t.id) || {}).name || "";
        restrict.toggleHidden({ ...t, name });
      });
      row.querySelectorAll(":scope > .dx-hide-btn").forEach((b) => dpage.native(b, row));
      if (viewers.anyKids() && !restrict.kidsAge()) {
        const allowed = restrict.isAllowed(t.type, t.id);
        this.button(row, "kids", allowed ? "Allowed for kids" : "Allow for kids", allowed ? "Kids profiles can watch this whatever its rating" : "Let kids profiles watch this whatever its rating", () => restrict.toggleAllowed(t.type, t.id));
      } else {
        row.querySelector(':scope > .dx-hide-btn[data-kind="kids"]')?.remove();
      }
      // Remind me: shows in the library, whose episodes Hank follows (episodes.index)
      if (t.type === "series" && episodes.index.has(t.id)) {
        const on = reminders.has(t.id);
        this.button(row, "remind", on ? "Reminding you" : "Remind me", on ? "Stop telling me about new episodes" : "Tell me when a new episode is out", () => {
          reminders.toggle(t.id, dpage.logoName(box) || (episodes.index.get(t.id) || {}).name || "");
        });
      } else {
        row.querySelector(':scope > .dx-hide-btn[data-kind="remind"]')?.remove();
      }
      row.querySelectorAll(":scope > .dx-hide-btn").forEach((b) => dpage.native(b, row));
    },

    button(row, kind, label, tip, act) {
      let b = row.querySelector(`:scope > .dx-hide-btn[data-kind="${kind}"]`);
      if (!b) {
        b = document.createElement("div");
        b.className = "dx-hide-btn";
        b.dataset.kind = kind;
        b.setAttribute("role", "button");
        b.tabIndex = 0;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          b.dxAct();
          scheduleSync();
        });
        b.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            b.click();
          }
        });
        row.append(b);
      }
      b.dxAct = act;
      const html = `${kind === "hide" ? ICONS.eyeOff : kind === "remind" ? ICONS.bell : ICONS.people}<span>${esc(t(label))}</span>`;
      if (b.innerHTML !== html) b.innerHTML = html;
      b.title = t(tip);
      b.classList.toggle("is-on", /^(Hidden|Allowed|Reminding)/.test(label));
    },

    toast(info) {
      ensureExtrasStyle();
      document.querySelectorAll(".dxe-toast").forEach((n) => n.remove());
      const el = document.createElement("div");
      el.className = "dxe-toast";
      el.innerHTML = `<span>${esc(t("{title} is hidden for {name}.", { title: info.title || t("Title"), name: viewers.current().name }))}</span><button>${esc(t("Undo"))}</button>`;
      el.querySelector("button").addEventListener("click", () => {
        restrict.toggleHidden(info);
        el.remove();
      });
      document.body.append(el);
      setTimeout(() => el.remove(), 6000);
    },
  };

  // The parental PIN: set in Who's watching → Manage viewers. Asked for to leave a kids profile, to
  // manage viewers, and to open Settings or Addons from a kids profile. (Kept as a hash.)
  const parentPin = {
    // The PIN is kept (and synced) as a slow hash, so trying every PIN against it takes a while.
    // shortcut: a 4-8 digit PIN can't be made safe from someone who has the hash, only slower; the
    // lockout below is the real guard, in the app
    async hash(pin) {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("hank-pin-v2"), iterations: 150000 }, key, 256);
      return "p2:" + [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
    },
    // (how PINs were kept before 3.0: still accepted, and saved the new way once it's given)
    async legacyHash(pin) {
      const data = new TextEncoder().encode("dxbi-pin:" + pin);
      return [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((b) => b.toString(16).padStart(2, "0")).join("");
    },
    isSet() {
      return !!store.get("parentPin", null);
    },
    // A pad of digits: the remote's arrows and OK, a mouse, or the number keys. What's typed shows
    // only while choosing a PIN. Returns the digits, or null when it's closed
    ask(title, note, { show = false } = {}) {
      ensureExtrasStyle();
      return new Promise((done) => {
        let pin = "";
        const el = document.createElement("div");
        el.className = "dxe-modal is-pin";
        el.innerHTML = `<div class="dxe-sheet" role="dialog" aria-label="${esc(title)}">
          <h2>${esc(title)}</h2><p>${esc(note)}</p>
          <div class="dxe-pin" role="status"></div>
          <div class="dxe-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-digit="${n}">${n}</button>`).join("")}<button data-act="wipe" aria-label="${esc(t("Delete"))}">⌫</button><button data-digit="0">0</button><button data-act="ok">${esc(t("OK"))}</button></div>
          <button class="dxe-btn" data-act="close">${esc(t("Cancel"))}</button>
        </div>`;
        const paint = () => {
          const shown = el.querySelector(".dxe-pin");
          shown.setAttribute("aria-label", t("{n} digits", { n: pin.length }));
          shown.innerHTML = Array.from({ length: Math.max(4, pin.length) }, (_, i) => `<i class="${i < pin.length ? "is-on" : ""}">${show && pin[i] ? pin[i] : ""}</i>`).join("");
        };
        const finish = (value) => {
          window.removeEventListener("keydown", onKey, true);
          el.remove();
          done(value);
        };
        const press = (key) => {
          if (/^\d$/.test(key) && pin.length < 8) pin += key;
          else if (key === "wipe") pin = pin.slice(0, -1);
          paint();
        };
        const onKey = (e) => {
          const digit = /^\d$/.test(e.key);
          if (!digit && e.key !== "Backspace" && e.key !== "Escape") return; // arrows, Tab and Enter work the buttons
          e.preventDefault();
          e.stopImmediatePropagation();
          if (e.key === "Escape") finish(null);
          else press(digit ? e.key : "wipe");
        };
        el.addEventListener("click", (e) => {
          const b = e.target.closest("button");
          if (e.target === el || (b && b.dataset.act === "close")) finish(null);
          else if (b && b.dataset.act === "ok") finish(pin);
          else if (b) {
            press(b.dataset.digit || b.dataset.act);
            if (!IN_TV && e.detail) el.querySelector('[data-act="ok"]').focus({ preventScroll: true }); // a mouse: Enter still means OK
          }
        });
        window.addEventListener("keydown", onKey, true);
        document.body.append(el);
        paint();
        // (with a keyboard, digits then Enter; with a remote, the middle of the pad)
        el.querySelector(IN_TV ? '[data-digit="5"]' : '[data-act="ok"]').focus({ preventScroll: true });
      });
    },

    async set() {
      const pin = await this.ask(t(this.isSet() ? "Change parental PIN" : "Set a parental PIN"), t("4 to 8 digits. Leave empty to remove the PIN."), { show: true });
      if (pin == null) return false;
      const clean = String(pin).replace(/\s/g, "");
      if (!clean) { store.set("parentPin", null); return true; }
      if (!/^\d{4,8}$/.test(clean)) {
        await window.StremioEnhancedAPI.showAlert?.("warning", t("PIN not set"), t("Use 4 to 8 digits."), [t("OK")]);
        return false;
      }
      store.set("parentPin", await this.hash(clean));
      return true;
    },
    // After 5 wrong PINs, a wait before the next try: 30 s, doubling each time, at most an hour.
    // Kept in the store (not synced), so reloading the page doesn't reset it.
    lockedFor(now = Date.now()) {
      const f = store.get("parentPinFails", null);
      if (!f || f.n < 5) return 0;
      return Math.max(0, f.at + Math.min(3600000, 30000 * 2 ** (f.n - 5)) - now);
    },

    async verify(pin, saved) {
      const clean = String(pin).replace(/\s/g, "");
      const right = String(saved).startsWith("p2:") ? (await this.hash(clean)) === saved : (await this.legacyHash(clean)) === saved;
      if (right) {
        store.set("parentPinFails", null);
        if (!String(saved).startsWith("p2:")) store.set("parentPin", await this.hash(clean));
        return true;
      }
      const f = store.get("parentPinFails", null);
      store.set("parentPinFails", { n: (f ? f.n : 0) + 1, at: Date.now() });
      return false;
    },

    // true when there's no PIN, or the right one is given
    async check(why, given) {
      const saved = store.get("parentPin", null);
      if (!saved) return true;
      const wait = this.lockedFor();
      if (wait) {
        await window.StremioEnhancedAPI?.showAlert?.("warning", t("Too many wrong PINs"), t("Try again in {n} min.", { n: Math.ceil(wait / 60000) }), [t("OK")]);
        return false;
      }
      if (typeof given === "string") return this.verify(given, saved);
      const pin = await this.ask(t("Parental PIN"), why || t("Enter the parental PIN."));
      if (pin == null) return false;
      if (await this.verify(pin, saved)) return true;
      await window.StremioEnhancedAPI.showAlert?.("warning", t("Wrong PIN"), t("That isn't the parental PIN."), [t("OK")]);
      return false;
    },
  };

