  // ---------------------------------------------------------------------------
  // UI sounds — synthesised once into buffers (no audio files), then played instantly
  // ---------------------------------------------------------------------------

  const SOUNDS = {
    // keyboard focus moving between items
    tick: { dur: 0.12, build: (s) => { s.tone("sine", 2100, 1750, 0, 0.035, 0.22, 0.0015); s.noise(5200, 1.2, 0, 0.012, 0.05); } },
    // nav tab switch
    tab: { dur: 0.3, build: (s) => { s.tone("triangle", 540, 400, 0, 0.09, 0.32, 0.002); s.tone("sine", 1080, 800, 0, 0.04, 0.06, 0.002); s.noise(2600, 1.5, 0, 0.014, 0.05); } },
    // opening a title / pressing a primary button
    select: { dur: 0.4, build: (s) => { s.tone("sine", 330, 470, 0, 0.13, 0.26, 0.004); s.tone("sine", 660, 940, 0.01, 0.1, 0.08, 0.004); s.noise(3000, 1.2, 0, 0.01, 0.035); } },
    // hover preview opening
    pop: { dur: 0.28, build: (s) => { s.tone("sine", 260, 430, 0, 0.075, 0.22, 0.003); s.tone("sine", 860, 860, 0.012, 0.05, 0.035, 0.004); } },
    // carousel arrows / billboard dots
    swipe: { dur: 0.32, build: (s) => { s.sweep(500, 2600, 0, 0.17, 0.32); s.tone("sine", 320, 280, 0, 0.05, 0.05, 0.003); } },
    // added to My List
    confirm: { dur: 0.6, build: (s) => { s.bell(659.25, 0, 0.2); s.bell(987.77, 0.075, 0.2); } },
    // removed from My List
    remove: { dur: 0.55, build: (s) => { s.bell(880, 0, 0.16); s.bell(587.33, 0.07, 0.16); } },
    // player
    play: { dur: 0.3, build: (s) => { s.tone("triangle", 190, 270, 0, 0.08, 0.3, 0.002); s.tone("sine", 540, 540, 0.005, 0.05, 0.06, 0.003); s.noise(2400, 1.4, 0, 0.012, 0.05); } },
    pause: { dur: 0.3, build: (s) => { s.tone("triangle", 270, 180, 0, 0.09, 0.3, 0.002); s.noise(2000, 1.4, 0, 0.012, 0.05); } },
    seek: { dur: 0.25, build: (s) => { s.sweep(900, 3200, 0, 0.09, 0.2); s.tone("sine", 1500, 1300, 0, 0.03, 0.2, 0.0015); } },
    // panels / menus / toggles
    menu: { dur: 0.25, build: (s) => { s.tone("sine", 420, 640, 0, 0.06, 0.16, 0.003); s.noise(3500, 1.5, 0, 0.008, 0.03); } },
    toggleOn: { dur: 0.25, build: (s) => { s.tone("sine", 880, 880, 0, 0.045, 0.14, 0.002); s.tone("sine", 1318.5, 1318.5, 0.045, 0.06, 0.14, 0.002); } },
    toggleOff: { dur: 0.25, build: (s) => { s.tone("sine", 1174.7, 1174.7, 0, 0.045, 0.12, 0.002); s.tone("sine", 784, 784, 0.045, 0.06, 0.12, 0.002); } },
  };

  const VOLUMES = { subtle: 0.3, normal: 0.55, loud: 0.85 };

  const sfx = {
    ctx: null,
    out: null,
    buffers: {},
    ready: null,
    last: {},

    ensure() {
      if (this.ready) return this.ready;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx || typeof OfflineAudioContext === "undefined") return (this.ready = Promise.resolve(false));
      try {
        this.ctx = new Ctx({ latencyHint: "interactive" });
        this.out = this.ctx.createGain();
        this.out.connect(this.ctx.destination);
      } catch (_) {
        return (this.ready = Promise.resolve(false));
      }
      this.ready = (async () => {
        const verb = this.impulse(0.45);
        for (const [name, design] of Object.entries(SOUNDS)) {
          try { this.buffers[name] = await this.render(design, verb); } catch (err) { log("sound render failed", name, err); }
        }
        return true;
      })();
      return this.ready;
    },

    // Short, darkened stereo room so clicks sound "placed" rather than synthetic
    impulse(seconds) {
      const sr = 48000;
      const len = Math.floor(sr * seconds);
      const data = [new Float32Array(len), new Float32Array(len)];
      let seed = 1;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
      for (const ch of data) {
        let lp = 0;
        for (let i = 0; i < len; i++) {
          lp += 0.35 * (rand() - lp);
          ch[i] = lp * Math.exp(-i / (sr * 0.09));
        }
      }
      return data;
    },

    async render(design, verbData) {
      const sr = 48000;
      const oc = new OfflineAudioContext(2, Math.ceil((design.dur + 0.35) * sr), sr);
      const dry = oc.createGain();
      const verb = oc.createConvolver();
      const ir = oc.createBuffer(2, verbData[0].length, sr);
      ir.copyToChannel(verbData[0], 0);
      ir.copyToChannel(verbData[1], 1);
      verb.buffer = ir;
      const wet = oc.createGain();
      wet.gain.value = 0.18;
      dry.connect(oc.destination);
      dry.connect(verb).connect(wet).connect(oc.destination);

      const env = (g, t, attack, length, peak) => {
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      };
      const kit = {
        tone(type, f0, f1, at, length, peak, attack) {
          const o = oc.createOscillator();
          const g = oc.createGain();
          o.type = type;
          o.frequency.setValueAtTime(f0, at);
          if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + length);
          env(g, at, attack, length, peak);
          o.connect(g).connect(dry);
          o.start(at);
          o.stop(at + length + 0.02);
        },
        noise(freq, q, at, length, peak) {
          const b = oc.createBuffer(1, Math.ceil(length * sr) + 64, sr);
          const d = b.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          const src = oc.createBufferSource();
          src.buffer = b;
          const f = oc.createBiquadFilter();
          f.type = "bandpass";
          f.frequency.value = freq;
          f.Q.value = q;
          const g = oc.createGain();
          env(g, at, 0.0008, length, peak);
          src.connect(f).connect(g).connect(dry);
          src.start(at);
        },
        sweep(f0, f1, at, length, peak) {
          const b = oc.createBuffer(1, Math.ceil(length * sr) + 64, sr);
          const d = b.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          const src = oc.createBufferSource();
          src.buffer = b;
          const f = oc.createBiquadFilter();
          f.type = "bandpass";
          f.Q.value = 0.9;
          f.frequency.setValueAtTime(f0, at);
          f.frequency.exponentialRampToValueAtTime(f1, at + length);
          const g = oc.createGain();
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(peak, at + length * 0.45);
          g.gain.exponentialRampToValueAtTime(0.0001, at + length);
          src.connect(f).connect(g).connect(dry);
          src.start(at);
        },
        // soft bell: fundamental + quiet inharmonic partials
        bell(freq, at, peak) {
          kit.tone("sine", freq, freq, at, 0.42, peak, 0.004);
          kit.tone("sine", freq * 2.01, freq * 2.01, at, 0.22, peak * 0.22, 0.003);
          kit.tone("sine", freq * 3.98, freq * 3.98, at, 0.12, peak * 0.07, 0.002);
        },
      };
      design.build(kit);
      return oc.startRendering();
    },

    play(name, gain = 1) {
      if (!settings.uiSounds) return;
      const now = performance.now();
      if (now - (this.last[name] || 0) < 45) return; // no machine-gun repeats
      this.last[name] = now;
      if (!this.ctx) {
        this.ensure().then((ok) => ok && this.play(name, gain));
        this.last[name] = 0;
        return;
      }
      const buffer = this.buffers[name];
      if (!buffer) return;
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const g = this.ctx.createGain();
      g.gain.value = (VOLUMES[settings.soundVolume] ?? VOLUMES.subtle) * gain;
      src.connect(g).connect(this.out);
      src.start();
    },
  };

  // Map interactions to sounds with one capturing listener (cheap, and works for stock UI too)
  let lastKeyNav = 0;
  function onSoundClick(e) {
    if (!settings.uiSounds) return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest("[data-list]")) return; // My List plays its own confirm/remove
    if (t.closest('[class*="control-bar-buttons-container"] > [class*="control-bar-button-"]:first-child')) return; // play/pause: video events
    if (t.closest(".dx-seek")) return sfx.play("seek");
    if (t.closest('nav[class*="vertical-nav-bar"] a')) return sfx.play("tab");
    if (t.closest(".dx-arrow, .dx-hero-dot")) return sfx.play("swipe");
    if (t.closest(".dx-btn-primary, .dx-round.is-primary")) return sfx.play("select");
    if (t.closest(".dx-btn, .dx-round, .dx-preview-media")) return sfx.play("select", 0.8);
    if (t.closest('[class*="meta-item-container"] a, [class*="meta-item-link"]')) return sfx.play("select", 0.85);
    if (t.closest(`${dpage.ITEM}, ${dpage.VIDEO}`)) return sfx.play("select", 0.85);
    const toggle = t.closest('[class*="toggle-container"]');
    if (toggle) return sfx.play(toggle.classList.contains("checked") ? "toggleOff" : "toggleOn");
    if (t.closest('[class*="control-bar-button-"], [class*="control-bar-buttons-menu-button"]')) return sfx.play("menu", 0.8);
    if (t.closest('[class*="menu-button-container"], [class*="multiselect-menu"] > [class*="button-container"], [class*="filter-button"]')) return sfx.play("menu");
    if (t.closest('[class*="language-option"], [class*="variant-option"], [class*="speed-button"], [class*="option-container"], [class*="chip"]')) return sfx.play("tick", 1.2);
  }

  function onSoundKey(e) {
    if (["Tab", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) lastKeyNav = performance.now();
  }

  function onSoundFocus(e) {
    // Only for keyboard/remote navigation — never on mouse clicks
    if (performance.now() - lastKeyNav > 150 || currentRoute() === "player") return;
    if (e.target instanceof Element && e.target.matches('a, button, [tabindex], [class*="button-container"]')) sfx.play("tick");
  }

