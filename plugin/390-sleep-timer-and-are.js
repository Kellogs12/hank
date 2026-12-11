  // ---------------------------------------------------------------------------
  // Sleep timer, and "Are you still watching?"
  // ---------------------------------------------------------------------------
  const SLEEP_STEPS = [0, 15, 30, 45, 60, "end"];
  const STILL_AFTER = 90 * 60000;

  const sleepTimer = {
    mode: 0,          // minutes, "end" (of this episode or film), or 0 for off
    until: 0,
    hash: "",
    timer: null,
    lastInput: Date.now(),
    checked: "",
    el: null,

    onInput: () => { sleepTimer.lastInput = Date.now(); },
    video: () => (currentRoute() === "player" ? document.querySelector('#app [class*="player-container"] video') : null),

    ensureButton(row) {
      const existing = row && row.querySelector(":scope > .dx-sleep");
      if (!row || !settings.sleepTimer) {
        if (existing) existing.remove();
        return;
      }
      if (existing) return;
      const b = document.createElement("div");
      b.className = "dx-seek dx-sleep";
      b.setAttribute("role", "button");
      b.innerHTML = ICONS.moon;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        this.cycle();
      });
      row.insertBefore(b, row.querySelector(":scope > .dx-pip") || row.querySelector(":scope > .dx-external") || row.querySelector(":scope > .dx-player-title") || null);
      this.render();
    },

    // each press: Off → 15 → 30 → 45 → 60 min → End of this one → Off
    cycle() {
      this.mode = SLEEP_STEPS[(SLEEP_STEPS.indexOf(this.mode) + 1) % SLEEP_STEPS.length];
      this.until = typeof this.mode === "number" && this.mode ? Date.now() + this.mode * 60000 : 0;
      this.hash = location.hash;
      clearInterval(this.timer);
      this.timer = this.mode ? setInterval(() => this.tick(), 1000) : null;
      this.render();
    },

    cancel() {
      this.mode = 0;
      this.until = 0;
      clearInterval(this.timer);
      this.timer = null;
      this.render();
    },

    render() {
      const b = document.querySelector("#app .dx-sleep");
      if (!b) return;
      const minutes = Math.max(1, Math.ceil((this.until - Date.now()) / 60000));
      const left = this.mode === "end" ? t("End") : this.mode ? `${minutes}m` : "";
      if (left) b.dataset.left = left;
      else delete b.dataset.left;
      b.title = this.mode === "end" ? t("Sleep timer: at the end of this one") : this.mode ? t("Sleep timer: {n} min left", { n: minutes }) : t("Sleep timer");
      b.classList.toggle("is-on", !!this.mode);
    },

    tick() {
      // leaving the player ends it
      if (currentRoute() !== "player") return this.cancel();
      const v = this.video();
      const due = this.mode === "end" ? location.hash !== this.hash || (v && v.ended) : Date.now() >= this.until;
      if (!due) return this.render();
      this.cancel();
      this.ask("Sleep timer", "Paused. Sleep well.", "Keep watching");
    },

    // Called on every sync: a new stream after a long time with nobody touching anything waits for them
    ensure() {
      const v = this.video();
      if (!v) {
        this.el?.remove();
        this.el = null;
        return;
      }
      if (this.checked === location.hash || v.paused) return;
      this.checked = location.hash;
      // (not in a watch party: the pause would stop everyone's)
      if (settings.stillWatching && !watchParty.party?.active && Date.now() - this.lastInput > STILL_AFTER) this.ask("Are you still watching?", "", "Continue watching");
    },

    ask(title, text, resume) {
      const v = this.video();
      if (!v) return;
      v.pause();
      this.el?.remove();
      ensureExtrasStyle();
      const box = document.createElement("div");
      box.className = "dx-still";
      box.setAttribute("role", "dialog");
      // (title, text and button come in English, as the keys to translate)
      box.setAttribute("aria-label", t(title));
      box.innerHTML = `<h2>${esc(t(title))}</h2>${text ? `<p>${esc(t(text))}</p>` : ""}<div class="dx-still-btns"><button class="is-primary" data-resume>${esc(t(resume))}</button><button data-leave>${esc(t("Back to browsing"))}</button></div>`;
      box.addEventListener("click", (e) => {
        e.stopPropagation();
        const b = e.target.closest("button");
        if (!b) return;
        box.remove();
        this.el = null;
        this.lastInput = Date.now();
        if (b.hasAttribute("data-resume")) this.video()?.play().catch(() => { /* Stremio's own button still works */ });
        else this.leave();
      });
      (v.closest('[class*="player-container"]') || document.body).append(box);
      this.el = box;
      box.querySelector("[data-resume]").focus();
    },

    // back once (to the title's page); still in a player (an earlier episode, or nothing to go back to): Home
    leave() {
      if (history.length > 1) history.back();
      setTimeout(() => { if (currentRoute() === "player") location.hash = "#/"; }, 400);
    },

    start() {
      for (const t of ["pointerdown", "keydown", "wheel", "touchstart"]) document.addEventListener(t, this.onInput, true);
    },

    stop() {
      for (const t of ["pointerdown", "keydown", "wheel", "touchstart"]) document.removeEventListener(t, this.onInput, true);
      this.cancel();
      this.el?.remove();
      this.el = null;
    },
  };

