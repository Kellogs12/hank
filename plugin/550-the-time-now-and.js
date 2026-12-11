  // ---------------------------------------------------------------------------
  // The time now and when this ends, top right in the player, with the controls
  // ---------------------------------------------------------------------------
  const playerClock = {
    el: null,
    timer: null,

    ensure() {
      const layer = settings.playerClock && !IN_TV && currentRoute() === "player" ? document.querySelector('[class*="player-container"] [class*="nav-bar-layer"]') : null;
      if (!layer) {
        this.stop();
        return;
      }
      if (!this.el || this.el.parentElement !== layer) {
        ensureExtrasStyle();
        this.stop();
        this.el = document.createElement("div");
        this.el.className = "dx-clock";
        layer.append(this.el);
        this.tick();
        this.timer = setInterval(() => this.tick(), 1000);
      }
    },

    tick() {
      if (!this.el || !this.el.isConnected || document.hidden) return;
      const time = (d) => deviceClock.time(d, { hour: "numeric", minute: "2-digit" });
      const v = document.querySelector('[class*="player-container"] video');
      const left = v && Number.isFinite(v.duration) && v.duration > 0 ? (v.duration - v.currentTime) / (v.playbackRate || 1) : 0;
      const text = time(new Date()) + (left > 0 ? " · " + t("Ends at {time}", { time: time(new Date(Date.now() + left * 1000)) }) : "");
      if (this.el.textContent !== text) this.el.textContent = text;
    },

    stop() {
      clearInterval(this.timer);
      this.timer = null;
      if (this.el) this.el.remove();
      this.el = null;
    },
  };

