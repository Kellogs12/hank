  // ---------------------------------------------------------------------------
  // Picture enhancement: real-time GPU upscaling + sharpening drawn over the video.
  //  • Sharpen (movies): Catmull-Rom upscale to screen resolution + AMD-style contrast-adaptive sharpening
  //  • Anime: same upscale + the Anime4K (v1) line-thinning / gradient-push passes
  // Everything runs in WebGL2 once per decoded frame; the video keeps playing underneath.
  // ---------------------------------------------------------------------------

  const ENHANCE_LABEL = { off: "Off", sharpen: "Sharpen", anime: "Anime4K", "anime-fast": "Anime4K Fast", auto: "Auto" };

  const GLSL_VERT = `#version 300 es
    in vec2 p; out vec2 uv;
    void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

  // Catmull-Rom bicubic sampling of the video into the output size; luma goes into alpha
  const GLSL_SCALE = `#version 300 es
    precision highp float;
    uniform sampler2D src; uniform vec2 srcSize; uniform float hdr; uniform float peak; uniform float noFlip; uniform float alphaOne; in vec2 uv; out vec4 o;
    // HDR10 (PQ, BT.2020) → SDR BT.709, so HDR films keep their colours
    vec3 pqToLinear(vec3 e) {
      const float m1 = 0.1593017578125, m2 = 78.84375, c1 = 0.8359375, c2 = 18.8515625, c3 = 18.6875;
      vec3 ep = pow(max(e, 0.0), vec3(1.0 / m2));
      return pow(max(ep - c1, 0.0) / (c2 - c3 * ep), vec3(1.0 / m1));
    }
    vec3 srgbEncode(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }
    vec3 toSdr(vec3 e) {
      vec3 l = pqToLinear(e) * (10000.0 / 175.0);            // 1.0 = SDR white (calibrated against Chromium's own HDR→SDR output)
      l = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187) * l;
      l = max(l, 0.0);
      float y = dot(l, vec3(0.2126, 0.7152, 0.0722));
      // leave mid-tones alone; roll highlights off smoothly above the knee
      const float knee = 0.6;
      float yt = y <= knee ? y : knee + (1.0 - knee) * (1.0 - exp(-(y - knee) / (1.0 - knee)));
      l *= yt / max(y, 1e-6);
      return srgbEncode(clamp(l, 0.0, 1.0));
    }
    vec4 cubic(float x) {
      float x2 = x * x, x3 = x2 * x;
      return vec4(-0.5*x3 + x2 - 0.5*x, 1.5*x3 - 2.5*x2 + 1.0, -1.5*x3 + 2.0*x2 + 0.5*x, 0.5*x3 - 0.5*x2);
    }
    void main() {
      vec2 st = vec2(uv.x, noFlip > 0.5 ? uv.y : 1.0 - uv.y) * srcSize - 0.5;
      vec2 f = fract(st); vec2 i = floor(st);
      vec4 wx = cubic(f.x), wy = cubic(f.y);
      vec3 c = vec3(0.0);
      for (int y = -1; y <= 2; y++) {
        vec3 row = vec3(0.0);
        for (int x = -1; x <= 2; x++) {
          vec2 q = (i + vec2(float(x), float(y)) + 0.5) / srcSize;
          row += texture(src, q).rgb * wx[x + 1];
        }
        c += row * wy[y + 1];
      }
      c = clamp(c, 0.0, 1.0);
      if (hdr > 0.5) c = toSdr(c);
      o = vec4(c, alphaOne > 0.5 ? 1.0 : dot(c, vec3(0.299, 0.587, 0.114)));
    }`;

  // AMD FidelityFX CAS (contrast adaptive sharpening), portable version
  const GLSL_CAS = `#version 300 es
    precision highp float;
    uniform sampler2D src; uniform vec2 px; uniform float sharpness; in vec2 uv; out vec4 o;
    vec3 t(vec2 d) { return texture(src, uv + d * px).rgb; }
    void main() {
      vec3 a = t(vec2(-1, 1)), b = t(vec2(0, 1)), c = t(vec2(1, 1));
      vec3 d = t(vec2(-1, 0)), e = t(vec2(0, 0)), f = t(vec2(1, 0));
      vec3 g = t(vec2(-1, -1)), h = t(vec2(0, -1)), i = t(vec2(1, -1));
      vec3 mn = min(min(min(d, e), min(f, b)), h);
      vec3 mn2 = min(mn, min(min(a, c), min(g, i)));
      mn += mn2;
      vec3 mx = max(max(max(d, e), max(f, b)), h);
      vec3 mx2 = max(mx, max(max(a, c), max(g, i)));
      mx += mx2;
      vec3 amp = sqrt(clamp(min(mn, 2.0 - mx) / max(mx, 1e-5), 0.0, 1.0));
      float peak = -1.0 / mix(8.0, 5.0, sharpness);
      vec3 w = amp * peak;
      vec3 outc = (b * w + d * w + f * w + h * w + e) / (1.0 + 4.0 * w);
      o = vec4(clamp(outc, 0.0, 1.0), 1.0);
    }`;

  // Anime4K v1 building blocks. Samples are vec4(rgb, value) where value is luma (push) or 1-gradient.
  const A4K_COMMON = `
    uniform sampler2D src; uniform vec2 px; uniform float strength; in vec2 uv; out vec4 o;
    vec4 s(float x, float y) { return texture(src, uv + vec2(x, y) * px); }
    vec4 mn3(vec4 a, vec4 b, vec4 c) { return min(min(a, b), c); }
    vec4 mx3(vec4 a, vec4 b, vec4 c) { return max(max(a, b), c); }`;

  const GLSL_PUSH = `#version 300 es
    precision highp float;` + A4K_COMMON + `
    vec4 largest(vec4 cc, vec4 lightest, vec4 a, vec4 b, vec4 c) {
      vec4 n = cc * (1.0 - strength) + ((a + b + c) / 3.0) * strength;
      return n.a > lightest.a ? n : lightest;
    }
    void main() {
      vec4 tl = s(-1., 1.), tc = s(0., 1.), tr = s(1., 1.);
      vec4 ml = s(-1., 0.), cc = s(0., 0.), mr = s(1., 0.);
      vec4 bl = s(-1., -1.), bc = s(0., -1.), br = s(1., -1.);
      vec4 lightest = cc, maxDark, minLight;
      maxDark = mx3(br, bc, bl); minLight = mn3(tl, tc, tr);
      if (minLight.a > cc.a && minLight.a > maxDark.a) lightest = largest(cc, lightest, tl, tc, tr);
      else { maxDark = mx3(tl, tc, tr); minLight = mn3(br, bc, bl);
        if (minLight.a > cc.a && minLight.a > maxDark.a) lightest = largest(cc, lightest, br, bc, bl); }
      maxDark = mx3(cc, ml, bc); minLight = mn3(mr, tc, tr);
      if (minLight.a > maxDark.a) lightest = largest(cc, lightest, mr, tc, tr);
      else { maxDark = mx3(cc, mr, tc); minLight = mn3(bl, ml, bc);
        if (minLight.a > maxDark.a) lightest = largest(cc, lightest, bl, ml, bc); }
      maxDark = mx3(ml, tl, bl); minLight = mn3(mr, br, tr);
      if (minLight.a > cc.a && minLight.a > maxDark.a) lightest = largest(cc, lightest, mr, br, tr);
      else { maxDark = mx3(mr, br, tr); minLight = mn3(ml, tl, bl);
        if (minLight.a > cc.a && minLight.a > maxDark.a) lightest = largest(cc, lightest, ml, tl, bl); }
      maxDark = mx3(cc, ml, tc); minLight = mn3(mr, br, bc);
      if (minLight.a > maxDark.a) lightest = largest(cc, lightest, mr, br, bc);
      else { maxDark = mx3(cc, mr, bc); minLight = mn3(tc, ml, tl);
        if (minLight.a > maxDark.a) lightest = largest(cc, lightest, tc, ml, tl); }
      o = lightest;
    }`;

  // Sobel gradient of luma, stored as 1 - |gradient| (so lines are "dark" for the next push)
  const GLSL_GRAD = `#version 300 es
    precision highp float;` + A4K_COMMON + `
    void main() {
      float tl = s(-1., 1.).a, tc = s(0., 1.).a, tr = s(1., 1.).a;
      float ml = s(-1., 0.).a, mr = s(1., 0.).a;
      float bl = s(-1., -1.).a, bc = s(0., -1.).a, br = s(1., -1.).a;
      float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      o = vec4(s(0., 0.).rgb, 1.0 - clamp(sqrt(gx * gx + gy * gy), 0.0, 1.0));
    }`;

  const GLSL_PUSHGRAD = `#version 300 es
    precision highp float;` + A4K_COMMON + `
    vec4 avg(vec4 cc, vec4 a, vec4 b, vec4 c) {
      return vec4(cc.rgb * (1.0 - strength) + ((a + b + c).rgb / 3.0) * strength, 1.0);
    }
    void main() {
      vec4 tl = s(-1., 1.), tc = s(0., 1.), tr = s(1., 1.);
      vec4 ml = s(-1., 0.), cc = s(0., 0.), mr = s(1., 0.);
      vec4 bl = s(-1., -1.), bc = s(0., -1.), br = s(1., -1.);
      vec4 maxDark, minLight;
      maxDark = mx3(br, bc, bl); minLight = mn3(tl, tc, tr);
      if (minLight.a > cc.a && minLight.a > maxDark.a) { o = avg(cc, tl, tc, tr); return; }
      maxDark = mx3(tl, tc, tr); minLight = mn3(br, bc, bl);
      if (minLight.a > cc.a && minLight.a > maxDark.a) { o = avg(cc, br, bc, bl); return; }
      maxDark = mx3(cc, ml, bc); minLight = mn3(mr, tc, tr);
      if (minLight.a > maxDark.a) { o = avg(cc, mr, tc, tr); return; }
      maxDark = mx3(cc, mr, tc); minLight = mn3(bl, ml, bc);
      if (minLight.a > maxDark.a) { o = avg(cc, bl, ml, bc); return; }
      maxDark = mx3(ml, tl, bl); minLight = mn3(mr, br, tr);
      if (minLight.a > cc.a && minLight.a > maxDark.a) { o = avg(cc, mr, br, tr); return; }
      maxDark = mx3(mr, br, tr); minLight = mn3(ml, tl, bl);
      if (minLight.a > cc.a && minLight.a > maxDark.a) { o = avg(cc, ml, tl, bl); return; }
      maxDark = mx3(cc, ml, tc); minLight = mn3(mr, br, bc);
      if (minLight.a > maxDark.a) { o = avg(cc, mr, br, bc); return; }
      maxDark = mx3(cc, mr, bc); minLight = mn3(tc, ml, tl);
      if (minLight.a > maxDark.a) { o = avg(cc, tc, ml, tl); return; }
      o = vec4(cc.rgb, 1.0);
    }`;

  const GLSL_COPY = `#version 300 es
    precision highp float;
    uniform sampler2D src; in vec2 uv; out vec4 o;
    void main() { o = vec4(texture(src, uv).rgb, 1.0); }`;

  const enhance = {
    video: null,
    canvas: null,
    gl: null,
    mode: "off",
    blocked: new WeakSet(),   // videos we can't read (cross-origin) — never retry
    animeCache: new Map(),
    frameCb: 0,

    // ---- what to run -------------------------------------------------------------
    playerTitle() {
      const parts = (location.hash || "").split("/");
      return { type: decodeURIComponent(parts[5] || ""), id: decodeURIComponent(parts[6] || "") };
    },

    isAnime() {
      const { type, id } = this.playerTitle();
      if (!id) return false;
      if (/^(kitsu|mal|anilist|anidb):/i.test(id)) return true;
      if (this.animeCache.has(id)) return this.animeCache.get(id);
      this.animeCache.set(id, false);
      getInfo(type || "series", id).then((info) => {
        const genres = ((info && info.genres) || []).join(" ");
        const anime = /\b(anime|animation)\b/i.test(genres);
        this.animeCache.set(id, anime);
        if (anime) scheduleSync();
      });
      return false;
    },

    wanted() {
      const choice = settings.enhance || "off";
      let mode = "off";
      if (choice === "sharpen" || choice === "anime" || choice === "anime-fast") mode = choice;
      else if (choice === "auto") mode = this.isAnime() ? "anime" : "sharpen";
      // a step-down after dropped frames applies until the next video
      if (this.forced && this.forcedFor === this.video) {
        const rank = { off: 0, sharpen: 1, "anime-fast": 2, anime: 3 };
        if (rank[this.forced] < rank[mode]) mode = this.forced;
      }
      return mode;
    },

    ensure() {
      if (window.__dxbiMpv) { this.ensureMpv(); return; }
      if (currentRoute() !== "player") { this.stop(); return; }
      this.ensureButton();
      const v = document.querySelector('[class*="player-container"] video');
      const mode = v && !this.blocked.has(v) ? this.wanted() : "off";
      if (mode === "off") { this.stop(); return; }
      if (v !== this.video || !this.canvas || !this.canvas.isConnected) {
        this.stop();
        this.start(v);
      }
      this.mode = mode;
    },

    // ---- The dx.bi app's mpv player: the same choices, run by mpv as user shaders ----
    mpvMode: "off",

    ensureMpv() {
      const mode = currentRoute() === "player" ? this.wanted() : "off";
      if (currentRoute() === "player") this.ensureButton();
      this.mode = mode;
      if (mode === this.mpvMode) return;
      this.mpvMode = mode;
      const src = anime4kShaders();
      const shaders =
        mode === "anime" ? [{ name: "anime4k-restore-m", source: src.restoreM }, { name: "anime4k-upscale-m", source: src.upscaleM }]
        : mode === "anime-fast" ? [{ name: "anime4k-restore-s", source: src.restoreS }, { name: "anime4k-upscale-s", source: src.upscaleS }]
        : mode === "sharpen" ? [{ name: "dxbi-sharpen", source: MPV_SHARPEN }]
        : [];
      window.__dxbiMpv.shaders(shaders);
      log(`picture enhancement in mpv: ${mode}`);
    },

    // ---- GL setup ----------------------------------------------------------------
    start(v) {
      const host = v.parentElement;
      const canvas = document.createElement("canvas");
      canvas.className = "dx-enhance";
      const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
      if (!gl) return;
      host.insertBefore(canvas, v.nextSibling);
      this.video = v;
      this.canvas = canvas;
      this.gl = gl;
      this.programs = {
        scale: this.program(GLSL_SCALE), cas: this.program(GLSL_CAS), push: this.program(GLSL_PUSH),
        grad: this.program(GLSL_GRAD), pushgrad: this.program(GLSL_PUSHGRAD), copy: this.program(GLSL_COPY),
      };
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      this.videoTex = this.texture();
      this.targets = {};
      this.chains = {};
      // Anime4K's network layers need float render targets
      this.floatOK = !!gl.getExtension("EXT_color_buffer_float");
      v.setAttribute("data-dx-enhanced", "");
      this.startSubtitles(v);
      const loop = () => {
        if (!this.video) return;
        this.render();
        this.frameCb = this.video.requestVideoFrameCallback ? this.video.requestVideoFrameCallback(loop) : requestAnimationFrame(loop);
      };
      loop();
      this.onResize = () => this.render(true);
      window.addEventListener("resize", this.onResize);
      v.addEventListener("seeked", this.onResize);
      v.addEventListener("pause", this.onResize);
    },

    stop() {
      if (!this.video && !this.canvas) return;
      if (this.video) {
        if (this.video.cancelVideoFrameCallback && this.frameCb) this.video.cancelVideoFrameCallback(this.frameCb);
        this.video.removeAttribute("data-dx-enhanced");
        this.video.removeEventListener("seeked", this.onResize);
        this.video.removeEventListener("pause", this.onResize);
      }
      window.removeEventListener("resize", this.onResize);
      this.stopSubtitles();
      if (this.gl) {
        const ext = this.gl.getExtension("WEBGL_lose_context");
        if (ext) ext.loseContext();
      }
      if (this.canvas) this.canvas.remove();
      this.video = null;
      this.canvas = null;
      this.gl = null;
      this.mode = "off";
    },

    program(fragment) {
      const gl = this.gl;
      const compile = (type, srcText) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, srcText);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        return sh;
      };
      const p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, GLSL_VERT));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragment));
      gl.bindAttribLocation(p, 0, "p");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    },

    texture() {
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    },

    target(key, w, h, float) {
      const gl = this.gl;
      let t = this.targets[key];
      if (!t) {
        t = { tex: this.texture(), fb: gl.createFramebuffer(), w: 0, h: 0 };
        this.targets[key] = t;
      }
      if (t.w !== w || t.h !== h) {
        gl.bindTexture(gl.TEXTURE_2D, t.tex);
        if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
        t.w = w;
        t.h = h;
      }
      return t;
    },

    pass(prog, inputTex, out, w, h, uniforms) {
      const gl = this.gl;
      gl.useProgram(prog);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
      gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, inputTex);
      gl.uniform1i(gl.getUniformLocation(prog, "src"), 0);
      // Uniforms persist per program between draws, so options a pass doesn't mention must be
      // reset — otherwise the final pass's noFlip/alphaOne leak into the next frame's first
      // pass and the picture turns upside down from the second frame on
      for (const [name, value] of Object.entries({ noFlip: 0, alphaOne: 0, ...uniforms })) {
        const loc = gl.getUniformLocation(prog, name);
        if (Array.isArray(value)) gl.uniform2f(loc, value[0], value[1]);
        else gl.uniform1f(loc, value);
      }
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    // HDR10 frames arrive as raw PQ signal on the GPU — note it so the shader tone-maps them
    detectHdr(v) {
      this.hdrFor = v.currentSrc;
      this.isHdr = false;
      this.peak = 9.0; // highlight roll-off, matched to Chromium's own HDR→SDR output
      try {
        const frame = new VideoFrame(v);
        const cs = frame.colorSpace || {};
        this.isHdr = cs.transfer === "pq";
        frame.close();
      } catch (_) { this.hdrFor = null; /* no frame yet — try again next frame */ }
    },

    // Where the whole frame is drawn inside the player (it can reach past the edges when zoomed)
    layout() {
      return pictureBox(this.video).frame;
    },

    render(force) {
      const v = this.video;
      const gl = this.gl;
      if (!v || !gl || v.readyState < 2 || !v.videoWidth) return;
      const L = this.layout();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // cap the work at 4K output
      const k = Math.min(1, 3840 / (L.w * dpr), 2160 / (L.h * dpr));
      const W = Math.max(2, Math.round(L.w * dpr * k));
      const H = Math.max(2, Math.round(L.h * dpr * k));
      const c = this.canvas;
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const st = c.style;
      const css = `${Math.round(L.left)}px,${Math.round(L.top)}px,${Math.round(L.w)}px,${Math.round(L.h)}px`;
      if (c.dataset.box !== css) {
        c.dataset.box = css;
        st.left = Math.round(L.left) + "px";
        st.top = Math.round(L.top) + "px";
        st.width = Math.round(L.w) + "px";
        st.height = Math.round(L.h) + "px";
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
      try {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
      } catch (err) {
        // cross-origin stream without CORS: the GPU isn't allowed to read it
        this.blocked.add(v);
        log("enhancement unavailable for this stream", err && err.name);
        playerToast(t("Picture enhancement isn't available for this stream"));
        this.stop();
        return;
      }
      const P = this.programs;
      const px = [1 / W, 1 / H];
      if (this.hdrFor !== v.currentSrc) this.detectHdr(v);
      this.watchPerformance(v);
      if ((this.mode === "anime" || this.mode === "anime-fast") && this.floatOK) {
        this.runAnime4K(W, H);
        return;
      }
      const a = this.target("a", W, H);
      this.pass(P.scale, this.videoTex, a, W, H, { srcSize: [v.videoWidth, v.videoHeight], hdr: this.isHdr ? 1 : 0, peak: this.peak });
      if (this.mode === "anime" || this.mode === "anime-fast") {
        // no float render targets on this GPU: classic Anime4K v1 line passes instead
        const b = this.target("b", W, H);
        // Anime4K v1: push colour (thin lines) → gradient → push gradient (sharpen edges)
        this.pass(P.push, a.tex, b, W, H, { px, strength: 0.33 });
        this.pass(P.grad, b.tex, a, W, H, { px });
        this.pass(P.pushgrad, a.tex, b, W, H, { px, strength: 1.0 });
        this.pass(P.cas, b.tex, null, W, H, { px, sharpness: 0.15 });
      } else {
        this.pass(P.cas, a.tex, null, W, H, { px, sharpness: 0.45 });
      }
    },

    // ---- Anime4K v4 (bloc97/Anime4K, MIT) through a small mpv user-shader runtime ----
    chain(mode) {
      if (this.chains[mode]) return this.chains[mode];
      const src = anime4kShaders();
      const files = mode === "anime-fast" ? [src.restoreS, src.upscaleS] : [src.restoreM, src.upscaleM];
      const passes = files.flatMap(parseMpvHooks).filter((p) => p.hook === "MAIN");
      for (const p of passes) this.compileHook(p);
      this.chains[mode] = passes;
      return passes;
    },

    compileHook(p) {
      // every texture a pass can see, with mpv's helper macros (X_tex, X_texOff, X_pos, X_pt, X_size)
      const names = [...new Set(["MAIN", ...p.binds.filter((b) => b !== "HOOKED")])];
      let head = "#version 300 es\nprecision highp float;\nprecision highp int;\nin vec2 uv; out vec4 dxOut;\n";
      const macros = (alias, real) =>
        `#define ${alias}_raw ${real}_raw\n#define ${alias}_pos uv\n#define ${alias}_size ${real}_size\n` +
        `#define ${alias}_pt (1.0 / ${real}_size)\n#define ${alias}_tex(p) texture(${real}_raw, p)\n` +
        `#define ${alias}_texOff(o) texture(${real}_raw, uv + (1.0 / ${real}_size) * (o))\n`;
      for (const n of names) {
        head += `uniform sampler2D ${n}_raw; uniform vec2 ${n}_size;\n`;
        head += macros(n, n).split("\n").filter((l) => !/_raw \w+_raw$|_size \w+_size$/.test(l)).join("\n") + "\n";
      }
      head += macros("HOOKED", "MAIN");
      p.names = names;
      p.program = this.program(head + p.body + "\nvoid main() { dxOut = hook(); }\n");
      const gl = this.gl;
      p.locs = names.map((n) => [n, gl.getUniformLocation(p.program, n + "_raw"), gl.getUniformLocation(p.program, n + "_size")]);
    },

    runAnime4K(W, H) {
      const gl = this.gl;
      const v = this.video;
      const P = this.programs;
      const nat = { w: v.videoWidth, h: v.videoHeight };
      // the picture at its native size (tone-mapped if HDR) is Anime4K's input
      const input = this.target("in", nat.w, nat.h, true);
      this.pass(P.scale, this.videoTex, input, nat.w, nat.h, { srcSize: [nat.w, nat.h], hdr: this.isHdr ? 1 : 0, peak: this.peak, alphaOne: 1 });
      const tex = { MAIN: { tex: input.tex, w: nat.w, h: nat.h } };
      const sizes = () => {
        const out = { OUTPUT: { w: W, h: H }, NATIVE: nat, HOOKED: tex.MAIN };
        for (const [k, t] of Object.entries(tex)) out[k] = t;
        return out;
      };
      this.chain(this.mode).forEach((p, i) => {
        const sz = sizes();
        if (p.when && !rpn(p.when, sz)) return;
        const w = Math.max(1, Math.round(p.width ? rpn(p.width, sz) : tex.MAIN.w));
        const h = Math.max(1, Math.round(p.height ? rpn(p.height, sz) : tex.MAIN.h));
        const out = this.target("k" + i, w, h, true);
        gl.useProgram(p.program);
        gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
        gl.viewport(0, 0, w, h);
        p.locs.forEach(([name, raw, size], unit) => {
          const t = tex[name] || tex.MAIN;
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, t.tex);
          gl.uniform1i(raw, unit);
          gl.uniform2f(size, t.w, t.h);
        });
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        tex[p.save || "MAIN"] = { tex: out.tex, w, h };
      });
      // final resample to the exact screen size
      this.pass(P.scale, tex.MAIN.tex, null, W, H, { srcSize: [tex.MAIN.w, tex.MAIN.h], hdr: 0, peak: 1, noFlip: 1, alphaOne: 1 });
    },

    // If the GPU can't keep up (frames being dropped), step down quietly: Anime 4K → Fast → off
    watchPerformance(v) {
      const now = performance.now();
      if (!this.perf || this.perf.video !== v) {
        this.perf = { video: v, at: now, q: v.getVideoPlaybackQuality() };
        return;
      }
      if (now - this.perf.at < 6000 || v.paused) return;
      const q = v.getVideoPlaybackQuality();
      const shown = q.totalVideoFrames - this.perf.q.totalVideoFrames;
      const dropped = q.droppedVideoFrames - this.perf.q.droppedVideoFrames;
      this.perf = { video: v, at: now, q };
      if (shown > 30 && dropped / shown > 0.08) {
        const lower = { anime: "anime-fast", "anime-fast": "sharpen", sharpen: "off" }[this.mode];
        if (!lower) return;
        this.forced = lower;
        this.forcedFor = v;
        playerToast(lower === "off" ? t("Picture enhancement paused to keep playback smooth") : t("Picture enhancement lowered to {mode} to keep playback smooth", { mode: t(ENHANCE_LABEL[lower]) }));
        scheduleSync();
      }
    },

    // ---- subtitles drawn by the video itself would sit under the canvas: mirror them on top ----
    startSubtitles(v) {
      const layer = document.createElement("div");
      layer.className = "dx-enhance-subs";
      v.parentElement.appendChild(layer);
      this.subLayer = layer;
      this.onCue = () => this.drawSubtitles();
      for (const track of v.textTracks) track.addEventListener("cuechange", this.onCue);
      this.onTracks = () => {
        for (const track of v.textTracks) {
          track.removeEventListener("cuechange", this.onCue);
          track.addEventListener("cuechange", this.onCue);
        }
        this.drawSubtitles();
      };
      v.textTracks.addEventListener("addtrack", this.onTracks);
      v.textTracks.addEventListener("change", this.onTracks);
      this.drawSubtitles();
    },

    stopSubtitles() {
      const v = this.video;
      if (v && this.onCue) {
        for (const track of v.textTracks) track.removeEventListener("cuechange", this.onCue);
        v.textTracks.removeEventListener("addtrack", this.onTracks);
        v.textTracks.removeEventListener("change", this.onTracks);
      }
      if (this.subLayer) this.subLayer.remove();
      this.subLayer = null;
    },

    drawSubtitles() {
      const v = this.video;
      const layer = this.subLayer;
      if (!v || !layer) return;
      const lines = [];
      for (const track of v.textTracks) {
        if (track.mode !== "showing" || !track.activeCues) continue;
        for (const cue of track.activeCues) lines.push(cue);
      }
      if (!lines.length) { layer.replaceChildren(); return; }
      const cs = getComputedStyle(v, "::cue");
      const L = pictureBox(v).visible;
      layer.style.left = Math.round(L.left) + "px";
      layer.style.width = Math.round(L.w) + "px";
      const first = lines[0];
      const fromBottom = first && !first.snapToLines && typeof first.line === "number" ? Math.max(0, 100 - first.line) : 7;
      layer.style.top = "";
      layer.style.bottom = `calc(${Math.round(v.parentElement.getBoundingClientRect().height - (L.top + L.h))}px + ${fromBottom}% )`;
      layer.replaceChildren(...lines.map((cue) => {
        const span = document.createElement("span");
        span.className = "dx-enhance-cue";
        span.style.font = cs.font;
        span.style.color = cs.color;
        span.style.backgroundColor = cs.backgroundColor;
        span.style.textShadow = cs.textShadow;
        span.textContent = cue.text.replace(/<[^>]+>/g, "");
        return span;
      }));
    },

    // ---- player button ----------------------------------------------------------
    ensureButton() {
      const row = document.querySelector('[class*="player-container"] [class*="control-bar-buttons-container"]');
      if (!row || row.querySelector(":scope > .dx-enh-btn")) {
        const b = row && row.querySelector(":scope > .dx-enh-btn");
        if (b) b.classList.toggle("is-on", this.mode !== "off");
        return;
      }
      const b = document.createElement("div");
      b.className = "dx-seek dx-enh-btn";
      b.setAttribute("role", "button");
      b.innerHTML = ICONS.enhance;
      b.title = t("Picture enhancement");
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const order = ["off", "auto", "sharpen", "anime", "anime-fast"];
        this.forced = null;
        const next = order[(order.indexOf(settings.enhance || "off") + 1) % order.length];
        settings.enhance = next;
        persistSettings();
        if (API) API.saveSetting("enhance", next).catch(() => {});
        this.ensure();
        const shown = next === "auto" ? t("Auto ({mode})", { mode: t(ENHANCE_LABEL[this.wanted()]) }) : t(ENHANCE_LABEL[next]);
        playerToast(t("Picture enhancement: {mode}", { mode: shown }));
        b.classList.toggle("is-on", this.mode !== "off");
      });
      row.append(b);
    },
  };

  // mpv user-shader file → passes ({hook, binds, save, width, height, when, body})
  function parseMpvHooks(text) {
    const passes = [];
    for (const chunk of text.split(/^(?=\/\/!DESC)/m)) {
      if (!chunk.startsWith("//!DESC")) continue;
      const p = { binds: [], body: [] };
      for (const line of chunk.split("\n")) {
        const m = /^\/\/!(\w+)\s*(.*)$/.exec(line);
        if (!m) { p.body.push(line); continue; }
        if (m[1] === "BIND") p.binds.push(m[2].trim());
        else p[m[1].toLowerCase()] = m[2].trim();
      }
      p.body = p.body.join("\n");
      passes.push(p);
    }
    return passes;
  }

  // mpv's reverse-polish size/condition expressions, e.g. "OUTPUT.w MAIN.w / 1.200 >"
  function rpn(expr, sizes) {
    const st = [];
    for (const tok of expr.trim().split(/\s+/)) {
      const ref = /^(\w+)\.(w|h|width|height)$/.exec(tok);
      if (ref) {
        const s = sizes[ref[1]];
        st.push(s ? (ref[2][0] === "w" ? s.w : s.h) : 0);
      } else if (/^-?\d*\.?\d+$/.test(tok)) {
        st.push(parseFloat(tok));
      } else if (tok === "!") {
        st.push(st.pop() ? 0 : 1);
      } else {
        const b = st.pop();
        const a = st.pop();
        st.push({ "+": a + b, "-": a - b, "*": a * b, "/": a / b, ">": +(a > b), "<": +(a < b), "=": +(a === b) }[tok] ?? 0);
      }
    }
    return st.pop() || 0;
  }

  // Small message in the player (e.g. "Picture enhancement: Anime4K")
  function playerToast(text) {
    const root = document.querySelector('[class*="player-container"]');
    if (!root) return;
    let t = root.querySelector(":scope > .dx-player-toast");
    if (!t) {
      t = document.createElement("div");
      t.className = "dx-player-toast";
      root.append(t);
    }
    t.textContent = text;
    t.classList.remove("is-on");
    void t.offsetWidth;
    t.classList.add("is-on");
    clearTimeout(t._hide);
    t._hide = setTimeout(() => t.classList.remove("is-on"), 1800);
  }

