  // ---------------------------------------------------------------------------
  // The volume as a number, while Stremio's slider is hovered or the volume changes
  // ---------------------------------------------------------------------------
  const volumeTip = {
    el: null,
    timer: null,
    SLIDER: '#app [class*="control-bar-container"] [class*="volume-slider"]',

    onChange: (e) => {
      if (e.target.tagName === "VIDEO" && currentRoute() === "player") volumeTip.show(e.target, 1200);
    },
    onOver: (e) => {
      if (!e.target.closest || !e.target.closest('[class*="volume-slider"]')) return;
      const video = document.querySelector('#app [class*="player-container"] video');
      if (video) volumeTip.show(video, e.type === "pointerout" ? 500 : 0);
    },

    show(video, hideAfter) {
      const slider = document.querySelector(this.SLIDER);
      // over the speaker button: the slider itself only opens while hovered
      const anchor = slider && (slider.previousElementSibling || slider.parentElement);
      const box = anchor && anchor.getBoundingClientRect();
      if (!box || !box.width) return;
      if (!this.el) {
        ensureExtrasStyle();
        this.el = document.createElement("div");
        this.el.className = "dx-vol-tip";
        document.body.append(this.el);
      }
      this.el.textContent = video.muted ? t("Muted") : `${Math.round(video.volume * 100)}%`;
      this.el.style.left = `${box.left + box.width / 2}px`;
      this.el.style.top = `calc(${box.top}px - 2rem)`;
      this.el.classList.add("is-on");
      clearTimeout(this.timer);
      if (hideAfter) this.timer = setTimeout(() => this.el?.classList.remove("is-on"), hideAfter);
    },

    start() {
      if (IN_TV) return;
      document.addEventListener("volumechange", this.onChange, true);
      document.addEventListener("pointerover", this.onOver, true);
      document.addEventListener("pointerout", this.onOver, true);
    },

    stop() {
      clearTimeout(this.timer);
      document.removeEventListener("volumechange", this.onChange, true);
      document.removeEventListener("pointerover", this.onOver, true);
      document.removeEventListener("pointerout", this.onOver, true);
      this.el?.remove();
      this.el = null;
    },
  };

