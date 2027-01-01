  // ---------------------------------------------------------------------------
  // Built-in extras: subtitle styles, skip intro/credits, picture-in-picture, addon order & backup.
  // Their styles live here (not in the theme) so they also work with other themes.
  // ---------------------------------------------------------------------------

  // CSS can't call t(), so its few words go in once, as CSS strings
  const cssLabel = (text) => JSON.stringify(t(text));
  const EXTRAS_CSS = `
  html.dx-mini [class*="control-bar-container"], html.dx-mini [class*="nav-bar-layer"], html.dx-mini .dx-player-flash, html.dx-mini .dxe-skip, html.dx-mini .dx-player-toast { display: none !important; }
  .dx-mini-ui { position: absolute; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; opacity: 0; transition: opacity .2s; background: linear-gradient(rgba(0,0,0,.55), transparent 35%, transparent 70%, rgba(0,0,0,.55)); cursor: grab; user-select: none; touch-action: none; }
  html.dx-mini body:hover .dx-mini-ui, .dx-mini-ui.is-held { opacity: 1; }
  .dx-mini-ui.is-held { cursor: grabbing; }
  .dx-mini-grip { position: absolute; right: 0; bottom: 0; width: 1.4rem; height: 1.4rem; cursor: nwse-resize; touch-action: none; background: linear-gradient(135deg, transparent 50%, rgba(255,255,255,.75) 50%, rgba(255,255,255,.75) 58%, transparent 58%, transparent 70%, rgba(255,255,255,.75) 70%, rgba(255,255,255,.75) 78%, transparent 78%); }
  .dx-mini-top { position: absolute; top: .5rem; right: .5rem; display: flex; gap: .35rem; }
  .dx-mini-btn { display: inline-flex; align-items: center; justify-content: center; width: 2.2rem; height: 2.2rem; padding: 0; border: 0; border-radius: 50%; background: rgba(0,0,0,.45); color: #fff; cursor: pointer; }
  .dx-mini-btn:hover { background: rgba(255,255,255,.22); }
  .dx-mini-btn svg { width: 1.1rem; height: 1.1rem; }
  .dx-mini-btn.is-play { width: 3.4rem; height: 3.4rem; }
  .dx-mini-btn.is-play svg { width: 1.6rem; height: 1.6rem; }
  .dx-mini-line { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255,255,255,.2); }
  .dx-mini-line i { display: block; height: 100%; width: 0; background: var(--dx-accent, #e50914); }
  [data-dx-tint] { --dx-accent: var(--dx-title-colour); --dx-accent-hover: color-mix(in srgb, var(--dx-accent) 85%, white); --dx-accent-soft: color-mix(in srgb, var(--dx-accent) 18%, transparent); --primary-accent-color: var(--dx-accent); --secondary-accent-color: var(--dx-accent); }
  #app [data-dx-tint] [class*="meta-preview-container"] [class*="action-button-container"][class*="wide"] { background: var(--dx-accent) !important; }
  #app [data-dx-tint] [class*="meta-preview-container"] [class*="action-button-container"][class*="wide"]:hover, #app [data-dx-tint] [class*="meta-preview-container"] [class*="action-button-container"][class*="wide"]:focus-visible { background: var(--dx-accent-hover) !important; }
  #app [data-dx-tint] [class*="meta-preview-container"] [class*="action-button-container"][class*="wide"] * { color: #fff !important; fill: #fff !important; }
  .dx-keyshield { position: fixed; inset: 0; z-index: 2147483000; cursor: none; background: transparent; }
  .dxe-skip { position: absolute; z-index: 7; right: 3.2rem; bottom: 9.5rem; display: inline-flex; align-items: center; gap: .7rem; height: 3.1rem; padding: 0 1.3rem 0 1.5rem; border: 1px solid rgba(255,255,255,.55); border-radius: 8px; background: rgba(24,24,24,.72); backdrop-filter: blur(10px); color: #fff; font: 700 1rem Inter, system-ui, sans-serif !important; cursor: pointer; opacity: 0; transform: translateY(6px); pointer-events: none; transition: opacity .2s ease, transform .2s ease, background-color .15s, border-color .15s; }
  .dxe-skip.is-on { opacity: 1; transform: none; pointer-events: auto; }
  .dxe-skip:hover, .dxe-skip:focus-visible { background: #fff; color: #000; border-color: #fff; }
  .dxe-skip svg { width: 1.3rem; height: 1.3rem; fill: currentColor; }
  .dxe-addon-btn { display: inline-flex; align-items: center; gap: .5rem; height: 2.9rem; padding: 0 1.2rem; margin-left: .8rem; border-radius: 8px; background: rgba(255,255,255,.1); color: #fff; font: 700 .88rem Inter, system-ui, sans-serif !important; cursor: pointer; white-space: nowrap; transition: background-color .15s; }
  .dxe-addon-btn:hover, .dxe-addon-btn:focus-visible { background: rgba(255,255,255,.18); }
  .dxe-addon-btn svg { width: 1.15rem; height: 1.15rem; }
  .dxe-modal { position: fixed; inset: 0; z-index: 100002; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.6); backdrop-filter: blur(4px); font-family: Inter, system-ui, sans-serif; }
  .dxe-sheet { width: 34rem; max-width: calc(100vw - 2rem); max-height: calc(100vh - 4rem); display: flex; flex-direction: column; border-radius: 14px; background: rgba(20,20,22,.97); border: 1px solid rgba(255,255,255,.09); box-shadow: 0 30px 80px rgba(0,0,0,.6); color: #fff; }
  .dxe-sheet * { box-sizing: border-box; }
  .dxe-head { display: flex; align-items: flex-start; gap: .9rem; padding: 1.3rem 1.4rem .8rem; }
  .dxe-head b { flex: 1; font: 800 1.2rem/1.25 Inter, system-ui, sans-serif !important; }
  .dxe-head small { display: block; margin-top: .3rem; color: rgba(255,255,255,.5); font: 500 .8rem/1.4 Inter, system-ui, sans-serif !important; }
  .dxe-list { flex: 1; overflow-y: auto; padding: .2rem .8rem; display: flex; flex-direction: column; gap: .35rem; }
  .dxe-row { display: flex; align-items: center; gap: .9rem; padding: .55rem .6rem; border-radius: 8px; background: rgba(255,255,255,.04); cursor: grab; user-select: none; }
  .dxe-row.is-dragging { opacity: .4; }
  .dxe-row.is-over { box-shadow: inset 0 2px 0 var(--dx-accent, #e50914); }
  .dxe-num { width: 1.4rem; color: rgba(255,255,255,.35); font: 700 .8rem Inter, system-ui, sans-serif !important; text-align: right; }
  .dxe-logo { width: 2.2rem; height: 2.2rem; flex: none; border-radius: 8px; object-fit: contain; background: rgba(255,255,255,.06); }
  .dxe-name { flex: 1; min-width: 0; font: 700 .88rem/1.3 Inter, system-ui, sans-serif !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxe-name span { display: block; color: rgba(255,255,255,.45); font: 500 .72rem/1.3 Inter, system-ui, sans-serif !important; overflow: hidden; text-overflow: ellipsis; }
  .dxe-move { width: 2rem; height: 2rem; display: flex; align-items: center; justify-content: center; border-radius: 8px; color: rgba(255,255,255,.6); cursor: pointer; }
  .dxe-move:hover, .dxe-move:focus-visible { background: rgba(255,255,255,.1); color: #fff; }
  .dxe-move svg { width: 1rem; height: 1rem; }
  .dxe-foot { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; padding: 1rem 1.4rem 1.3rem; }
  .dxe-foot .dxe-spacer { flex: 1; }
  .dxe-about p { margin: 0 0 .8rem; padding: 0 1.4rem; color: rgba(255,255,255,.75); font-size: .88rem; line-height: 1.55; }
  .dxe-about a { text-decoration: none; }
  .dxe-btn { height: 2.5rem; padding: 0 1rem; display: inline-flex; align-items: center; gap: .35rem; border: 0; border-radius: 8px; background: rgba(255,255,255,.1); color: #fff; font: 700 .88rem Inter, system-ui, sans-serif !important; cursor: pointer; }
  .dxe-btn:hover, .dxe-btn:focus-visible { background: rgba(255,255,255,.17); }
  .dxe-btn.is-primary { background: var(--dx-accent, #e50914); }
  .dxe-btn:disabled { opacity: .4; cursor: default; }
  .dxe-anime-row { display: flex; align-items: center; gap: .9rem; padding: .8rem 0; border-bottom: 1px solid rgba(255,255,255,.08); }
  .dxe-anime-row b { flex: 1; font: 700 1rem Inter, system-ui, sans-serif !important; }
  .dxe-anime-row small { display: block; margin-top: .15rem; color: rgba(255,255,255,.55); font: 500 .8rem Inter, system-ui, sans-serif !important; }
  .dxe-anime-code { margin-top: 1rem; }
  .dxe-anime-qr { display: block; width: 14rem; height: 14rem; margin: .6rem 0; background: #fff; border-radius: 8px; fill: #000; }
  .dxe-track-code { font: 800 2rem ui-monospace, monospace !important; letter-spacing: .2em; color: #fff; margin: .4rem 0 !important; }
  .dxe-anime-link { font: 500 .72rem ui-monospace, monospace !important; color: rgba(255,255,255,.6); word-break: break-all; }
  .dxe-anime-btns { display: flex; gap: .5rem; margin-top: .7rem; }
  .dxe-anime-error { margin-top: .6rem !important; color: #ff8a80; }
  .dxe-input { width: 13rem; max-width: 40vw; padding: .5rem .7rem; border-radius: 8px; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.06); color: #fff; font: 500 .88rem Inter, system-ui, sans-serif; }
  .dxe-debrid-link { color: inherit !important; font: inherit !important; text-decoration: underline; }
  .dxe-input:focus-visible { outline: 2px solid var(--dx-accent, #e50914); outline-offset: 1px; }
  .dxe-anime-last { margin-top: 1rem !important; color: #8ee59a; }
  .dxe-anime-note { margin: 1rem 0 1.3rem !important; color: rgba(255,255,255,.5); font-size: .8rem !important; }
  .dxe-text { padding: 0 1.4rem; color: rgba(255,255,255,.75); }
  .dxe-text p { margin: 0 0 .7rem; font: 500 .88rem/1.55 Inter, system-ui, sans-serif !important; }
  .dxe-text b { color: #fff; font-weight: 700 !important; }
  [data-dx-needs-app] { opacity: .65; }
  .dxv-top[data-dx-cache-label]::after, [data-dx-cache]:not([data-dxv])::after { content: attr(data-dx-cache-label); margin-left: .5rem; padding: .1rem .45rem; border-radius: 4px; background: rgba(255,255,255,.14); color: #fff; font: 600 .72rem Inter, system-ui, sans-serif; white-space: nowrap; }
  [data-dx-cache="caching"] .dxv-top[data-dx-cache-label]::after, [data-dx-cache="caching"]:not([data-dxv])::after { background: rgba(255,196,0,.22); }
  [data-dx-cache="ready"] .dxv-top[data-dx-cache-label]::after, [data-dx-cache="ready"]:not([data-dxv])::after { background: rgba(70,211,105,.25); }
  [data-dx-cache="failed"] .dxv-top[data-dx-cache-label]::after, [data-dx-cache="failed"]:not([data-dxv])::after { background: rgba(255,107,107,.25); }
  [data-dx-needs-app] .dxv-top::after { content: ${cssLabel("Needs the app or debrid")}; margin-left: .5rem; padding: .1rem .45rem; border-radius: 4px; background: rgba(255,255,255,.14); color: #fff; font: 700 .72rem/1.4 Inter, system-ui, sans-serif; white-space: nowrap; }
  .dx-row-off { display: none !important; }
  [data-dx-ordered] { display: flex; flex-direction: column; }
  [data-dx-ordered] > * { flex: none; }
  .dxh-row { flex: none; cursor: default; gap: .35rem; }
  .dxh-row.is-off .dxe-name { opacity: .5; }
  .dxh-row .dxe-move { flex: none; border: 0; background: none; }
  .dxh-row .dxe-move:disabled { opacity: .25; cursor: default; }
  .dxh-rename { flex: 1; min-width: 0; height: 2.4rem; padding: 0 .7rem; border: 2px solid rgba(255,255,255,.4); border-radius: 8px; background: #111; color: #fff; font: 700 .88rem Inter, system-ui, sans-serif !important; }
  .dx-clock { position: absolute; top: 1.1rem; right: calc(var(--dx-window-buttons, 0px) + 1.5rem); color: #fff; font: 600 1rem/1 Inter, system-ui, sans-serif !important; text-shadow: 0 1px 6px rgba(0,0,0,.8); pointer-events: none; font-variant-numeric: tabular-nums; }
  .dxe-placeholder { position: absolute; inset: 0; z-index: 6; display: flex; align-items: center; justify-content: center; background: rgba(8,8,10,.92); backdrop-filter: blur(6px); }
  .dxe-placeholder .dxe-playhelp { margin: 0 auto; }
  .dxe-playhelp { max-width: 36rem; margin: 1.2rem auto 0; padding: 0 1.5rem; text-align: center; color: rgba(255,255,255,.75); pointer-events: auto; }
  .dxe-playhelp p { margin: 0; font: 500 1rem/1.55 Inter, system-ui, sans-serif !important; }
  .dxe-playhelp p b, .dxe-playhelp p i { font: inherit !important; }
  .dxe-playhelp p b { display: block; margin-bottom: .3rem; color: #fff; font-weight: 700 !important; }
  .dxe-playhelp-btns { display: flex; flex-wrap: wrap; justify-content: center; gap: .7rem; margin-top: 1.2rem; }
  .dxe-msg { width: 100%; color: rgba(255,255,255,.55); font: 500 .8rem/1.45 Inter, system-ui, sans-serif !important; }
  .dxe-msg.is-bad { color: #ff6b6b; }
  .dxe-msg.is-good { color: #4ade80; }
  .dxe-share-body, .dxe-setup-body { display: flex; flex-direction: column; gap: .7rem; min-height: 0; padding: 0 1.4rem; overflow-y: auto; }
  .dxe-share-body .dxe-list { padding: 0; max-height: 50vh; }
  .dxe-share-body .dxe-row { cursor: default; }
  .dxe-share-link { width: 100%; max-width: none; font: 500 .72rem ui-monospace, monospace; }
  .dxe-share-in { width: auto; flex: none; }
  .dxe-setup-body { padding-bottom: .4rem; }
  .dxe-setup-accents { display: flex; flex-wrap: wrap; gap: .35rem; }
  .dxe-setup-accents i { width: .8rem; height: .8rem; border-radius: 50%; }
  .dxe-setup-accents .is-on { box-shadow: inset 0 0 0 2px #fff; }
  .dxe-sheet.is-wide { width: 62rem; }
  .dxe-sheet.is-keys { width: 44rem; }
  /* one group with the IMDb rating: Stremio spaces that row wider than these chips need */
  .dx-scores { display: inline-flex; flex-wrap: wrap; gap: .5rem; margin-left: -.6rem; cursor: pointer; }
  .dx-score { --c: 255,255,255; height: 1.9rem; display: inline-flex; align-items: center; gap: .35rem; padding: 0 .6rem; border-radius: 4px; background: rgba(var(--c),.12); border: 1px solid rgba(var(--c),.4); color: #fff; transition: background-color .2s; }
  .dx-scores:hover .dx-score, .dx-scores:focus-visible .dx-score { background: rgba(var(--c),.22); }
  .dx-score b { font: 800 1rem/1 Inter, system-ui, sans-serif !important; }
  .dx-score i { font: 700 .65rem/1 Inter, system-ui, sans-serif !important; font-style: normal; letter-spacing: .06em; text-transform: uppercase; color: rgb(var(--c)); }
  .dx-score.is-rt { --c: 250,80,40; }
  .dx-score.is-rt.is-low { --c: 120,200,70; }
  .dx-score.is-mc { --c: 102,204,51; }
  .dx-score.is-mc.is-mixed { --c: 255,204,51; }
  .dx-score.is-mc.is-low { --c: 255,70,70; }
  .dx-score.is-lb { --c: 0,224,84; }
  /* the bottom margin matches Stremio's own action buttons, so the row lines up */
  .dx-reviews-btn:not([data-dx-native]) { height: 3rem; margin-bottom: 1rem; display: inline-flex; align-items: center; gap: .5rem; padding: 0 1.25rem 0 1.05rem; border-radius: 999px; background: rgba(42,42,48,.65); border: 1.5px solid rgba(255,255,255,.28); color: #fff; cursor: pointer; user-select: none; transition: background-color .2s, border-color .2s, transform .2s cubic-bezier(.16,1,.3,1); }
  .dx-reviews-btn:not([data-dx-native]):hover, .dx-reviews-btn:not([data-dx-native]):focus-visible { border-color: #fff; background: rgba(255,255,255,.12); transform: translateY(-1px); outline: none; }
  .dx-reviews-btn:not([data-dx-native]) svg { width: 1.25rem; height: 1.25rem; flex: none; }
  .dx-reviews-btn:not([data-dx-native]) span { font: 700 1rem/1 Inter, system-ui, sans-serif !important; }
  a.dx-anime-link { text-decoration: none; }
  .dxe-sheet.is-reviews { width: 46rem; }
  .dxr-body { flex: 1; min-height: 0; overflow-y: auto; padding: .2rem 1.4rem 1.4rem; display: flex; flex-direction: column; gap: 1.6rem; }
  .dxr-body > * { flex: none; }
  .dxr-loading { padding: 2.5rem 0; text-align: center; color: rgba(255,255,255,.5); font: 500 .88rem Inter, system-ui, sans-serif !important; }
  .dxr-scores { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: .7rem; }
  .dxr-score { display: flex; flex-direction: column; gap: .25rem; padding: .85rem .95rem; border-radius: 14px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.07); color: #fff; text-decoration: none; }
  a.dxr-score:hover, a.dxr-score:focus-visible { background: rgba(255,255,255,.09); }
  .dxr-score b { font: 800 1.6rem/1.1 Inter, system-ui, sans-serif !important; }
  .dxr-score span { font: 700 .8rem/1.3 Inter, system-ui, sans-serif !important; }
  .dxr-score small { color: rgba(255,255,255,.5); font: 500 .72rem/1.3 Inter, system-ui, sans-serif !important; }
  .dxr-wiki p, .dxr-text p { margin: 0 0 .7rem; color: rgba(255,255,255,.82); font: 400 .88rem/1.6 Inter, system-ui, sans-serif !important; }
  .dxr-link { display: inline-block; color: #fff; text-decoration: none; border-bottom: 1px solid rgba(255,255,255,.3); font: 700 .88rem/1.4 Inter, system-ui, sans-serif !important; }
  .dxr-link:hover, .dxr-link:focus-visible { border-color: #fff; }
  .dxr-review { padding: .95rem 1.05rem; margin-bottom: .6rem; border-radius: 14px; background: rgba(255,255,255,.04); }
  .dxr-who { display: flex; align-items: baseline; gap: .7rem; margin-bottom: .5rem; }
  .dxr-who b { font: 700 .88rem/1.3 Inter, system-ui, sans-serif !important; }
  .dxr-stars { color: #f5c518; font: 800 .8rem/1 Inter, system-ui, sans-serif !important; }
  .dxr-who small { margin-left: auto; color: rgba(255,255,255,.45); font: 500 .72rem/1 Inter, system-ui, sans-serif !important; }
  .dxr-text p:last-child { margin-bottom: 0; }
  .dxr-review.is-long:not(.is-open) .dxr-text { max-height: 7.8rem; overflow: hidden; -webkit-mask-image: linear-gradient(#000 65%, transparent); mask-image: linear-gradient(#000 65%, transparent); }
  .dxr-more { margin-top: .4rem; padding: 0; border: 0; background: none; color: #fff; cursor: pointer; font: 700 .8rem/1.4 Inter, system-ui, sans-serif !important; }
  .dxr-note { margin: 0; color: rgba(255,255,255,.55); font: 500 .88rem/1.5 Inter, system-ui, sans-serif !important; }
  .dxr-credit { margin: 0; color: rgba(255,255,255,.35); font: 500 .72rem/1.5 Inter, system-ui, sans-serif !important; }
  .dxe-head .dxe-btn { flex: none; }
  .dxe-label { color: rgba(255,255,255,.5); font: 700 .72rem/1 Inter, system-ui, sans-serif !important; letter-spacing: .08em; text-transform: uppercase; margin-bottom: .7rem; }
  .dxe-section { min-width: 0; }
  .dxe-note { margin: .4rem 0 0; color: rgba(255,255,255,.4); font: 500 .8rem/1.45 Inter, system-ui, sans-serif !important; }
  .dx-next { display: flex; flex-direction: column; align-items: center; gap: .7rem; padding: 1.4rem 1.5rem; text-align: center; color: rgba(255,255,255,.7); font: 500 1rem/1.5 Inter, system-ui, sans-serif; }
  [class*="search-content"] > .dx-next, [class*="board-content"] > .dx-next { padding-top: 22vh; }
  .dx-next b { color: #fff; font: 700 1.2rem/1.35 Inter, system-ui, sans-serif !important; overflow-wrap: anywhere; }
  .dx-next p { margin: 0; }
  .dx-next > div, .dxe-next { display: flex; flex-wrap: wrap; justify-content: center; gap: .7rem; margin-top: .6rem; }
  .dxe-next { justify-content: flex-start; }
  [class*="message-container"]:has(+ .dx-next[data-instead]) [class*="message-label"], [class*="message-"]:not([class*="message-container"]):has(+ .dx-next[data-instead]) { display: none !important; }
  .dxe-empty { margin: 0; color: rgba(255,255,255,.45); font: 500 .88rem/1.45 Inter, system-ui, sans-serif !important; }
  .dxe-stats { flex: 1; overflow-y: auto; padding: .2rem 1.4rem 1.4rem; display: flex; flex-direction: column; gap: 1.6rem; }
  .dxe-tiles { display: grid; grid-template-columns: repeat(5, 1fr); gap: .7rem; }
  .dxe-tile { padding: .9rem 1rem; border-radius: 14px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.06); }
  .dxe-tile span { display: block; color: rgba(255,255,255,.5); font: 600 .72rem Inter, system-ui, sans-serif !important; }
  .dxe-tile b { display: block; margin-top: .35rem; font: 800 1.35rem/1.1 Inter, system-ui, sans-serif !important; letter-spacing: -.02em; }
  .dxe-tile small { display: block; margin-top: .2rem; color: rgba(255,255,255,.4); font: 500 .72rem Inter, system-ui, sans-serif !important; }
  .dxe-bars { display: flex; align-items: flex-end; gap: 3px; height: 6.5rem; padding: .5rem .6rem 0; border-radius: 14px; background: rgba(255,255,255,.03); }
  .dxe-bars i { flex: 1; border-radius: 3px 3px 0 0; background: var(--dx-accent, #e50914); opacity: .85; transition: opacity .15s; }
  .dxe-bars i:hover, .dxe-bars i:focus-visible { opacity: 1; filter: brightness(1.2); }
  .dxe-bars i.is-zero { background: rgba(255,255,255,.12); opacity: 1; }
  .dxe-cols { display: grid; grid-template-columns: 1.2fr 1fr; gap: 1.6rem; }
  .dxe-top { display: flex; flex-direction: column; gap: .5rem; }
  .dxe-top-row { display: flex; align-items: center; gap: .7rem; }
  .dxe-top-row img, .dxe-ph { width: 2.4rem; height: 3.5rem; flex: none; border-radius: 4px; object-fit: cover; background: rgba(255,255,255,.06); }
  .dxe-genres { display: flex; flex-direction: column; gap: .5rem; }
  .dxe-genre { display: grid; grid-template-columns: 7rem 1fr 2.6rem; align-items: center; gap: .7rem; font: 600 .8rem Inter, system-ui, sans-serif !important; }
  .dxe-genre span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxe-genre i { height: .45rem; border-radius: 4px; background: rgba(255,255,255,.08); overflow: hidden; }
  .dxe-genre i b { display: block; height: 100%; border-radius: 4px; background: var(--dx-accent, #e50914); }
  .dxe-genre em { font-style: normal; color: rgba(255,255,255,.55); text-align: right; }
  .dxe-facts { display: flex; flex-direction: column; gap: .5rem; }
  .dxe-facts div { display: flex; justify-content: space-between; gap: .9rem; font: 500 .88rem Inter, system-ui, sans-serif !important; }
  .dxe-facts span { color: rgba(255,255,255,.5); }
  .dxe-facts b { font: 700 .88rem Inter, system-ui, sans-serif !important; text-align: right; }
  @media (max-width: 900px) { .dxe-tiles { grid-template-columns: repeat(2, 1fr); } .dxe-cols { grid-template-columns: 1fr; } }

  .dxe-keys { flex: 1; overflow-y: auto; padding: .2rem 1.4rem 1.4rem; display: grid; grid-template-columns: 1fr 1fr; gap: 1.6rem; }
  .dxe-key { display: flex; align-items: center; justify-content: space-between; gap: .9rem; padding: .32rem 0; border-bottom: 1px solid rgba(255,255,255,.05); font: 500 .88rem Inter, system-ui, sans-serif !important; }
  .dxe-key em { margin-left: .45rem; padding: .05rem .35rem; border-radius: 4px; background: var(--dx-accent, #e50914); color: #fff; font: 800 .65rem/1.4 Inter, system-ui, sans-serif !important; font-style: normal; letter-spacing: .04em; vertical-align: .1rem; }
  .dxe-key kbd { flex: none; padding: .2rem .5rem; border-radius: 8px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.12); border-bottom-width: 2px; color: #fff; font: 700 .8rem ui-monospace, "JetBrains Mono", monospace !important; white-space: nowrap; }
  @media (max-width: 760px) { .dxe-keys { grid-template-columns: 1fr; } }

  .dxe-menu-item svg { flex: none; }

  .dxe-who { position: fixed; inset: 0; z-index: 100003; display: flex; align-items: center; justify-content: center; background: #0b0b0d; font-family: Inter, system-ui, sans-serif; opacity: 0; transition: opacity .35s ease; }
  .dxe-who.is-in { opacity: 1; }
  .dxe-who-inner { display: flex; flex-direction: column; align-items: center; gap: 2rem; padding: 2rem; max-width: 60rem; text-align: center; }
  .dxe-who h1 { margin: 0; color: #fff; font: 600 2.7rem/1.1 Inter, system-ui, sans-serif !important; letter-spacing: -.02em; }
  .dxe-who-grid { display: flex; flex-wrap: wrap; justify-content: center; gap: 2rem; }
  .dxe-who-tile { position: relative; display: flex; flex-direction: column; align-items: center; gap: .9rem; width: 9rem; padding: 0; border: 0; background: none; color: rgba(255,255,255,.6); cursor: pointer; }
  .dxe-who-avatar { position: relative; width: 9rem; height: 9rem; display: flex; align-items: center; justify-content: center; border-radius: 8px; border: 3px solid transparent; color: #fff; font: 800 2.7rem Inter, system-ui, sans-serif !important; transition: border-color .15s, transform .15s; }
  .dxe-who-avatar.is-add { background: rgba(255,255,255,.06); color: rgba(255,255,255,.55); }
  .dxe-who-avatar.is-add svg { width: 3.2rem; height: 3.2rem; }
  .dxe-who-avatar i { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; border-radius: 4px; background: rgba(0,0,0,.55); }
  .dxe-who-avatar i svg { width: 2.4rem; height: 2.4rem; }
  .dxe-who-tile:hover .dxe-who-avatar, .dxe-who-tile:focus-visible .dxe-who-avatar { border-color: #fff; transform: scale(1.03); }
  .dxe-who-tile:hover, .dxe-who-tile.is-current, .dxe-who-tile:focus-visible { color: #fff; }
  .dxe-who-name { font: 500 1rem/1.2 Inter, system-ui, sans-serif !important; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxe-who-btn { height: 2.8rem; padding: 0 1.6rem; border: 1px solid rgba(255,255,255,.4); background: transparent; color: rgba(255,255,255,.75); font: 600 1rem Inter, system-ui, sans-serif !important; letter-spacing: .08em; text-transform: uppercase; cursor: pointer; }
  .dxe-who-btn:hover, .dxe-who-btn:focus-visible { color: #fff; border-color: #fff; }
  .dxe-report { position: fixed; inset: 0; z-index: 100005; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.6); font-family: Inter, system-ui, sans-serif; }
  .dxe-report-card { width: min(36rem, 92vw); padding: 1.6rem 1.7rem; border-radius: 14px; background: #18181d; color: #fff; box-shadow: 0 24px 80px rgba(0,0,0,.6); }
  .dxe-report-card h2 { margin: 0 0 .6rem; font: 700 1.35rem Inter, system-ui, sans-serif !important; }
  .dxe-report-card p { margin: 0 0 1rem; color: rgba(255,255,255,.7); font: 400 .88rem/1.5 Inter, system-ui, sans-serif !important; }
  .dxe-report-card textarea { width: 100%; box-sizing: border-box; padding: .8rem; border: 1px solid rgba(255,255,255,.18); border-radius: 8px; background: #0e0e11; color: #fff; font: 400 1rem/1.4 Inter, system-ui, sans-serif; resize: vertical; }
  .dxe-report-card textarea:focus { outline: none; border-color: rgba(255,255,255,.5); }
  .dxe-report-btns { display: flex; align-items: center; gap: .7rem; justify-content: flex-end; margin-top: 1rem; }
  .dxe-report-status { flex: 1; color: rgba(255,255,255,.65); font-size: .88rem; }
  .dxe-report-code { font-family: ui-monospace, monospace; letter-spacing: .08em; color: #fff; }
  .dx-ends { display: inline-flex; align-items: center; height: 1.9rem; padding: 0 .7rem; border-radius: 8px; background: rgba(255,255,255,.1); color: #fff; font: 600 .88rem Inter, system-ui, sans-serif; white-space: nowrap; }
  .dx-preview-facts .dx-ends-at { color: rgba(255,255,255,.75); }
  .dx-cal-poster { height: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 4px; }
  .dx-hide-btn:not([data-dx-native]) { height: 3rem; margin-bottom: 1rem; display: inline-flex; align-items: center; gap: .5rem; padding: 0 1.25rem 0 1.05rem; border-radius: 999px; background: rgba(42,42,48,.65); border: 1.5px solid rgba(255,255,255,.28); color: #fff; cursor: pointer; user-select: none; transition: background-color .2s, border-color .2s, transform .2s cubic-bezier(.16,1,.3,1); }
  .dx-hide-btn:not([data-dx-native]):hover, .dx-hide-btn:not([data-dx-native]):focus-visible { border-color: #fff; background: rgba(255,255,255,.12); transform: translateY(-1px); outline: none; }
  .dx-hide-btn:not([data-dx-native]).is-on { background: #fff; border-color: #fff; color: #000; }
  .dx-hide-btn:not([data-dx-native]) svg { width: 1.25rem; height: 1.25rem; flex: none; }
  .dx-hide-btn:not([data-dx-native]) span { font: 700 1rem/1 Inter, system-ui, sans-serif !important; }
  .dxe-toast { position: fixed; left: 50%; bottom: 2.5rem; z-index: 100004; transform: translateX(-50%); display: flex; align-items: center; gap: 1.2rem; padding: .85rem 1rem .85rem 1.3rem; border-radius: 8px; background: rgba(24,24,28,.97); box-shadow: 0 12px 40px rgba(0,0,0,.5); color: #fff; font: 500 1rem Inter, system-ui, sans-serif; }
  .dxe-toast button { padding: .45rem .9rem; border: 0; border-radius: 8px; background: #fff; color: #000; font: 700 .88rem Inter, system-ui, sans-serif; cursor: pointer; }
  .dxe-kids-block { position: fixed; inset: 0; z-index: 100002; display: flex; align-items: center; justify-content: center; background: #0b0b0d; color: #fff; font-family: Inter, system-ui, sans-serif; text-align: center; }
  .dxe-kids-block h2 { margin: 0 0 .6rem; font: 700 2rem Inter, system-ui, sans-serif !important; }
  .dxe-kids-block p { margin: 0 0 1.8rem; color: rgba(255,255,255,.6); font-size: 1rem; }
  .dxe-kids-block div div { display: flex; gap: .9rem; justify-content: center; }
  .dxe-who-kids { position: absolute; z-index: 2; left: 50%; bottom: .5rem; transform: translateX(-50%); padding: .2rem .55rem; border-radius: 999px; background: #fff; color: #000; font: 800 .72rem Inter, system-ui, sans-serif !important; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
  .dxe-who-opts { display: flex; flex-direction: column; gap: .35rem; align-items: center; }
  .dxe-who-opt { padding: .3rem .7rem; border: 1px solid rgba(255,255,255,.25); border-radius: 999px; background: none; color: rgba(255,255,255,.75); font: 600 .8rem Inter, system-ui, sans-serif !important; cursor: pointer; }
  .dxe-who-opt:hover, .dxe-who-opt:focus-visible { border-color: #fff; color: #fff; outline: none; }
  .dxe-who-opt.dxe-who-del { color: #ff6b6b; }
  .dx-vol-tip { position: fixed; z-index: 100002; transform: translateX(-50%); padding: .2rem .5rem; border-radius: 8px; background: rgba(15,15,18,.92); color: #fff; font: 600 .8rem Inter, system-ui, sans-serif !important; pointer-events: none; opacity: 0; transition: opacity .15s; }
  .dx-vol-tip.is-on { opacity: 1; }
  .dx-sleep { position: relative; }
  .dx-sleep[data-left]::after { content: attr(data-left); position: absolute; right: -.2rem; bottom: .1rem; padding: 0 .2rem; border-radius: 4px; background: var(--dx-accent, #e50914); color: #fff; font: 800 .65rem/1.3 Inter, system-ui, sans-serif; pointer-events: none; }
  .dx-still { position: absolute; inset: 0; z-index: 100003; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .9rem; background: rgba(0,0,0,.78); color: #fff; font-family: Inter, system-ui, sans-serif; text-align: center; padding: 1rem; }
  .dx-still h2 { margin: 0; font-size: clamp(1.3rem, 3vw, 2rem); font-weight: 800; }
  .dx-still p { margin: 0; color: rgba(255,255,255,.7); }
  .dx-still-btns { display: flex; flex-wrap: wrap; gap: .7rem; justify-content: center; }
  .dx-still button { min-height: 2.6rem; padding: 0 1.2rem; border: 1px solid rgba(255,255,255,.3); border-radius: 8px; background: transparent; color: #fff; font: 700 1rem Inter, system-ui, sans-serif; cursor: pointer; }
  .dx-xray { position: absolute; inset: 0 auto 0 0; z-index: 2; width: min(40rem, 70vw); padding: 12vh 4% 8rem; display: flex; flex-direction: column; justify-content: center; gap: .7rem; background: linear-gradient(90deg, rgba(0,0,0,.85), rgba(0,0,0,.55) 65%, transparent); color: #fff; font-family: Inter, system-ui, sans-serif; pointer-events: none; opacity: 0; transition: opacity .6s ease; }
  .dx-xray.is-on { opacity: 1; }
  .dx-xray h2 { margin: 0; font-size: clamp(1.5rem, 3vw, 2.4rem); font-weight: 800; line-height: 1.15; }
  .dx-xray h3 { margin: 0; font-size: 1rem; font-weight: 700; color: rgba(255,255,255,.85); }
  .dx-xray p { margin: 0; color: rgba(255,255,255,.78); font-size: 1rem; line-height: 1.5; }
  .dx-xray .dx-xray-facts { color: rgba(255,255,255,.6); font-weight: 600; font-size: .88rem; }
  .dx-xray-cast { margin: .6rem 0 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: .9rem; }
  .dx-xray-cast li { display: flex; flex-direction: column; align-items: center; gap: .25rem; text-align: center; min-width: 0; }
  .dx-xray-cast img, .dx-xray-cast i { width: 3.6rem; height: 3.6rem; border-radius: 50%; object-fit: cover; background: rgba(255,255,255,.12); display: grid; place-items: center; font: normal 700 1rem Inter, system-ui, sans-serif; color: rgba(255,255,255,.7); }
  .dx-xray-cast b { font-size: .8rem; line-height: 1.25; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dx-xray-cast span { font-size: .72rem; color: rgba(255,255,255,.55); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxtv-sheet { width: 64rem; }
  .dxtv-body { flex: 1; overflow-y: auto; padding: 0 1.4rem 1.3rem; }
  .dxtv-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: .7rem; }
  .dxtv-ch { display: flex; flex-direction: column; align-items: flex-start; gap: .35rem; min-width: 0; padding: .7rem; border: 0; border-radius: 8px; background: rgba(255,255,255,.05); color: #fff; text-align: left; cursor: pointer; font-family: Inter, system-ui, sans-serif; }
  .dxtv-ch:hover, .dxtv-ch:focus-visible { background: rgba(255,255,255,.13); outline: 2px solid var(--dx-accent, #e50914); outline-offset: 1px; }
  .dxtv-ch img, .dxtv-ch i { width: 100%; height: 4.5rem; object-fit: contain; border-radius: 8px; background: rgba(255,255,255,.06); }
  .dxtv-ch b { max-width: 100%; font: 700 .88rem/1.3 Inter, system-ui, sans-serif !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxtv-on { max-width: 100%; color: rgba(255,255,255,.6); font: 500 .8rem/1.4 Inter, system-ui, sans-serif !important; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .dxtv-on em { font-style: normal; font-weight: 700; color: rgba(255,255,255,.85); }
  .dx-still button.is-primary { background: #fff; border-color: #fff; color: #000; }
  .dx-still button:focus-visible { outline: 3px solid var(--dx-accent, #e50914); outline-offset: 2px; }
  .dxe-hidden-list { display: flex; flex-direction: column; gap: .5rem; width: min(34rem, 90vw); max-height: 55vh; overflow: auto; }
  .dxe-hidden-row { display: flex; align-items: center; gap: .9rem; padding: .5rem; border-radius: 8px; background: rgba(255,255,255,.05); color: #fff; text-align: left; }
  .dxe-hidden-row img { width: 2.6rem; height: 3.9rem; object-fit: cover; border-radius: 4px; background: #222; }
  .dxe-hidden-row span { flex: 1; font: 600 1rem Inter, system-ui, sans-serif !important; }
  .dxe-who-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .9rem; }
  /* a kids profile is round, so it's told apart at a glance */
  .dxe-who-tile.is-kids .dxe-who-avatar, .dxe-who-tile.is-kids .dxe-who-avatar i { border-radius: 50%; }
  .dxe-modal.is-pin { z-index: 100004; background: rgba(0,0,0,.8); }
  .is-pin .dxe-sheet { width: 22rem; align-items: center; gap: .9rem; padding: 2rem; color: #fff; text-align: center; }
  .is-pin h2 { margin: 0; font: 700 1.35rem/1.2 Inter, system-ui, sans-serif !important; }
  .is-pin p { margin: 0; color: rgba(255,255,255,.7); font: 500 .88rem/1.5 Inter, system-ui, sans-serif !important; }
  .dxe-pin { display: flex; flex-wrap: wrap; justify-content: center; gap: .7rem; min-height: 2rem; align-items: center; }
  .dxe-pin i { min-width: 1rem; height: 1rem; border: 2px solid rgba(255,255,255,.45); border-radius: 50%; font: 700 1.35rem/1 Inter, system-ui, sans-serif !important; font-style: normal !important; }
  .dxe-pin i.is-on { border-color: #fff; background: #fff; }
  .dxe-pin i:not(:empty) { height: auto; border: 0; border-radius: 0; background: none; }
  .dxe-pad { display: grid; grid-template-columns: repeat(3, 4rem); gap: .7rem; }
  .dxe-pad button { height: 3.2rem; border: 1px solid rgba(255,255,255,.12); border-radius: 8px; background: rgba(255,255,255,.08); color: #fff; font: 600 1.2rem Inter, system-ui, sans-serif !important; cursor: pointer; }
  .dxe-pad button:hover, .dxe-pad button:focus-visible { border-color: #fff; background: rgba(255,255,255,.2); }
  .dx-like-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: .9rem .35rem; padding: .9rem .5rem .5rem; }
  .dx-like-grid a { display: flex; flex-direction: column; gap: .5rem; padding: .35rem; border-radius: 8px; color: rgba(255,255,255,.8); font: 600 .88rem/1.3 Inter, system-ui, sans-serif !important; text-decoration: none; }
  .dx-like-grid a:hover, .dx-like-grid a:focus-visible { color: #fff; }
  .dx-like-grid img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 8px; background: #222; transition: transform .2s ease; }
  .dx-like-grid a:hover img, .dx-like-grid a:focus-visible img { transform: scale(1.03); }
  .dx-suggest { margin-bottom: 2rem; }
  [class*="search-content"].has-suggest [class*="search-hints-wrapper"] { display: none !important; }
  /* results are already on the page: the list of suggestions would only cover them */
  body.dx-searching:not(.dx-tv) [class*="search-bar"] [class*="menu-container"] { display: none !important; }
  .dxe-who-note { margin: 0; max-width: 34rem; color: rgba(255,255,255,.62); font: 500 .8rem/1.5 Inter, system-ui, sans-serif !important; }

  /* (the same title, edges, gap and card size as Stremio's own wide rows) */
  .dxe-airing { position: relative; margin: 0 0 1.4rem; font-family: Inter, system-ui, sans-serif; }
  .dxe-airing-head { display: flex; align-items: baseline; gap: .9rem; padding: 0 var(--dx-gutter, 3.5rem); }
  .dxe-airing-head h2 { margin: 0; color: #fff; font: 700 clamp(1.05rem, 1.25vw, 1.45rem)/2.5rem Inter, system-ui, sans-serif !important; letter-spacing: -.005em; }
  .dxe-airing-head span { color: rgba(255,255,255,.6); font: 500 .88rem Inter, system-ui, sans-serif !important; }
  .dxe-airing-track { display: flex; gap: .7rem; overflow-x: auto; padding: .35rem var(--dx-gutter, 3.5rem) .75rem; scroll-padding-inline: var(--dx-gutter, 3.5rem); scrollbar-width: none; -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 calc(var(--dx-gutter, 3.5rem) - .6rem), #000 calc(100% - var(--dx-gutter, 3.5rem) + .6rem), transparent 100%); mask-image: linear-gradient(90deg, transparent 0, #000 calc(var(--dx-gutter, 3.5rem) - .6rem), #000 calc(100% - var(--dx-gutter, 3.5rem) + .6rem), transparent 100%); }
  .dxe-airing-track::-webkit-scrollbar { display: none; }
  .dxe-air { position: relative; flex: none; width: calc((100% + .7rem) / var(--dx-wide-cols, 4) - .7rem); aspect-ratio: 16 / 9; padding: 0; border: 0; border-radius: 8px; overflow: hidden; background: #1a1a1d; color: #fff; text-align: left; cursor: pointer; transition: transform .35s cubic-bezier(.16,1,.3,1); }
  .dxe-air:hover, .dxe-air:focus-visible { transform: translateY(-4px) scale(1.035); }
  .dxe-air-art { position: absolute; inset: 0; background-size: cover; background-position: center; }
  .dxe-air::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to top, rgba(0,0,0,.92) 0%, rgba(0,0,0,.45) 45%, transparent 75%); }
  .dxe-air-bell { position: absolute; z-index: 2; top: .5rem; right: .5rem; width: 1.7rem; height: 1.7rem; display: grid; place-items: center; border-radius: 50%; background: rgba(0,0,0,.6); color: #fff; }
  .dxe-air-bell svg { width: 1rem; height: 1rem; }
  .dxe-air-badge { position: absolute; z-index: 2; top: .55rem; left: .55rem; padding: .18rem .45rem; border-radius: 4px; background: var(--dx-accent, #e50914); font: 800 .65rem/1.2 Inter, system-ui, sans-serif !important; letter-spacing: .06em; }
  .dxe-air-text { position: absolute; z-index: 2; left: .8rem; right: .8rem; bottom: .7rem; display: flex; flex-direction: column; gap: .15rem; }
  .dxe-air-text b { font: 800 1rem/1.2 Inter, system-ui, sans-serif !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxe-air-text > span { color: rgba(255,255,255,.75); font: 500 .8rem/1.25 Inter, system-ui, sans-serif !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxe-air-text em { font: 600 .8rem/1.25 Inter, system-ui, sans-serif !important; font-style: normal; color: rgba(255,255,255,.6); }
  .dxe-air-text em i { font-style: normal; color: var(--dx-accent, #e50914); filter: brightness(1.25); }
  .dxe-air.is-out .dxe-air-text em i { color: #4ade80; filter: none; }

  .dxe-trailer { position: absolute; inset: 0; overflow: hidden; opacity: 0; transition: opacity .6s ease; pointer-events: none; }
  .dxe-trailer.is-playing { opacity: 1; }
  .dxe-trailer iframe { position: absolute; top: 50%; left: 50%; width: 140%; height: 140%; transform: translate(-50%, -50%); border: 0; pointer-events: none; }
  .dx-preview-media.has-trailer > img, .dx-preview-media.has-trailer > .dx-preview-name { opacity: 0; transition: opacity .6s ease; }
  .dxe-trailer-sound { position: absolute; z-index: 3; right: .6rem; bottom: .6rem; width: 2.1rem; height: 2.1rem; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 1px solid rgba(255,255,255,.5); background: rgba(0,0,0,.45); color: #fff; cursor: pointer; opacity: 0; transition: opacity .35s; }
  .dx-preview-media.has-trailer .dxe-trailer-sound { opacity: 1; }
  .dxe-trailer-sound:hover, .dxe-trailer-sound:focus-visible { background: rgba(0,0,0,.7); border-color: #fff; }
  .dxe-trailer-sound svg { width: 1.05rem; height: 1.05rem; }

  .dxe-trailer-full { position: absolute; z-index: 3; right: 3.1rem; bottom: .6rem; width: 2.1rem; height: 2.1rem; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 1px solid rgba(255,255,255,.5); background: rgba(0,0,0,.45); color: #fff; cursor: pointer; opacity: 0; transition: opacity .35s, background-color .15s, border-color .15s, transform .15s; }
  .dx-preview-media.has-trailer .dxe-trailer-full { opacity: 1; }
  .dxe-trailer-full:hover, .dxe-trailer-full:focus-visible { background: rgba(0,0,0,.7); border-color: #fff; transform: scale(1.06); }
  .dxe-trailer-full svg { width: 1rem; height: 1rem; }

  .dxe-theatre { position: fixed; inset: 0; z-index: 100005; background: #000; color: #fff; font-family: Inter, system-ui, sans-serif; opacity: 0; transition: opacity .35s ease; cursor: default; }
  .dxe-theatre.is-in { opacity: 1; }
  .dxe-theatre.is-idle { cursor: none; }
  .dxe-th-video { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .dxe-th-video iframe { width: min(100vw, 177.78vh); height: min(56.25vw, 100vh); border: 0; pointer-events: none; opacity: 0; transition: opacity .6s ease; }
  .dxe-theatre.is-playing .dxe-th-video iframe { opacity: 1; }
  .dxe-th-shade { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0,0,0,.7) 0%, transparent 22%, transparent 55%, rgba(0,0,0,.85) 100%); transition: opacity .6s ease; }
  .dxe-th-top, .dxe-th-bottom { position: absolute; left: 0; right: 0; padding: 0 3.5rem; transition: opacity .6s ease, transform .6s ease; }
  .dxe-th-top { top: 0; height: 5.5rem; display: flex; align-items: center; justify-content: space-between; }
  .dxe-th-bottom { bottom: 2.4rem; display: flex; flex-direction: column; gap: 1.2rem; }
  .dxe-theatre.is-idle .dxe-th-top { opacity: 0; transform: translateY(-8px); pointer-events: none; }
  .dxe-theatre.is-idle .dxe-th-bottom { opacity: 0; transform: translateY(8px); pointer-events: none; }
  .dxe-theatre.is-idle .dxe-th-shade { opacity: .25; }
  .dxe-th-kicker { display: flex; align-items: center; gap: .5rem; color: rgba(255,255,255,.75); font: 700 .8rem Inter, system-ui, sans-serif !important; letter-spacing: .22em; text-transform: uppercase; }
  .dxe-th-kicker b { color: var(--dx-accent, #e50914); font: 800 1rem Inter, system-ui, sans-serif !important; letter-spacing: .08em; }
  .dxe-th-title img { display: block; max-width: min(34rem, 42vw); max-height: 8rem; object-fit: contain; object-position: left bottom; filter: drop-shadow(0 4px 18px rgba(0,0,0,.6)); }
  .dxe-th-title span { font: 800 2.7rem/1.1 Inter, system-ui, sans-serif !important; letter-spacing: -.02em; text-shadow: 0 4px 18px rgba(0,0,0,.6); }
  .dxe-th-row { display: flex; align-items: center; gap: .7rem; }
  .dxe-th-spacer { flex: 1; }
  .dxe-th-btn { height: 2.9rem; padding: 0 1.4rem 0 1.15rem; display: inline-flex; align-items: center; gap: .5rem; border: 0; border-radius: 8px; background: rgba(109,109,110,.7); color: #fff; font: 700 1rem Inter, system-ui, sans-serif !important; cursor: pointer; transition: background-color .15s, transform .15s; }
  .dxe-th-btn:hover, .dxe-th-btn:focus-visible { background: rgba(109,109,110,.45); }
  .dxe-th-btn:active { transform: scale(.97); }
  .dxe-th-btn.is-primary { background: #fff; color: #000; }
  .dxe-th-btn.is-primary:hover, .dxe-th-btn.is-primary:focus-visible { background: rgba(255,255,255,.82); }
  .dxe-th-btn svg { width: 1.35rem; height: 1.35rem; fill: currentColor; }
  .dxe-th-btn span { font: inherit !important; }
  .dxe-th-btn:not(.is-primary) svg { fill: none; stroke: currentColor; stroke-width: 2; }
  .dxe-th-icon { position: relative; width: 2.9rem; height: 2.9rem; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 50%; background: transparent; color: rgba(255,255,255,.88); cursor: pointer; transition: color .15s, background-color .15s, transform .15s; }
  .dxe-th-icon:hover, .dxe-th-icon:focus-visible { color: #fff; background: rgba(255,255,255,.1); transform: scale(1.08); }
  .dxe-th-icon svg { width: 1.45rem; height: 1.45rem; }
  .dxe-th-icon[data-tip]::after { content: attr(data-tip); position: absolute; bottom: calc(100% + .45rem); right: 0; padding: .3rem .55rem; border-radius: 4px; background: #e6e6e6; color: #111; font: 700 .72rem Inter, system-ui, sans-serif !important; white-space: nowrap; opacity: 0; transform: translateY(4px); pointer-events: none; transition: opacity .15s, transform .15s; }
  .dxe-th-top .dxe-th-icon[data-tip]::after { bottom: auto; top: calc(100% + .45rem); transform: translateY(-4px); }
  .dxe-th-icon[data-tip]:hover::after, .dxe-th-icon[data-tip]:focus-visible::after { opacity: 1; transform: none; }
  .dxe-th-seek { display: flex; align-items: center; gap: 1.2rem; padding: .5rem 0; cursor: pointer; }
  .dxe-th-track { position: relative; flex: 1; height: 3px; border-radius: 3px; background: rgba(255,255,255,.22); transition: height .15s ease; }
  .dxe-th-seek:hover .dxe-th-track, .dxe-th-seek:focus-visible .dxe-th-track { height: 6px; }
  .dxe-th-fill { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--dxe-th-progress, 0) * 100%); border-radius: inherit; background: var(--dx-accent, #e50914); }
  .dxe-th-knob { position: absolute; top: 50%; left: calc(var(--dxe-th-progress, 0) * 100%); width: 13px; height: 13px; border-radius: 50%; background: var(--dx-accent, #e50914); transform: translate(-50%, -50%) scale(0); transition: transform .15s ease; }
  .dxe-th-seek:hover .dxe-th-knob, .dxe-th-seek:focus-visible .dxe-th-knob { transform: translate(-50%, -50%) scale(1); }
  .dxe-th-time { min-width: 6.5rem; text-align: right; color: rgba(255,255,255,.8); font: 600 .88rem Inter, system-ui, sans-serif !important; font-variant-numeric: tabular-nums; }

  .dxe-filler { display: inline-block; margin-left: .5rem; padding: .08rem .4rem; border-radius: 4px; background: rgba(245,165,36,.18); color: #f5a524; font: 800 .65rem/1.4 Inter, system-ui, sans-serif !important; font-style: normal; letter-spacing: .05em; text-transform: uppercase; vertical-align: .1rem; }
  .dxe-filler.is-mixed { background: rgba(139,92,246,.2); color: #b39bff; }
  .dxe-is-filler { opacity: .62; }
  .dxe-is-filler:hover, .dxe-is-filler:focus-visible { opacity: 1; }

  .dxe-upnext { position: absolute; z-index: 8; right: 3.2rem; bottom: 9.5rem; display: flex; gap: .9rem; width: 31rem; max-width: calc(100% - 4rem); padding: .8rem; border-radius: 14px; background: rgba(18,18,20,.88); backdrop-filter: blur(14px); border: 1px solid rgba(255,255,255,.1); box-shadow: 0 18px 50px rgba(0,0,0,.55); color: #fff; font-family: Inter, system-ui, sans-serif; animation: dxe-up .35s cubic-bezier(.2,.8,.3,1); }
  @keyframes dxe-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
  .dxe-upnext-art { position: relative; flex: none; width: 10.5rem; aspect-ratio: 16 / 9; border-radius: 8px; background: #222 center / cover; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .dxe-upnext-art::before { content: ""; position: absolute; inset: 0; background: rgba(0,0,0,.35); }
  .dxe-ring { position: absolute; width: 3.3rem; height: 3.3rem; transform: rotate(-90deg); }
  .dxe-ring circle { fill: none; stroke: rgba(255,255,255,.25); stroke-width: 3; }
  .dxe-ring circle.is-fill { stroke: #fff; stroke-dasharray: 106.8; stroke-dashoffset: 0; animation: dxe-ring linear forwards; }
  .dxe-upnext.is-paused .dxe-ring circle.is-fill { animation-play-state: paused; }
  @keyframes dxe-ring { to { stroke-dashoffset: 106.8; } }
  .dxe-upnext-count { position: relative; font: 800 1.2rem Inter, system-ui, sans-serif !important; }
  .dxe-upnext-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: .35rem; }
  .dxe-upnext-text > span { color: rgba(255,255,255,.55); font: 600 .8rem Inter, system-ui, sans-serif !important; }
  .dxe-upnext-text > b { font: 700 1rem/1.3 Inter, system-ui, sans-serif !important; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .dxe-upnext-btns { display: flex; gap: .5rem; margin-top: auto; }
  .dxe-upnext-btns button { height: 2.3rem; padding: 0 .95rem; display: inline-flex; align-items: center; gap: .35rem; border: 0; border-radius: 8px; font: 700 .88rem Inter, system-ui, sans-serif !important; cursor: pointer; }
  .dxe-upnext-play { background: #fff; color: #000; }
  .dxe-upnext-play:hover, .dxe-upnext-play:focus-visible { background: rgba(255,255,255,.85); }
  .dxe-upnext-play svg { width: 1rem; height: 1rem; fill: currentColor; }
  .dxe-upnext-cancel { background: rgba(255,255,255,.12); color: #fff; }
  .dxe-upnext-cancel:hover, .dxe-upnext-cancel:focus-visible { background: rgba(255,255,255,.2); }
  /* Stremio's own next-episode popup would show alongside ours */
  body.dx-upnext [class*="next-video-popup-container"] { display: none !important; }

  .dxe-new-ep { position: absolute; z-index: 4; left: 50%; bottom: 0; transform: translateX(-50%); padding: .2rem .55rem; border-radius: 4px 4px 0 0; background: var(--dx-accent, #e50914); color: #fff; font: 800 .65rem/1.3 Inter, system-ui, sans-serif !important; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; pointer-events: none; box-shadow: 0 -2px 10px rgba(0,0,0,.35); }

  .dxt-panel { position: absolute; z-index: 9; right: 2.2rem; bottom: 7.6rem; width: 25rem; max-width: calc(100% - 2rem); max-height: calc(100% - 10rem); overflow-y: auto; display: flex; flex-direction: column; gap: 1.2rem; padding: 1.15rem 1.2rem 1.25rem; border-radius: 14px; background: rgba(20,20,22,.95); border: 1px solid rgba(255,255,255,.09); box-shadow: 0 24px 60px rgba(0,0,0,.55); color: #fff; font-family: Inter, system-ui, sans-serif; opacity: 0; transform: translateY(8px); transition: opacity .2s ease, transform .2s ease; scrollbar-width: thin; }
  .dxt-panel.is-open { opacity: 1; transform: none; }
  .dxt-panel * { box-sizing: border-box; }
  .dxt-label { display: flex; align-items: baseline; justify-content: space-between; gap: .5rem; margin-bottom: .55rem; color: rgba(255,255,255,.5); font: 700 .65rem/1 Inter, system-ui, sans-serif !important; letter-spacing: .08em; text-transform: uppercase; }
  .dxt-delay { color: var(--dx-accent, #e50914); filter: brightness(1.25); font: 700 .8rem/1 Inter, system-ui, sans-serif !important; letter-spacing: 0; text-transform: none; }
  .dxt-opts, .dxt-steps { display: flex; flex-wrap: wrap; gap: .35rem; }
  .dxt-steps { margin-top: .6rem; }
  .dxt-opt, .dxl-opt { height: 2.1rem; padding: 0 .85rem; border: 1px solid rgba(255,255,255,.14); border-radius: 14px; background: transparent; color: rgba(255,255,255,.78); font: 600 .8rem Inter, system-ui, sans-serif !important; white-space: nowrap; cursor: pointer; transition: background-color .15s, border-color .15s, color .15s; }
  .dxt-opt:hover, .dxl-opt:hover, .dxt-opt:focus-visible, .dxl-opt:focus-visible { background: rgba(255,255,255,.08); color: #fff; }
  .dxt-opt.is-on, .dxl-opt.is-on { background: #fff; border-color: #fff; color: #000; }
  .dxt-note { margin: .5rem 0 0; color: rgba(255,255,255,.45); font: 500 .72rem/1.45 Inter, system-ui, sans-serif !important; }
  .dxt-panel.is-stats { width: 23rem; gap: .9rem; }
  .dxs-head { display: flex; align-items: center; justify-content: space-between; margin: -.2rem -.35rem -.3rem 0; }
  .dxs-head b { font: 700 1rem/1.2 Inter, system-ui, sans-serif !important; }
  .dxs-close { display: grid; place-items: center; width: 2rem; height: 2rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: rgba(255,255,255,.6); cursor: pointer; transition: background-color .15s, color .15s; }
  .dxs-close:hover, .dxs-close:focus-visible { background: rgba(255,255,255,.08); color: #fff; }
  .dxs-close svg { width: 1.05rem; height: 1.05rem; }
  .dxs-row { display: flex; align-items: baseline; justify-content: space-between; gap: .9rem; padding: .36rem 0; }
  .dxs-row + .dxs-row { border-top: 1px solid rgba(255,255,255,.06); }
  .dxs-row span { flex: none; color: rgba(255,255,255,.55); font: 500 .8rem/1.35 Inter, system-ui, sans-serif !important; }
  .dxs-row b { min-width: 0; text-align: right; color: #fff; font: 600 .8rem/1.35 Inter, system-ui, sans-serif !important; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .dxs-row small { display: block; margin-top: .1rem; color: rgba(255,255,255,.42); font: 500 .72rem/1.35 Inter, system-ui, sans-serif !important; }
  .dxt-panel.is-stats .dxt-label span { color: #fff; letter-spacing: 0; text-transform: none; font: 600 .8rem/1 Inter, system-ui, sans-serif !important; font-variant-numeric: tabular-nums; }
  .dxs-graph { display: block; width: 100%; height: 2.75rem; margin-bottom: .35rem; }
  .dxs-graph polygon { fill: var(--dx-accent, #e50914); opacity: .16; }
  .dxs-graph polyline { fill: none; stroke: var(--dx-accent, #e50914); stroke-width: 1.6; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .dxs-graph.is-empty { border-bottom: 1px dashed rgba(255,255,255,.12); }
  .dx-stats-btn.is-on svg { filter: drop-shadow(0 0 6px rgba(255,255,255,.5)); }
  [data-dx-replaced] { display: none !important; }
  .dxt-lines { display: flex; flex-direction: column; gap: .15rem; }
  .dxt-line { display: block; width: 100%; padding: .45rem .65rem; border: 0; border-radius: 8px; background: transparent; color: rgba(255,255,255,.55); text-align: left; font: 500 .8rem/1.35 Inter, system-ui, sans-serif !important; cursor: pointer; transition: background-color .15s, color .15s; }
  .dxt-line span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: inherit !important; }
  .dxt-line:hover, .dxt-line:focus-visible { background: rgba(255,255,255,.09); color: #fff; }
  .dxt-line.is-now { background: rgba(255,255,255,.06); color: #fff; box-shadow: inset 2px 0 0 var(--dx-accent, #e50914); }
  .dxt-line.is-next { color: rgba(255,255,255,.32); }
  .dxt-select, .dxl-select { appearance: none; height: 2.3rem; padding: 0 2.2rem 0 .85rem; border: 1px solid rgba(255,255,255,.14); border-radius: 8px; background: rgba(255,255,255,.06) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") no-repeat right .75rem center / .85rem; color: #fff; font: 600 .8rem Inter, system-ui, sans-serif !important; cursor: pointer; outline: none; }
  .dxt-select:focus, .dxl-select:focus { border-color: rgba(255,255,255,.4); }
  .dxt-select { width: 100%; }
  .dxt-select option, .dxl-select option { background: #1a1a1d; color: #fff; }
  .dx-sub2 { position: absolute; z-index: 2; pointer-events: none; text-align: center; }
  .dx-sub2 span { display: inline-block; max-width: 90%; padding: .1em .3em; white-space: pre-wrap; color: #ffe39a; font: 600 3.4vmin/1.3 Inter, system-ui, sans-serif !important; text-shadow: 0 0 3px #000, 0 0 3px #000, 0 2px 6px rgba(0,0,0,.85); }
  html.dx-hdr-subs #app [class*="player-container"] video::cue,
  html.dx-hdr-subs #app [class*="player-container"] video ~ div:not([class]) > div,
  html.dx-hdr-subs #app [class*="player-container"] [class*="video-container"] > [class] > div:not([class]) > div,
  html.dx-hdr-subs .dx-enhance-cue { color: #bdbdbd !important; }
  html.dx-hdr-subs .dx-sub2 span { color: #c4b27a !important; }

  .dxl-tools { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; padding: 0 1.5rem .9rem; }
  .dxl-tools > * { flex: none; }
  .dxd-surprise { flex: none; }
  .dxl-tools::before { content: ${cssLabel("Sort by")}; margin-right: .35rem; color: rgba(255,255,255,.45); font: 600 .8rem Inter, system-ui, sans-serif; }
  #app .dxl-sorted [class*="selectable-inputs-container"] [class*="chip"][class*="active"] { background: transparent !important; border-color: rgba(255,255,255,.14) !important; color: rgba(255,255,255,.6) !important; }
  .dxl-opt { height: 2.3rem; padding: 0 1rem; border-radius: 14px; font-size: .88rem !important; }
  .dxl-select { height: 2.3rem; border-radius: 14px; }
  .dxl-off, .dxl-watch-off, .dxl-folder-off { display: none !important; }
  .dxl-folders { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; padding: 0 1.5rem .9rem; }
  .dxl-folders > * { flex: none; }
  .dxl-folders::before { content: ${cssLabel("Folders")}; margin-right: .35rem; color: rgba(255,255,255,.45); font: 600 .8rem Inter, system-ui, sans-serif; }
  .dxl-sep { width: 1px; height: 1.4rem; margin: 0 .3rem; background: rgba(255,255,255,.16); }
  .dxl-note { color: rgba(255,255,255,.6); font: 500 .8rem Inter, system-ui, sans-serif; }
  .dxl-picking [class*="meta-item-container"] { cursor: copy; }
  .dxl-picking [class*="meta-item-container"]:not(.dxl-in-folder) { opacity: .5; }
  .dxl-in-folder { position: relative; }
  .dxl-in-folder::after { content: "✓"; position: absolute; top: .5rem; right: .5rem; width: 1.8rem; height: 1.8rem; display: grid; place-items: center; border-radius: 50%; background: var(--dx-accent, #e50914); color: #fff; font: 700 1rem Inter, system-ui, sans-serif; pointer-events: none; }
  .dxl-empty { padding: 3rem var(--dx-gutter, 4%); color: var(--dx-text-2, #a3a3ab); font-size: 1rem; }

  body.dx-watched-dim:is([data-dx-route="discover"], [data-dx-route="search"], [data-dx-route="board"]) #app [data-dx-watched] { opacity: .38; transition: opacity .2s ease; }
  body.dx-watched-dim:is([data-dx-route="discover"], [data-dx-route="search"], [data-dx-route="board"]) #app [data-dx-watched]:hover, body.dx-watched-dim:is([data-dx-route="discover"], [data-dx-route="search"], [data-dx-route="board"]) #app [data-dx-watched]:focus-visible { opacity: 1; }
  body.dx-watched-hide:is([data-dx-route="discover"], [data-dx-route="search"], [data-dx-route="board"]) #app#app [data-dx-watched] { display: none !important; }
  `;

  function ensureExtrasStyle() {
    if (document.getElementById("dx-extras-style")) return;
    const style = document.createElement("style");
    style.id = "dx-extras-style";
    sharpen.fill(style, EXTRAS_CSS);
    document.head.append(style);
  }

  function isSeriesRoute() {
    return decodeURIComponent((location.hash || "").split("/")[5] || "") === "series";
  }

  // Whether Stremio knows an episode after this one (its player state's nextVideo). Unknown until
  // the player state loads; null on a season/series finale, where Stremio's "play next" does nothing.
  const nextEpisode = {
    key: null,
    video: undefined, // undefined: not known yet, null: none, else Stremio's nextVideo

    has() {
      this.ensure();
      return !!this.video;
    },

    ensure() {
      if (currentRoute() !== "player" || !isSeriesRoute()) {
        this.key = null;
        this.video = undefined;
        return;
      }
      if (this.key !== location.hash) this.load(location.hash);
    },

    async load(hash) {
      this.key = hash;
      this.video = undefined;
      const { getState } = core();
      for (let i = 0; i < 20 && getState; i++) {
        let s = null;
        try { s = await getState("player"); } catch (_) { /* not ready */ }
        if (this.key !== hash) return;
        const sel = s && s.selected;
        if (sel && sel.streamRequest && sel.metaRequest && s.metaItem && s.metaItem.type === "Ready") {
          this.video = s.nextVideo || null;
          player.ensure();
          return;
        }
        await new Promise((r) => setTimeout(r, 500));
      }
    },
  };

  function pressNextEpisode() {
    // Stremio's own "play next" shortcut
    const opts = { key: "N", code: "KeyN", shiftKey: true, bubbles: true };
    document.dispatchEvent(new KeyboardEvent("keydown", opts));
    document.dispatchEvent(new KeyboardEvent("keyup", opts));
  }

  // ---- Subtitle styles. Embedded tracks are the video's own cues (::cue, which the upscaler's
  // subtitle layer copies); addon subtitles are lines Stremio draws in an unclassed <div> next to
  // the video with inline styles, so they need !important too. Their size stays Stremio's.
  // With mpv (the dx.bi app on Windows) there's no <video> beside that <div>: mpv draws the file's
  // own subtitles, Stremio still draws addon and dropped ones in the page, so they're found by
  // where they sit in Stremio's video layer instead.
  const SUB_PRESETS = {
    netflix: "color: #fff; background: transparent; font-weight: 600; text-shadow: 0 0 3px #000, 0 0 3px #000, 0 2px 6px rgba(0,0,0,.85);",
    outline: "color: #fff; background: transparent; font-weight: 700; text-shadow: -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 0 6px #000;",
    boxed: "color: #fff; background: rgba(0,0,0,.78); font-weight: 500; text-shadow: none;",
    yellow: "color: #ffd84d; background: transparent; font-weight: 700; text-shadow: -1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000;",
    soft: "color: rgba(255,255,255,.92); background: transparent; font-weight: 400; text-shadow: 0 1px 3px rgba(0,0,0,.9);",
  };
  const SUB_FONTS = {
    inter: { family: "Inter", css: "Inter, system-ui, sans-serif" },
    arial: { family: "Arial", css: "Arial, Helvetica, sans-serif" },
    tahoma: { family: "Tahoma", css: "Tahoma, sans-serif" },
    verdana: { family: "Verdana", css: "Verdana, Geneva, sans-serif" },
    georgia: { family: "Georgia", css: "Georgia, 'Times New Roman', serif" },
    mono: { family: "monospace", css: "'JetBrains Mono', ui-monospace, monospace" },
  };

  const SUB_HTML_CUES = [
    '#app [class*="player-container"] video ~ div:not([class]) > div',
    '#app [class*="player-container"] [class*="video-container"] > [class] > div:not([class]) > div',
  ].join(", ");

  // mpv equivalents of the browser presets. Use its native outline, shadow and box rendering;
  // size, position, font selection and the original-ASS preference remain under their own controls.
  const SUB_MPV_PRESETS = {
    netflix: { "sub-color": "#FFFFFFFF", "sub-border-size": 0, "sub-shadow-offset": 2, "sub-blur": 0, "sub-bold": true },
    outline: { "sub-color": "#FFFFFFFF", "sub-border-size": 2, "sub-shadow-offset": 0, "sub-blur": 0, "sub-bold": true },
    boxed: { "sub-color": "#FFFFFFFF", "sub-border-style": "background-box", "sub-back-color": "#C7000000", "sub-border-size": 0, "sub-shadow-offset": 3, "sub-blur": 0, "sub-bold": false },
    yellow: { "sub-color": "#FFFFD84D", "sub-border-size": 1.5, "sub-shadow-offset": 0, "sub-blur": 0, "sub-bold": true },
    soft: { "sub-color": "#EBFFFFFF", "sub-border-size": 0, "sub-shadow-offset": 1, "sub-blur": 0, "sub-bold": false },
  };

  function applyNativeSubtitleStyle(style) {
    const preset = Object.hasOwn(SUB_MPV_PRESETS, style) ? SUB_MPV_PRESETS[style] : null;
    window.__dxbiMpv?.subtitleStyle?.(preset ? {
      "sub-border-style": "outline-and-shadow", "sub-border-color": "#FF000000", "sub-back-color": "#E6000000", ...preset,
    } : {});
  }

  function selectedSubtitleFont() {
    if (settings.subtitleFont === "custom") {
      const family = String(settings.subtitleCustomFont || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 128);
      // Quote a single family, rather than treating custom text as a CSS declaration or font list.
      if (family) return { family, css: `${JSON.stringify(family)}, sans-serif` };
    }
    return Object.hasOwn(SUB_FONTS, settings.subtitleFont) ? SUB_FONTS[settings.subtitleFont] : { family: "sans-serif", css: "" };
  }

  function applySubtitleStyle() {
    const font = selectedSubtitleFont();
    // mpv draws subtitles outside the page, so CSS alone cannot change their font.
    // This option persists across streams; changing it also updates a video already playing.
    window.__dxbiMpv?.set("sub-font", font.family);
    applyNativeSubtitleStyle(settings.subtitleStyle);
    let el = document.getElementById("dx-sub-style");
    const decl = (Object.hasOwn(SUB_PRESETS, settings.subtitleStyle) ? SUB_PRESETS[settings.subtitleStyle] : "").replace(/;/g, " !important;")
      + (font.css ? ` font-family: ${font.css} !important;` : "");
    if (!decl) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement("style");
      el.id = "dx-sub-style";
      document.head.append(el);
    }
    el.textContent = `#app [class*="player-container"] video::cue { ${decl} }\n` +
      `${SUB_HTML_CUES} { ${decl} }` +
      (font.css ? `\n.dx-sub2 span { font-family: ${font.css} !important; }` : "");
  }
  // Stremio turns subtitles on whenever its "Subtitles language" is set (English by default), and
  // Stremio Enhanced's embedded-subtitle loader falls back to English even when it isn't. "Off"
  // clears that language (remembering it, so switching back restores it) and undoes the loader's
  // automatic pick. Choosing subtitles from the menu still works as normal.
  const subtitlesStart = {
    // changed: the viewer has just switched this option. A language that turns up after dx.bi cleared
    // it, or one that isn't Stremio's English default, was picked by a person (on any of their devices,
    // the account carries it): keep it and leave this option alone from then on.
    async apply(changed = false) {
      await store.ready;
      const { getState, dispatch } = core();
      if (!getState || !dispatch) return;
      const ctx = await getState("ctx").catch(() => null);
      const current = ctx && ctx.profile && ctx.profile.settings;
      if (!current) return;
      if (settings.subtitlesStart === "off" && current.subtitlesLanguage) {
        if (!changed && (store.get("subtitlesLanguageBefore", null) || current.subtitlesLanguage !== "eng")) {
          settings.subtitlesStart = "stremio";
          persistSettings();
          if (API) API.saveSetting("subtitlesStart", "stremio").catch(() => {});
          return;
        }
        store.set("subtitlesLanguageBefore", current.subtitlesLanguage);
        dispatch({ action: "Ctx", args: { action: "UpdateSettings", args: { ...current, subtitlesLanguage: null } } });
      } else if (changed && settings.subtitlesStart !== "off" && !current.subtitlesLanguage) {
        const before = store.get("subtitlesLanguageBefore", null);
        if (before) dispatch({ action: "Ctx", args: { action: "UpdateSettings", args: { ...current, subtitlesLanguage: before } } });
      }
    },

    // Enhanced adds embedded tracks as <track> elements and switches one on ~250 ms later
    watch(video) {
      if (this.observer) this.observer.disconnect();
      this.observer = null;
      if (!video) return;
      this.observer = new MutationObserver((records) => {
        if (settings.subtitlesStart !== "off") return;
        if (!records.some((r) => [...r.addedNodes].some((n) => n.nodeName === "TRACK"))) return;
        const off = () => { for (const t of video.textTracks) if (t.mode === "showing") t.mode = "disabled"; };
        setTimeout(off, 450);
        setTimeout(off, 1000);
      });
      this.observer.observe(video, { childList: true });
    },
  };


  // ---- Skip intro / recap / credits

  const SKIP_LABEL = { intro: "Skip Intro", recap: "Skip Recap", preview: "Skip Preview", credits: "Skip Credits" };
  const SKIPPED_LABEL = { intro: "Skipped the intro", recap: "Skipped the recap", preview: "Skipped the preview", credits: "Skipped the credits" };

  // Help text with a little markup: the words go through t() and esc(), then only Hank's own marks
  // ({name} in the text, filled with HTML) are put back in
  const withMarks = (text, marks = {}) => esc(t(text)).replace(/\{(\w+)\}/g, (m, k) => (k in marks ? marks[k] : m));
  const helpHtml = (title, text, marks) => `<b>${esc(t(title))}</b> ${withMarks(text, marks)}`;

  // When a stream won't play, say why in plain words and offer a way out. Most "Video is not
  // supported" errors come from Stremio's streaming server not running (it converts torrents and
  // MKV/HEVC files the built-in player can't open), which Stremio itself never mentions.
  function streamingServerUrl() {
    try {
      const url = JSON.parse(localStorage.getItem("profile") || "{}").settings?.streamingServerUrl;
      if (url) return url.replace(/\/+$/, "");
    } catch (_) { /* ignore */ }
    return "http://127.0.0.1:11470";
  }

  // Stremio asks Chromium once whether it plays HEVC, testing only the basic 8-bit profile. When the
  // answer is yes, the streaming server passes HEVC through untouched, and 10-bit / Dolby Vision
  // releases then fail on PCs that can't decode them ("Video is not supported", common on Windows 10).
  // Stremio's player has a built-in fallback, ?forceTranscoding, which makes the server convert to
  // H.264; Stremio only uses it for Chromecast. dx.bi uses it for those releases, and retries with it
  // whenever a video fails.
  const HEVC_HINT = /\b(?:x\.?265|h\.?265|hevc|10[ -]?bit|dovi|dv|dolby[ .-]?vision|hdr(?:10\+?)?)\b/i;
  // Dolby Vision releases can fail where plain HEVC plays, so their failures say nothing about HEVC
  const DV_HINT = /\b(?:dv|dovi|dolby[ .-]?vision)\b/i;
  // Set once a converted HEVC release played after the original failed. Before 2.19.3 any failed
  // HEVC-looking release (Dolby Vision, unusual audio) set "dxbi.hevcFailed", which then converted
  // every later HEVC release for good, even on Macs that play them: that one is dropped.
  const HEVC_FAILED_KEY = "dxbi.hevcFailed2";
  const IS_MAC_OS = /Macintosh|Mac OS X/.test(navigator.userAgent) && !/iPhone|iPad/.test(navigator.userAgent);
  // A player that isn't the browser's: the dx.bi app's mpv, or a Stremio shell's own (stremio-linux-shell,
  // stremio-shell-ng, Enhanced's mpv preview: Stremio plays through services.shell then). They decode
  // HEVC themselves, so converting only made those slower to start and softer (a Linux user's report)
  const nativePlayer = () => !!(window.__dxbiNativePlayer || (window.services && window.services.shell && window.services.shell.active));
  const convert = {
    hevc: null, // can this PC decode 10-bit HEVC?
    hevcBrowser: null, // what Chromium says, before what Hank learnt from failures
    retried: new Set(),
    guessed: new Map(), // player route → release text, for routes converted up front because it looked like 10-bit HEVC
    unconverted: new Set(), // player routes the viewer chose to play without converting
    checkedFor: null,

    async canDecodeHevc() {
      if (this.hevc !== null) return this.hevc;
      let ok = false;
      try {
        const type = 'video/mp4; codecs="hvc1.2.4.L153.B0"'; // Main 10, 1080p
        if (window.MediaSource && MediaSource.isTypeSupported(type) && navigator.mediaCapabilities) {
          const info = await navigator.mediaCapabilities.decodingInfo({ type: "media-source", video: { contentType: type, width: 1920, height: 1080, bitrate: 8e6, framerate: 24 } });
          ok = !!(info && info.supported);
        }
      } catch (_) { ok = false; }
      this.hevcBrowser = ok;
      try {
        localStorage.removeItem("dxbi.hevcFailed");
        // A Mac decodes HEVC and HDR in hardware whenever Chromium says it can: one release that
        // failed there (a broken file, a dropped connection) must not send every later HDR film
        // through the converter, which makes an SDR copy with washed-out colours. That release is
        // still retried converted on its own (retry).
        if (ok && IS_MAC_OS) localStorage.removeItem(HEVC_FAILED_KEY);
        else if (localStorage.getItem(HEVC_FAILED_KEY)) ok = false;
      } catch (_) { /* ignore */ }
      return (this.hevc = ok);
    },

    active() {
      return /[?&]forceTranscoding/.test(location.hash);
    },

    // Reopen the same player route with conversion on (replacing the entry, so Back still goes to the streams)
    reopen() {
      if (this.active()) return;
      const hash = location.hash.slice(1);
      history.replaceState(history.state, "", "#" + hash + (hash.includes("?") ? "&" : "?") + "forceTranscoding=1");
      dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    },

    async streamText() {
      const st = await core().getState?.("player").catch(() => null);
      const stream = st && st.selected && st.selected.stream;
      if (!stream) return "";
      return [stream.name, stream.title, stream.description, stream.behaviorHints && stream.behaviorHints.filename].filter(Boolean).join(" ");
    },

    // On opening a stream: convert up front when it's a format this PC can't decode
    async ensure() {
      if (currentRoute() !== "player") {
        // Each visit to the player starts fresh (people often reopen the same release to retry)
        this.checkedFor = null;
        this.retried.clear();
        this.guessed.clear();
        this.unconverted.clear();
        return;
      }
      // The dx.bi app's mpv player plays these formats itself: converting would only make them worse
      if (settings.convertVideo === "off" || this.active() || nativePlayer()) return;
      const key = location.hash;
      if (this.checkedFor === key || this.unconverted.has(key)) return;
      this.checkedFor = key;
      if (settings.convertVideo === "always") return this.reopen();
      const text = await this.streamText();
      if (!text) {
        this.checkedFor = null; // player state not ready yet: look again on the next pass
        return;
      }
      if (!HEVC_HINT.test(text) || (await this.canDecodeHevc())) return;
      if (location.hash === key) {
        log("converting", text.slice(0, 80), "(this PC can't decode 10-bit HEVC)");
        this.guessed.set(key, text);
        this.reopen();
      }
    },

    // A stream failed: try once more with conversion
    async retry() {
      if (settings.convertVideo === "off" || this.active() || nativePlayer()) return false;
      const key = location.hash;
      if (this.retried.has(key)) return false;
      this.retried.add(key);
      const text = await this.streamText();
      if (location.hash !== key) return false;
      this.hevcPending = HEVC_HINT.test(text) && !DV_HINT.test(text);
      this.reopen();
      return true;
    },

    // The player route as it was before dx.bi added conversion
    originalHash() {
      return location.hash.replace(/([?&])forceTranscoding=1(&|$)/, (m, before, after) => (after ? before : ""));
    },

    // Converted up front by a guess, and the converted copy failed: was the original ever tried?
    wasGuess() {
      return this.active() && this.guessed.has(this.originalHash());
    },

    // Play the release as it is (replacing the entry, like reopen). If an HEVC release then plays,
    // this PC decodes HEVC after all, and later ones aren't converted.
    playOriginal() {
      const key = this.originalHash();
      this.unconverted.add(key);
      this.retried.add(key); // fails again → explain instead of converting again
      // Stremio has already cleared the failed stream from its player state: use what was guessed from
      this.originalPending = HEVC_HINT.test(this.guessed.get(key) || "");
      history.replaceState(history.state, "", key);
      dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    },

    // Remember that HEVC fails here only once the converted copy actually plays. A broken release
    // fails converted too, and must not make every later HEVC release convert (slow on weak CPUs).
    confirmHevc() {
      if (!this.hevcPending && !this.originalPending) return;
      if (currentRoute() !== "player") {
        this.hevcPending = this.originalPending = false;
        return;
      }
      if (this.hevcPending && !this.active()) this.hevcPending = false;
      if (this.originalPending && this.active()) this.originalPending = false;
      const v = document.querySelector('[class*="player-container"] video');
      if (!v || v.currentTime < 3) {
        // A playing video changes nothing on the page that would bring this round again
        clearTimeout(this.confirmTimer);
        this.confirmTimer = setTimeout(() => this.confirmHevc(), 1000);
        return;
      }
      try {
        if (this.hevcPending && !(IS_MAC_OS && this.hevcBrowser)) localStorage.setItem(HEVC_FAILED_KEY, "1");
        if (this.originalPending) localStorage.removeItem(HEVC_FAILED_KEY);
      } catch (_) { /* ignore */ }
      if (this.hevcPending && !(IS_MAC_OS && this.hevcBrowser)) this.hevc = false;
      if (this.originalPending) this.hevc = true;
      this.hevcPending = this.originalPending = false;
    },
  };

  // The stream in a playlist link (data:…;base64,<m3u>): Stremio gives one when its external player
  // has no link of its own on this computer, such as VLC on a Mac or anything on Linux
  function m3uStreamUrl(href) {
    const comma = href.indexOf(",");
    if (!/^data:/i.test(href) || comma < 0) return null;
    let text;
    try {
      const body = href.slice(comma + 1);
      text = /;base64$/i.test(href.slice(0, comma)) ? new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))) : decodeURIComponent(body);
    } catch (_) {
      return null;
    }
    const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => /^https?:\/\//i.test(l));
    return line || null;
  }

  // ---------------------------------------------------------------------------
  // Facebook sign-in. Stremio's login page opens strem.io's Facebook page in the browser, then stops
  // waiting after 25 seconds: too soon to type a Facebook login there, so accounts made with Facebook
  // (no password) couldn't sign in. Same flow (strem.io/login-fb/<code>, then login-fb-get-acc/<code>
  // answers once Facebook is done), but it waits 5 minutes and says what it's waiting for.
  // ---------------------------------------------------------------------------
  const facebookLogin = {
    run: null,

    onClick(e) {
      if (!/^#\/intro/.test(location.hash)) return;
      const button = e.target && e.target.closest && e.target.closest('[class*="options-container-"] [class*="facebook-button-"]');
      if (!button) return;
      const { dispatch } = core();
      if (!dispatch) return; // Stremio's own way, then
      e.preventDefault();
      e.stopImmediatePropagation();
      facebookLogin.start(dispatch);
    },

    start(dispatch) {
      this.stop();
      const code = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      window.open(`https://www.strem.io/login-fb/${code}`, "_blank");
      const run = { tries: 0, timer: 0, box: this.show(t("Finish signing in to Facebook in your browser, then come back here."), true) };
      this.run = run;
      const tick = async () => {
        if (this.run !== run) return;
        if (++run.tries > 150) return this.stop(t("Facebook didn't finish signing in. Try again."));
        let user = null;
        try {
          const r = await fetch(`https://www.strem.io/login-fb-get-acc/${code}`, { cache: "no-store" });
          if (r.ok) user = (await r.json()).user;
        } catch (_) { /* not done yet */ }
        if (this.run !== run) return;
        if (!user || !user.email || !user.fbLoginToken) { run.timer = setTimeout(tick, 2000); return; }
        this.stop();
        // Stremio's login page goes Home by itself once the core says UserAuthenticated
        dispatch({ action: "Ctx", args: { action: "Authenticate", args: { type: "Login", email: user.email, password: user.fbLoginToken, facebook: true } } });
      };
      run.timer = setTimeout(tick, 2000);
    },

    // Ends the wait; with [why], says so for a few seconds
    stop(why) {
      const run = this.run;
      this.run = null;
      if (run) { clearTimeout(run.timer); run.box.remove(); }
      if (why) { const box = this.show(why, false); setTimeout(() => box.remove(), 6000); }
    },

    show(text, cancel) {
      const box = document.createElement("div");
      box.className = "dx-fb-wait";
      box.setAttribute("role", "status");
      box.style.cssText = "position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:100000;display:flex;align-items:center;gap:14px;" +
        "max-width:min(92vw,560px);padding:12px 16px;border-radius:8px;background:rgba(20,20,20,.96);color:#fff;font:500 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5)";
      const label = document.createElement("span");
      label.textContent = text;
      box.append(label);
      if (cancel) {
        const button = document.createElement("button");
        button.textContent = t("Cancel");
        button.tabIndex = 0;
        button.style.cssText = "flex:none;padding:6px 12px;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:none;color:inherit;font:inherit;cursor:pointer";
        button.addEventListener("click", () => this.stop());
        box.append(button);
      }
      document.body.append(box);
      return box;
    },
  };

  // Stremio's Settings → Player → "Play in external player" (VLC on Windows, mpv or IINA on Mac) only
  // works in Stremio's own apps. In Stremio Enhanced, stream links become vlc:// addresses that nothing
  // opens, and Play / Continue Watching still use the built-in player, so people waited for an error
  // and pressed VLC every time. Hand those streams to Enhanced's launcher instead. Enhanced's own
  // Settings → External player, when set, already does this and is left to it. Hank (3.7 on) has no
  // setting of its own: Stremio's is the one, and VLC and mpv are added to it on every computer.
  const externalDefault = {
    lastHash: null,
    ADDED: [["vlc", "VLC"], ["mpv", "MPV"]],

    launcher() {
      const api = window.StremioEnhancedAPI;
      if (!api || typeof api.launchExternalPlayer !== "function") return null;
      try {
        const own = localStorage.getItem("externalPlayer");
        if (own && own !== "disabled") return null;
      } catch (_) { /* ignore */ }
      return api;
    },

    // The installed player Stremio's setting (or a vlc:// / mpv:// / iina:// link) asks for
    async installed(type) {
      const api = this.launcher();
      const which = type === "vlc" ? "vlc" : type === "mpv" || type === "iina" ? "mpv" : null;
      if (!api || !which) return null;
      if (!player.externalPaths) player.externalPaths = Promise.resolve(api.getExternalPlayerPaths?.()).catch(() => null);
      const paths = await player.externalPaths;
      if (type === "iina" && paths && paths.iina) return "iina"; // (the app only, not Stremio Enhanced)
      return (paths && paths[which]) || this.customPath(which) ? which : null;
    },

    // Stremio has already said "opened in external player" by now: say so when it can't be
    missing(type) {
      const name = type === "vlc" ? "VLC" : type === "iina" ? "IINA" : "mpv";
      window.StremioEnhancedAPI.showAlert?.("warning", t("{app} wasn't found", { app: name }), t("Install {app}, or change the external player in Settings → Player.", { app: name }), [t("OK")]);
    },

    // Where the viewer told Enhanced the player is (Settings → External player), if anywhere
    customPath(which) {
      if (which === "iina") return undefined;
      try { return localStorage.getItem(which === "vlc" ? "externalPlayerVlcPath" : "externalPlayerMpvPath") || undefined; } catch (_) { return undefined; }
    },

    async playerType() {
      const ctx = await core().getState?.("ctx").catch(() => null);
      return (ctx && ctx.profile && ctx.profile.settings && ctx.profile.settings.playerType) || null;
    },

    // Stremio's menu has VLC only on Windows and mpv only on a Mac (and nothing on Linux), but the
    // launcher opens either anywhere: add the missing ones while the menu is open. Stremio keeps the
    // choice in the account, like its own.
    addChoices() {
      // shortcut: Stremio's class names are hashed, so this matches on parts of them; check it after a big Stremio update
      const button = document.querySelector('[data-row="external"] [aria-haspopup="listbox"][aria-expanded="true"]');
      const list = button && document.querySelector('[class*="portal-menu"] [role="listbox"]');
      if (!list || list.dataset.dxPlayers || !this.launcher()) return;
      const options = [...list.querySelectorAll('[role="option"]')];
      // On Linux the only option, Disabled, may be the selected one: copy it without its tick
      const template = options.find((o) => o.getAttribute("aria-selected") === "false") || options[0];
      if (!template) return;
      list.dataset.dxPlayers = "1";
      const have = new Set(options.map((o) => o.textContent.trim().toLowerCase()));
      const added = this.ADDED.filter(([value]) => !have.has(value)).map(([value, label]) => {
        // A copy has no React handlers: this click is ours alone
        const option = template.cloneNode(true);
        option.dataset.dxPlayer = value;
        option.removeAttribute("data-autofocus");
        option.classList.remove(...[...option.classList].filter((c) => /selected/i.test(c)));
        [...option.children].filter((c) => !/label/i.test(c.className)).forEach((c) => c.remove());
        const text = option.querySelector('[class*="label"]') || option;
        text.textContent = label;
        const pick = () => {
          this.choose(value);
          button.click(); // closes the menu, as picking one of Stremio's does
        };
        option.addEventListener("click", pick);
        option.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            pick();
          }
        });
        return option;
      });
      // after Disabled, where Stremio puts its players
      options[0].after(...added);
      this.playerType().then((type) => {
        for (const option of added) option.setAttribute("aria-selected", String(option.dataset.dxPlayer === type));
      });
    },

    async choose(value) {
      const ctx = await core().getState?.("ctx").catch(() => null);
      const settings = ctx && ctx.profile && ctx.profile.settings;
      if (settings) core().dispatch({ action: "Ctx", args: { action: "UpdateSettings", args: { ...settings, playerType: value } } });
    },

    open(type, url) {
      externalDefault.installed(type).then((which) => {
        if (which) window.StremioEnhancedAPI.launchExternalPlayer(which, url, externalDefault.customPath(which)).catch(() => { /* Enhanced shows its own error */ });
        else externalDefault.missing(type);
      });
    },

    // A stream link Stremio turned into vlc://<url>, mpv://<url> or iina://weblink?url=<url>, or into
    // a playlist when the player has no link here (VLC on a Mac, VLC or mpv on Linux, mpv on Windows)
    onClick(e) {
      const a = e.target instanceof Element && e.target.closest('a[href^="vlc://"], a[href^="mpv://"], a[href^="iina://"], a[href^="data:"][download$=".m3u"]');
      if (!a || !externalDefault.launcher()) return;
      const href = a.getAttribute("href");
      if (href.startsWith("data:")) {
        // Stops only the download: Stremio's own click handler still notes the stream as opened
        e.preventDefault();
        const download = a.getAttribute("download");
        externalDefault.playerType().then((type) => {
          const url = type === "vlc" || type === "mpv" ? m3uStreamUrl(href) : null;
          if (url) externalDefault.open(type, url);
          // "M3U Playlist", or one of Stremio's own: the playlist they asked for (a copy outside the page, so this handler doesn't see it)
          else Object.assign(document.createElement("a"), { href, download }).click();
        });
        return;
      }
      let url = null;
      try { url = new URL(href).searchParams.get("url"); } catch (_) { /* not a URL with parameters */ }
      if (!url) url = href.replace(/^[a-z]+:\/\//i, "");
      if (/^https?%3A/i.test(url)) url = decodeURIComponent(url);
      if (!/^https?:\/\//.test(url)) return;
      // Stops only the vlc:// navigation: Stremio's own click handler still notes the stream as opened
      e.preventDefault();
      externalDefault.open(href.slice(0, href.indexOf(":")), url);
    },

    // Play, Continue Watching and the next episode open the built-in player directly
    ensure() {
      if (currentRoute() !== "player") {
        this.lastHash = null;
        return;
      }
      const key = location.hash;
      if (this.lastHash === key) return;
      this.lastHash = key;
      if (!this.launcher() || (watchParty.party && watchParty.party.active)) return;
      this.playerType()
        .then((type) => this.installed(type))
        .then(async (which) => {
          if (!which) return;
          let url = null;
          for (let i = 0; i < 20 && !url && location.hash === key; i++) {
            url = await player.streamUrl();
            if (!url) await new Promise((r) => setTimeout(r, 250));
          }
          if (!url || location.hash !== key) return;
          document.querySelector('[class*="player-container"] video')?.pause();
          // A Hank app that leaves the player itself does it once it has found the stream, or the
          // stream's progress isn't kept; older apps and Stremio Enhanced need it done here
          const api = window.StremioEnhancedAPI;
          if (!api.leavesPlayer) history.back();
          const result = await api.launchExternalPlayer(which, url, this.customPath(which), true).catch(() => null);
          log(result && result.success ? `opened in ${which} (your external player setting)` : `couldn't open ${which}`);
        })
        .catch(() => { /* core not ready */ });
    },
  };

  // The streaming server tests the Mac's hardware video encoder (VideoToolbox) on its first start
  // and notes that it works, but keeps converting in software until a Transcode profile is picked in
  // Settings → Streaming, which almost nobody does. In software, a 4K HEVC release converts slower
  // than real time on many Macs (0.75× on an 8th-gen Core i7), so the video stutters and freezes.
  // Pick the tested profile once; choosing another one (or Disabled) afterwards is left alone.
  const hwConvert = {
    started: false,

    start() {
      if (this.started || IN_TV || !/^Mac/.test(navigator.platform || "")) return;
      this.started = true;
      try { if (localStorage.getItem("dxbi.hwProfileSet")) return; } catch (_) { return; }
      // The server's test runs a few seconds after it starts: look a few times
      let tries = 0;
      const attempt = () => {
        this.apply()
          .then((done) => { if (!done && ++tries < 8) setTimeout(attempt, 15000); })
          .catch(() => { if (++tries < 8) setTimeout(attempt, 15000); });
      };
      setTimeout(attempt, 5000);
    },

    async apply() {
      const r = await fetch(streamingServerUrl() + "/settings", { signal: AbortSignal.timeout(5000) });
      const values = (await r.json()).values || {};
      const profiles = values.allTranscodeProfiles || [];
      if (values.transcodeProfile) return this.finish(); // already chosen by the viewer
      if (!profiles.includes("videotoolbox")) return false;
      const { getState, dispatch } = core();
      const server = getState && (await getState("streaming_server").catch(() => null));
      const current = server && server.settings && server.settings.type === "Ready" ? server.settings.content : null;
      if (!dispatch || !current) return false;
      dispatch({ action: "StreamingServer", args: { action: "UpdateSettings", args: { ...current, transcodeProfile: "videotoolbox" } } });
      log("hardware conversion on (videotoolbox)");
      return this.finish();
    },

    finish() {
      try { localStorage.setItem("dxbi.hwProfileSet", "1"); } catch (_) { /* ignore */ }
      return true;
    },
  };

  // Debrid addons answer an uncached release with a short placeholder clip ("Torrent is being
  // downloaded to debrid…" on a green screen). Spot it and say what's going on.
  const placeholder = {
    checked: new WeakSet(),
    el: null,

    ensure() {
      const v = currentRoute() === "player" && document.querySelector('[class*="player-container"] video');
      if (!v) {
        this.hide();
        return;
      }
      if (this.checked.has(v)) return;
      if (!isFinite(v.duration) || v.duration <= 0) {
        v.addEventListener("loadedmetadata", () => scheduleSync(), { once: true });
        return;
      }
      this.checked.add(v);
      if (v.duration > 120) return;
      this.check(v).catch(() => { /* not a placeholder we know */ });
    },

    async check(v) {
      const st = await core().getState?.("player").catch(() => null);
      const url = st && st.selected && st.selected.stream && st.selected.stream.url;
      if (!url || !/^https?:/.test(url) || !/\/(?:resolve|playback|play)\//i.test(url)) return;
      const r = await fetch(url, { headers: { Range: "bytes=0-0" }, signal: AbortSignal.timeout(8000) });
      r.body?.cancel?.();
      const final = r.url || "";
      const m = /\/videos?\/([a-z_]+?)(?:_v\d+)?\.mp4/i.exec(final);
      if (!m || !v.isConnected) return;
      const kind = m[1].toLowerCase();
      v.pause();
      const rd = { rd: "<i>RD+</i>" };
      let html;
      if (/download/.test(kind) && !/fail/.test(kind)) html = helpHtml("This release isn't ready on your debrid service yet.", "It's downloading it now, which can take a few minutes (longer for big or rarely shared releases). Pick a release marked {rd} or ⚡ (already cached) to watch straight away, or come back to this one later.", rd);
      else if (/limit/.test(kind)) html = helpHtml("Your debrid account has hit its download limit for now.", "Pick a release marked {rd} or ⚡ (already cached) to watch straight away, or try again later.", rd);
      else if (/access|blocked/.test(kind)) html = helpHtml("Your debrid service refused access.", "Check that your subscription is active and that the key in your stream addon's settings is still valid.");
      else html = helpHtml("Your debrid service couldn't get this release.", "It may be unavailable, too big or in an unsupported format. Pick a release marked {rd} or ⚡ (already cached) to watch straight away.", rd);
      this.show(html);
    },

    show(html) {
      ensureExtrasStyle();
      const root = document.querySelector('[class*="player-container"]');
      if (!root) return;
      this.hide();
      const el = document.createElement("div");
      el.className = "dxe-placeholder";
      el.innerHTML = `<div class="dxe-playhelp"><p>${html}</p><div class="dxe-playhelp-btns"><button class="dxe-btn is-primary" data-act="back">${esc(t("Pick another stream"))}</button></div></div>`;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (e.target.closest('[data-act="back"]')) history.back();
      });
      root.append(el);
      this.el = el;
    },

    hide() {
      if (this.el) this.el.remove();
      this.el = null;
    },
  };

  const playbackHelp = {
    el: null,
    forError: null,
    explained: new Map(), // player hash → the explanation already worked out for it

    // Is Stremio's streaming server answering? It can be slow while it's busy failing a
    // conversion, so ask twice with time to spare, and count answers it already gave this video.
    async serverSettings() {
      for (const wait of [5000, 8000]) {
        const s = await fetch(streamingServerUrl() + "/settings", { signal: AbortSignal.timeout(wait) })
          .then((r) => (r.ok ? r.json().catch(() => ({})) : null), () => null);
        if (s) return s;
      }
      const origin = new URL(streamingServerUrl()).origin;
      const answered = performance.getEntriesByType("resource").some((e) => e.name.startsWith(origin) && e.responseStatus > 0 && performance.now() - e.responseEnd < 120000);
      return answered ? {} : null;
    },

    ensure() {
      if (currentRoute() !== "player") this.explained.clear();
      const label = currentRoute() === "player" && document.querySelector('[class*="player-container"] [class*="error-layer"] [class*="error-label"]');
      if (!label) {
        this.forError = null;
        return;
      }
      if (this.el && this.el.isConnected && this.forError === label) return;
      this.forError = label;
      ensureExtrasStyle();
      // Formats this PC can't play: retry once with the streaming server converting it
      if (/not supported|does not support|decod/i.test(label.textContent) && settings.convertVideo !== "off" && !convert.active() && !convert.retried.has(location.hash)) {
        const note = document.createElement("div");
        note.className = "dxe-playhelp";
        note.innerHTML = `<p>${esc(t("Converting it so this PC can play it…"))}</p>`;
        label.after(note);
        this.el = note;
        fetch(streamingServerUrl() + "/settings", { signal: AbortSignal.timeout(2500) })
          .then((r) => r.ok, () => false)
          .then((up) => (up ? convert.retry() : false))
          .then((retrying) => {
            if (!retrying && note.isConnected) {
              note.remove();
              this.forError = null;
              this.el = null;
              convert.retried.add(location.hash);
              scheduleSync();
            }
          });
        return;
      }
      const el = document.createElement("div");
      el.className = "dxe-playhelp";
      el.innerHTML = `<p>${esc(t("Checking what went wrong…"))}</p><div class="dxe-playhelp-btns"><button class="dxe-btn is-primary" data-act="back">${esc(t("Pick another stream"))}</button></div>`;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const act = e.target.closest("[data-act]")?.dataset.act;
        if (act === "back") history.back();
        else if (act === "mpv" || act === "vlc") player.openExternal(act);
        else if (act === "nohw") this.disableHardwareConversion();
        else if (act === "original") convert.playOriginal();
        else if (act === "report") this.copyReport(e.target.closest("[data-act]"));
      });
      label.after(el);
      this.el = el;
      // Stremio redraws its error box now and then: show what we already worked out instead of
      // checking again (a second, unluckier check could replace a good answer with a wrong one)
      const known = this.explained.get(location.hash);
      if (known) {
        el.innerHTML = known;
        return;
      }
      this.explain(label.textContent.trim(), el)
        .then(() => { if (el.isConnected) this.explained.set(location.hash, el.innerHTML); })
        .catch(() => { /* keep the generic text */ });
    },

    // Converted and still failing: did the streaming server's converter actually produce video?
    // Same change as choosing "Disabled" under Settings → Streaming → Transcode profile, then reopen the video
    async disableHardwareConversion() {
      const { getState, dispatch } = core();
      const server = getState && (await getState("streaming_server").catch(() => null));
      const current = server && server.settings && server.settings.type === "Ready" ? server.settings.content : null;
      if (!dispatch || !current) {
        if (this.el) this.el.querySelector("p").innerHTML = withMarks("Couldn't change it from here: set {path} to {off}, then play the video again.", { path: `<i>${esc(t("Settings → Streaming → Transcode profile"))}</i>`, off: `<b>${esc(t("Disabled"))}</b>` });
        return;
      }
      dispatch({ action: "StreamingServer", args: { action: "UpdateSettings", args: { ...current, transcodeProfile: null } } });
      if (this.el) this.el.querySelector("p").innerHTML = esc(t("Switched to converting without hardware acceleration. Reopening the video…"));
      setTimeout(() => {
        history.back();
        setTimeout(() => history.forward(), 500);
      }, 1200);
    },

    async diagnoseConversion(serverSettings) {
      const values = (serverSettings && serverSettings.values) || {};
      const report = (this.report = { profile: values.transcodeProfile || null, hwAccel: values.transcodeHardwareAccel, server: serverSettings && (serverSettings.serverVersion || values.serverVersion) });
      // Windows build and CPU type (Windows 11 reports 13 or higher here)
      try {
        const hi = await navigator.userAgentData.getHighEntropyValues(["platformVersion", "architecture", "bitness"]);
        report.platform = `${hi.platformVersion || "?"} ${hi.architecture || ""}${hi.bitness ? "-" + hi.bitness : ""}`.trim();
      } catch (_) { /* not available */ }
      // What the player got from the converter. Download records can hide the status (0) when the
      // server doesn't allow timing info, so fetch the newest segment again ourselves in that case.
      const entries = performance.getEntriesByType("resource").filter((e) => /\/hlsv2\//.test(e.name) && /forceTranscoding/.test(e.name));
      const segments = entries.filter((e) => /segment\d+/.test(e.name));
      report.playlists = entries.filter((e) => /\.m3u8/.test(e.name)).length;
      report.segments = segments.map((e) => e.responseStatus).slice(-6);
      await this.probe(entries, report);
      // The server couldn't even read the file: nothing to do with its converter or the PC
      if (report.probeFailed) return { kind: "source" };
      if (report.profile) return { kind: "hardware", profile: report.profile };
      const ok = (status) => status >= 200 && status < 300;
      if (segments.some((e) => ok(e.responseStatus))) return { kind: "file" };
      const last = segments[segments.length - 1] || entries.find((e) => /video\d*\.m3u8/.test(e.name)) || entries[0];
      if (last) {
        const r = await fetch(last.name, { signal: AbortSignal.timeout(25000) }).catch((err) => ({ ok: false, status: 0, error: String(err && err.name) }));
        report.refetch = r.status || r.error || 0;
        if (!r.ok && typeof r.text === "function") report.serverSaid = (await r.text().catch(() => "")).slice(0, 300);
        if (r.ok && segments.length) return { kind: "file" };
        // 3221225781 = 0xC0000135: Windows couldn't start ffmpeg/ffprobe because a DLL is missing.
        // The BtbN win64-gpl download only needs DLLs every Windows has; Stremio Service's Windows
        // download ships builds whose DLLs it leaves out, and an ffprobe on the PATH may be incomplete.
        if (/3221225781|c0000135/i.test(report.serverSaid || "")) return { kind: "dll" };
        return { kind: "converter" };
      }
      return { kind: "file" };
    },

    // What the streaming server says the file contains (codecs only, nothing that identifies it)
    async probe(entries, report) {
      try {
        const any = entries[0] && new URL(entries[0].name);
        const media = any && any.searchParams.get("mediaURL");
        if (!media) return;
        const r = await fetch(`${any.origin}/hlsv2/probe?${new URLSearchParams([["mediaURL", media]])}`, { signal: AbortSignal.timeout(15000) });
        if (!r.ok) {
          report.probe = `HTTP ${r.status}`;
          report.probeFailed = true;
          return;
        }
        const j = await r.json();
        report.format = j.format && j.format.name;
        report.streams = (j.streams || []).map((x) => [x.track, x.codec, x.channels ? `${x.channels}ch` : ""].filter(Boolean).join(" ")).slice(0, 8);
      } catch (err) {
        report.probe = String(err && err.name);
      }
    },

    // Plain-text summary for support: no stream links, keys or titles
    reportText() {
      const r = this.report || {};
      const ua = navigator.userAgent;
      const os = /Windows NT 10\.0/.test(ua) ? "Windows 10/11" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "unknown";
      const chrome = (/Chrome\/([\d.]+)/.exec(ua) || [])[1];
      const hevc = convert.hevc === null ? "not checked" : convert.hevc ? "yes" : convert.hevcBrowser ? "no (played converted before)" : "no";
      return [
        "Hank playback report",
        `Hank ${PLUGIN_VERSION} · ${os}${r.platform ? ` (${r.platform})` : ""} · Chromium ${chrome || "?"}`,
        `Streaming server ${r.server || "?"} · transcode profile: ${r.profile || "Disabled"} · hw accel: ${r.hwAccel}`,
        `Converted: ${convert.active()}${convert.wasGuess() ? " (up front, original not tried)" : ""} · 10-bit HEVC decoding: ${hevc}`,
        `File: ${r.format || "?"} · ${(r.streams || []).join(", ") || r.probe || "?"}`,
        `Playlists: ${r.playlists ?? "?"} · segment statuses: ${(r.segments || []).join(" ") || "none"} · refetch: ${r.refetch ?? "-"}`,
        r.serverSaid ? `Server said: ${r.serverSaid.replace(/\s+/g, " ")}` : "",
        `Error: ${document.querySelector('[class*="error-layer"] [class*="error-label"]')?.textContent || "?"}`,
      ].filter(Boolean).join("\n");
    },

    copyReport(button) {
      const text = this.reportText();
      const done = () => { button.textContent = t("Copied"); setTimeout(() => { button.textContent = t("Copy details"); }, 2000); };
      navigator.clipboard.writeText(text).then(done, () => {
        const ta = Object.assign(document.createElement("textarea"), { value: text });
        document.body.append(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        done();
      });
    },


    async explain(message, el) {
      const serverSettings = await this.serverSettings();
      const serverUp = !!serverSettings;
      let text;
      let fixHardware = false;
      let tryOriginal = false;
      const app = { app: esc(APP_NAME) };
      if (!serverUp) {
        text = helpHtml("Stremio's streaming server isn't running.", "Torrents, and files the built-in player can't open by itself (MKV, HEVC/x265, Dolby Vision), need it. Restart {app} and accept its streaming server setup: on Windows, choosing {service} is easiest. Settings → Streaming shows whether it's online.", { ...app, service: "<i>Stremio Service</i>" });
      } else if (/not supported|does not support|decod/i.test(message)) {
        if (convert.active()) {
          const why = await this.diagnoseConversion(serverSettings);
          if (why.kind === "hardware") {
            fixHardware = true;
            text = helpHtml("Stremio's streaming server couldn't convert this video.", "It's set to convert with hardware acceleration ({profile}), which often doesn't work on a PC's graphics card or driver. Converting without it is slower but works everywhere. (Settings → Streaming → Transcode profile.)", { profile: `<i>${esc(why.profile)}</i>` });
          } else if (why.kind === "dll") {
            text = IN_APP
              ? helpHtml("Windows can't start the streaming server's video tool (ffprobe): a file it needs is missing.", "Restart {app}: when it starts, it checks the streaming server's ffmpeg and ffprobe and replaces copies that can't run, including the ones Stremio Service's Windows download comes with. If you've installed ffmpeg yourself (it's used first when it's on your PATH), remove or update it. Meanwhile, open this one in mpv or VLC.", app)
              : helpHtml("Windows can't start the streaming server's video tool (ffprobe): a file it needs is missing.", "If you use {service}, its Windows download comes without the files its ffprobe needs: the Hank app repairs that by itself, or choose server.js when {app} starts instead. With server.js, close {app} and delete {ffmpeg} and {ffprobe} in {folder} so fresh copies are downloaded. If you've installed ffmpeg yourself (it's used first when it's on your PATH), remove or update it. Meanwhile, open this one in mpv or VLC.", { ...app, service: "<i>Stremio Service</i>", ffmpeg: "<i>ffmpeg.exe</i>", ffprobe: "<i>ffprobe.exe</i>", folder: "<i>%APPDATA%\\stremio-enhanced\\streamingserver</i>" });
          } else if (why.kind === "source") {
            text = helpHtml("The streaming server couldn't open this link.", convert.wasGuess()
              ? "Converting means the streaming server reads the file itself, and this source didn't let it: some only answer browsers, and links can expire. Try it as it is, pick another release, or open this one in mpv or VLC."
              : "Converting means the streaming server reads the file itself, and this source didn't let it: some only answer browsers, and links can expire. Pick another release, or open this one in mpv or VLC.");
          } else if (why.kind === "converter") {
            text = helpHtml("Stremio's streaming server couldn't convert this video.", IN_APP
              ? "Its converter (ffmpeg) failed or is missing. Restart {app}, which checks the converter when it starts and replaces a copy that can't run. Meanwhile pick an x264/H.264 or WEB-DL release, or open this one in mpv or VLC."
              : "Its converter (ffmpeg) failed or is missing. Restart {app}. Meanwhile pick an x264/H.264 or WEB-DL release, or open this one in mpv or VLC.", app);
          } else if (convert.wasGuess()) {
            // Converted before it was tried: the original may well play (Macs decode HEVC themselves)
            tryOriginal = true;
            text = helpHtml("Converting this release didn't work.", "Hank converted it before trying it, because it looked like 10-bit HEVC and this computer seemed unable to play that. Try it as it is, pick another release (x264/H.264 or WEB-DL are the safest), or open it in mpv or VLC.");
          } else {
            text = helpHtml("This release can't play here, even converted.", "The file may be damaged or in an unusual format. Pick another release (x264/H.264 or WEB-DL are the safest), or open this one in mpv or VLC.");
          }
        } else {
          text = helpHtml("This release can't play in the built-in player on this computer.", "It's usually the format (HEVC/x265, Dolby Vision or DTS audio). Pick a release marked x264/H.264 or WEB-DL, or open this one in mpv or VLC.");
        }
      } else {
        text = helpHtml("This stream didn't load.", "The source may be offline or still caching. Try another release.");
      }
      // Whatever went wrong converted, a release converted on a guess hasn't been tried as it is
      if (serverUp && !fixHardware && convert.wasGuess()) tryOriginal = true;
      const paths = await Promise.resolve(window.StremioEnhancedAPI?.getExternalPlayerPaths?.()).catch(() => null);
      const ext = paths && (paths.mpv ? "mpv" : paths.vlc ? "vlc" : null);
      if (!el.isConnected) return;
      el.querySelector("p").innerHTML = text;
      if (fixHardware) el.querySelector(".dxe-playhelp-btns").insertAdjacentHTML("afterbegin", `<button class="dxe-btn is-primary" data-act="nohw">${esc(t("Convert without hardware acceleration"))}</button>`);
      if (tryOriginal) {
        el.querySelector('[data-act="back"]').classList.remove("is-primary");
        el.querySelector(".dxe-playhelp-btns").insertAdjacentHTML("afterbegin", `<button class="dxe-btn is-primary" data-act="original">${esc(t("Play without converting"))}</button>`);
      }
      if (convert.active()) el.querySelector(".dxe-playhelp-btns").insertAdjacentHTML("beforeend", `<button class="dxe-btn" data-act="report">${esc(t("Copy details"))}</button>`);
      if (ext && serverUp) el.querySelector(".dxe-playhelp-btns").insertAdjacentHTML("beforeend", `<button class="dxe-btn" data-act="${ext}">${esc(t("Open in {app}", { app: ext === "mpv" ? "mpv" : "VLC" }))}</button>`);
    },
  };

  const skip = {
    key: null,
    segments: [],
    video: null,
    btn: null,
    current: null,
    autoDone: new Set(),
    cache: new Map(),

    ensure() {
      if (!settings.skipButtons || currentRoute() !== "player") {
        this.reset();
        return;
      }
      const video = document.querySelector('[class*="player-container"] video');
      if (video !== this.video) {
        this.detach();
        this.video = video;
        // seeked as well, so the button shows the moment you jump into an intro (not after buffering)
        if (video) for (const type of ["timeupdate", "seeked"]) video.addEventListener(type, this.onTime);
      }
      if (this.key !== location.hash) this.load(location.hash);
    },

    detach() {
      if (this.video) for (const type of ["timeupdate", "seeked"]) this.video.removeEventListener(type, this.onTime);
    },

    reset() {
      this.detach();
      this.video = null;
      this.key = null;
      this.segments = [];
      this.hide();
    },

    async load(hash) {
      this.key = hash;
      this.segments = [];
      this.creditsArmed = false;
      this.autoDone.clear();
      this.hide();
      let media = null;
      // The player state fills in a moment after the route changes
      for (let i = 0; i < 20 && !media; i++) {
        media = await this.media();
        if (this.key !== hash) return;
        if (!media) await new Promise((r) => setTimeout(r, 500));
      }
      if (!media) return;
      let segs = this.cache.get(media.videoId);
      if (!segs) {
        segs = await this.fetchSegments(media).catch(() => []);
        this.cache.set(media.videoId, segs);
      }
      if (this.key === hash) {
        this.segments = segs;
        if (segs.length) log("skip segments", segs);
      }
    },

    async media() {
      const { getState } = core();
      if (!getState) return null;
      try {
        const s = await getState("player");
        const sel = s && s.selected;
        const sp = sel && sel.streamRequest && sel.streamRequest.path;
        const mp = (sel && sel.metaRequest && sel.metaRequest.path) || sp;
        return sp && mp ? { type: mp.type, metaId: mp.id, videoId: String(sp.id) } : null;
      } catch (_) {
        return null;
      }
    },

    async fetchSegments(media) {
      const id = media.metaId;
      const parts = media.videoId.split(":");
      if (/^kitsu:\d+$/.test(id)) {
        const mal = await this.malId(id.slice(6));
        return mal ? this.aniskip(mal, parseInt(parts[2] || "1", 10) || 1) : [];
      }
      let query;
      if (/^tt\d+$/.test(id)) query = `imdb_id=${id}`;
      else if (/^tmdb:\d+$/.test(id)) query = `tmdb_id=${id.slice(5)}`;
      else return [];
      if (media.type === "series") {
        // series video ids end in :season:episode (tt0903747:1:2, tmdb:1396:1:2)
        const [season, episode] = parts.slice(-2).map((n) => parseInt(n, 10));
        if (!Number.isInteger(season) || !Number.isInteger(episode)) return [];
        query += `&season=${season}&episode=${episode}`;
      }
      const r = await fetch(`https://api.theintrodb.org/v3/media?${query}`, { signal: AbortSignal.timeout(10000) });
      if (r.status !== 200) return [];
      const j = await r.json();
      const out = [];
      for (const type of ["intro", "recap", "credits", "preview"]) {
        for (const seg of j[type] || []) {
          const start = (seg.start_ms || 0) / 1000;
          const end = seg.end_ms == null ? null : seg.end_ms / 1000;
          if (end === null || end > start + 1) out.push({ type, start, end });
        }
      }
      return out;
    },

    async malId(kitsuId) {
      const key = `malmap:${kitsuId}`;
      const cached = readCached(key);
      if (cached !== undefined) return cached;
      const r = await fetch(`https://kitsu.app/api/edge/anime/${kitsuId}/mappings?filter[externalSite]=myanimelist/anime`, { signal: AbortSignal.timeout(10000) });
      const j = r.ok ? await r.json() : null;
      const ext = j && j.data && j.data[0] && j.data[0].attributes && j.data[0].attributes.externalId;
      const mal = ext ? parseInt(ext, 10) || null : null;
      if (j) writeCached(key, mal);
      return mal;
    },

    async aniskip(mal, episode) {
      const types = ["op", "ed", "recap", "mixed-op", "mixed-ed"].map((t) => `types[]=${t}`).join("&");
      const r = await fetch(`https://api.aniskip.com/v2/skip-times/${mal}/${episode}?${types}&episodeLength=0`, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) return []; // 404: nobody has submitted times for this episode yet
      const j = await r.json();
      const kind = { op: "intro", "mixed-op": "intro", ed: "credits", "mixed-ed": "credits", recap: "recap" };
      return (j.results || [])
        .map((x) => ({ type: kind[x.skipType], start: x.interval.startTime, end: x.interval.endTime }))
        .filter((s) => s.type && s.end > s.start + 1);
    },

    onTime: () => skip.tick(),

    tick() {
      const v = this.video;
      if (!v || !this.segments.length) {
        this.hide();
        return;
      }
      const now = v.currentTime;
      const dur = isFinite(v.duration) ? v.duration : Infinity;
      // Right after Stremio switches episode the video still reports the old time, often inside
      // the credits: only act on credits once this episode has played before them
      if (!this.creditsArmed) {
        const credits = this.segments.find((s) => s.type === "credits");
        if (!credits || now < credits.start - 5) this.creditsArmed = true;
      }
      const seg = this.segments.find((s) => now >= s.start && now < (s.end === null ? dur : s.end) - 1 && (s.type !== "credits" || this.creditsArmed));
      if (!seg) {
        this.hide();
        return;
      }
      const id = `${seg.type}@${seg.start}`;
      const auto = settings.autoSkip === "all"
        ? seg.type !== "credits" || isSeriesRoute()
        : settings.autoSkip === "intro" && (seg.type === "intro" || seg.type === "recap");
      if (auto && !this.autoDone.has(id)) {
        // only once per segment, so seeking back into an intro on purpose lets you watch it
        this.autoDone.add(id);
        this.go(seg);
        playerToast(t(SKIPPED_LABEL[seg.type] || SKIPPED_LABEL.intro));
        return;
      }
      this.show(seg);
    },

    show(seg) {
      const root = document.querySelector('[class*="player-container"]');
      if (!root) return;
      // the up next card takes over at the credits
      if (seg.type === "credits" && isSeriesRoute() && upNext.handles()) {
        this.hide();
        return;
      }
      ensureExtrasStyle();
      if (!this.btn || !this.btn.isConnected) {
        this.btn = document.createElement("button");
        this.btn.className = "dxe-skip";
        this.btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.current) this.go(this.current);
        });
        for (const type of ["pointerdown", "mousedown", "dblclick"]) this.btn.addEventListener(type, (e) => e.stopPropagation());
        root.append(this.btn);
      }
      this.current = seg;
      // on a finale there's no next episode, so the credits button just skips them
      const label = t(seg.type === "credits" && isSeriesRoute() && nextEpisode.has() ? "Next Episode" : SKIP_LABEL[seg.type]);
      if (this.btn.dataset.label !== label) {
        this.btn.dataset.label = label;
        this.btn.innerHTML = `<span>${esc(label)}</span>${ICONS.nextEp}`;
      }
      this.btn.classList.add("is-on");
    },

    hide() {
      this.current = null;
      if (this.btn) this.btn.classList.remove("is-on");
    },

    go(seg) {
      const v = this.video;
      if (!v) return;
      if (seg.type === "credits" && isSeriesRoute() && nextEpisode.has()) {
        pressNextEpisode();
      } else {
        const dur = isFinite(v.duration) ? v.duration : null;
        const to = seg.end !== null ? seg.end : dur && dur - 0.5;
        if (to) v.currentTime = dur ? Math.min(to, dur - 0.25) : to;
      }
      this.hide();
    },
  };

  // ---- Picture-in-picture (button lives in the player's control bar, see player.ensure)

  async function togglePip() {
    if (window.__dxbiMpv) { window.__dxbiMpv.pip(); return; } // the Hank app's mpv player
    const video = document.querySelector('[class*="player-container"] video');
    if (miniPlayer.usable() && video && (await miniPlayer.start(video))) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (video) await video.requestPictureInPicture();
    } catch (_) {
      playerToast(t("Picture-in-picture isn't available for this video"));
    }
  }

  // ---- The dx.bi app's picture-in-picture window (the app's core/MiniPlayer.ts). Stremio drops its
  // player screen, and the video with it, as soon as you go anywhere else, so the browser's own PiP
  // closed as soon as you left the player. The app carries the stream on in a small always-on-top
  // window running its own Stremio player from the same second, and this window is free to browse.

  const miniPlayer = {
    api: (IN_APP && window.StremioEnhancedAPI && window.StremioEnhancedAPI.miniPlayer) || null,
    info: null, // { at } in the mini window itself
    open: false,
    resumeAt: 0, // the second to pick up from once the player's video plays

    init() {
      if (!this.api) return;
      try { this.info = this.api.info(); } catch (_) { this.info = null; }
      if (this.info) {
        document.documentElement.classList.add("dx-mini");
        this.resumeAt = this.info.at || 0;
        return;
      }
      this.api.onState((open) => { this.open = open; });
      // Expand in the mini window: the stream comes back here
      this.api.onResume((hash, at) => {
        this.resumeAt = at;
        if (location.hash !== hash) location.hash = hash;
      });
    },

    // Not during a watch party (it steers this window's player), nor with mpv (it has its own PiP)
    usable() {
      return !!this.api && !this.info && !window.__dxbiMpv && !(watchParty.party && watchParty.party.active);
    },

    async start(video) {
      const hash = location.hash;
      const at = video.currentTime || 0;
      const wasPlaying = !video.paused;
      video.pause();
      const ok = await this.api.open(hash, at).catch(() => false);
      if (!ok) {
        if (wasPlaying) video.play().catch(() => { /* stays paused */ });
        return false;
      }
      // Leaving the player makes this window's Stremio save the position and let the stream go
      if (history.length > 1) history.back();
      else location.hash = "#/";
      return true;
    },

    // Main window: playing something here closes the mini player (one stream at a time)
    onRoute(route) {
      if (route === "player" && this.open && !this.info && this.api) this.api.close().catch(() => { /* already shut */ });
      // the mini window closes once its player does (the film ended, Stremio's own Back)
      if (this.info && route !== "player") this.api.close().catch(() => { /* already shut */ });
    },

    // Stremio resumes from the saved position, which can be a few seconds behind: once the video
    // plays, on to the exact second (after Stremio's own resume, which would undo an earlier seek)
    watch(video) {
      if (!video || !this.resumeAt) return;
      const at = this.resumeAt;
      this.resumeAt = 0;
      const seek = () => {
        const end = isFinite(video.duration) ? video.duration - 2 : Infinity;
        if (Math.abs(video.currentTime - at) > 3 && at < end) video.currentTime = at;
      };
      if (!video.paused && video.readyState >= 3) seek();
      else video.addEventListener("playing", seek, { once: true });
    },

    // The mini window: just the picture, like Discord's pop-out stream. Drag it anywhere, pull the
    // corner to resize, double-click to go back to full size; on hover: play/pause, a progress line,
    // back to full size, close
    ensure(root) {
      if (!this.info || root.querySelector(":scope > .dx-mini-ui")) return;
      const ui = document.createElement("div");
      ui.className = "dx-mini-ui";
      ui.innerHTML = `<div class="dx-mini-top"><button class="dx-mini-btn is-expand" title="${esc(t("Back to Hank"))}">${ICONS.expand}</button><button class="dx-mini-btn is-close" title="${esc(t("Close"))}">${ICONS.close}</button></div>` +
        `<button class="dx-mini-btn is-play" title="${esc(t("Play / pause"))}">${ICONS.pause}</button><div class="dx-mini-line"><i></i></div><div class="dx-mini-grip" title="${esc(t("Drag to resize"))}"></div>`;
      const video = () => root.querySelector("video");
      const play = ui.querySelector(".is-play");
      const line = ui.querySelector(".dx-mini-line i");
      const paint = () => {
        const v = video();
        if (!v) return;
        play.innerHTML = v.paused ? ICONS.play : ICONS.pause;
        line.style.width = isFinite(v.duration) && v.duration > 0 ? `${(v.currentTime / v.duration) * 100}%` : "0";
      };
      play.addEventListener("click", () => {
        const v = video();
        if (v) v.paused ? v.play().catch(() => { /* not ready yet */ }) : v.pause();
        paint();
      });
      const expand = () => {
        const v = video();
        const at = v ? v.currentTime : 0;
        if (v) v.pause();
        this.api.expand(location.hash, at);
      };
      ui.querySelector(".is-close").addEventListener("click", () => this.api.close());
      ui.querySelector(".is-expand").addEventListener("click", expand);
      ui.addEventListener("dblclick", (e) => { if (!e.target.closest(".dx-mini-btn, .dx-mini-grip")) expand(); });
      // Dragged by the page (an app-region drag area would hide the mouse from it on Windows and
      // macOS, and the hover controls with it). One move per frame, in screen coordinates.
      const drag = (el, onMove) => el.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || (el === ui && e.target.closest(".dx-mini-btn, .dx-mini-grip"))) return;
        e.preventDefault();
        e.stopPropagation();
        el.setPointerCapture(e.pointerId);
        ui.classList.add("is-held");
        const start = { x: e.screenX, y: e.screenY, left: window.screenX, top: window.screenY, width: window.outerWidth };
        let frame = 0;
        let last = e;
        const move = (ev) => {
          last = ev;
          if (!frame) frame = requestAnimationFrame(() => { frame = 0; onMove(last.screenX - start.x, last.screenY - start.y, start); });
        };
        const up = () => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
          ui.classList.remove("is-held");
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
      });
      drag(ui, (dx, dy, start) => this.api.moveTo(start.left + dx, start.top + dy));
      drag(ui.querySelector(".dx-mini-grip"), (dx, dy, start) => this.api.resizeTo(start.width + Math.max(dx, (dy * 16) / 9)));
      const timer = setInterval(() => (ui.isConnected ? paint() : clearInterval(timer)), 500);
      root.append(ui);
      paint();
    },
  };

  // ---- Addon order & backup (Addons page)

  // Home rows come from catalog addons on your Stremio account, so a fresh install looks bare next
  // to the screenshots. These are free, need no account or keys, and are what dx.bi's Home uses.
  const HOME_PACK = [
    // (The Movie Database addon is left out: its rows repeated Cinemeta's, and its server stopped
    // answering configured installs in October 2026)
    { name: "Streaming Catalogs", what: "Netflix, Disney+, HBO Max, Prime Video and Apple TV+ rows", url: "https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json" },
    // Kitsu search, plus MyAnimeList's top series and top films (its Popular and AniDB's repeated them)
    { name: "Anime Catalogs", what: "top anime series and films from MyAnimeList, and anime search", url: "https://1fe84bc728af-stremio-anime-catalogs.baby-beamup.club/%7B%22search%22%3A%22on%22%2C%22myanimelist_top-series%22%3A%22on%22%2C%22myanimelist_top-movies%22%3A%22on%22%7D/manifest.json" },
    // Popular and Top Rated on Home (New Releases repeated them); by country and company in Discover
    { name: "TMDB Collections", what: "popular and top rated film series and collections", url: "https://61ab9c85a149-tmdb-collections.baby-beamup.club/%7B%22enableAdultContent%22%3Afalse%2C%22enableSearch%22%3Atrue%2C%22enableCollectionFromMovie%22%3Atrue%2C%22language%22%3A%22en%22%2C%22catalogList%22%3A%5B%22popular%22%2C%22topRated%22%2C%22topRatedByCountry%22%2C%22topRatedByCompany%22%5D%2C%22discoverOnly%22%3A%7B%22popular%22%3Afalse%2C%22newReleases%22%3Afalse%2C%22topRated%22%3Afalse%2C%22topRatedByCountry%22%3Atrue%2C%22topRatedByCompany%22%3Atrue%7D%7D/manifest.json" },
  ];

  const addonTools = {
    ensure() {
      const want = settings.addonTools && currentRoute() === "addons";
      const existing = document.querySelector(".dxe-addon-btn");
      if (!want) {
        if (existing) existing.remove();
        return;
      }
      if (existing && existing.isConnected) return;
      // Sits next to Stremio's own "Add addon" button
      const anchor = document.querySelector('[class*="addons-container"] [class*="add-button-container"]');
      if (!anchor || !anchor.parentElement) return;
      ensureExtrasStyle();
      const b = document.createElement("div");
      b.className = "dxe-addon-btn";
      b.setAttribute("role", "button");
      b.innerHTML = `${ICONS.sort}<span>${esc(t("Order & backup"))}</span>`;
      b.addEventListener("click", () => this.open());
      anchor.insertAdjacentElement("afterend", b);
    },

    async profile() {
      const { getState } = core();
      const ctx = getState ? await getState("ctx") : null;
      return (ctx && ctx.profile) || null;
    },

    async open() {
      const profile = await this.profile().catch(() => null);
      if (!profile || !Array.isArray(profile.addons)) return;
      this.original = profile.addons.slice();
      this.list = profile.addons.slice();
      this.signedIn = !!(profile.auth && profile.auth.key);
      const modal = document.createElement("div");
      modal.className = "dxe-modal";
      modal.innerHTML = `
        <div class="dxe-sheet" role="dialog" aria-label="${esc(t("Addon order & backup"))}">
          <div class="dxe-head"><b>${esc(t("Addon order & backup"))}<small>${esc(t("Drag addons (or use the arrows) to set the order Stremio asks them for streams and shows their catalogs."))}</small></b></div>
          <div class="dxe-list"></div>
          <div class="dxe-foot">
            <button class="dxe-btn" data-act="export">${esc(t("Back up"))}</button>
            <button class="dxe-btn" data-act="import">${esc(t("Restore…"))}</button>
            ${this.lastBackup() ? `<button class="dxe-btn" data-act="undo">${esc(t("Undo last change"))}</button>` : ""}
            ${this.missingPack(profile.addons).length ? `<button class="dxe-btn" data-act="pack">${esc(t("Add Hank Home rows"))}</button>` : ""}
            <span class="dxe-spacer"></span>
            <button class="dxe-btn" data-act="close">${esc(t("Close"))}</button>
            <button class="dxe-btn is-primary" data-act="save" disabled>${esc(t("Save order"))}</button>
            <div class="dxe-msg">${esc(t(this.signedIn ? "Backups include your addon links, which can contain debrid keys: keep the file private." : "Sign in to change the order: it's saved to your account."))}</div>
          </div>
        </div>`;
      for (const type of ["keydown", "keyup", "keypress"]) modal.addEventListener(type, (e) => e.stopPropagation());
      modal.addEventListener("click", (e) => {
        if (e.target === modal) return this.close();
        const act = e.target.closest("[data-act]");
        if (act) this.action(act.dataset.act, act);
      });
      document.body.append(modal);
      this.modal = modal;
      this.render();
    },

    close() {
      if (this.modal) this.modal.remove();
      this.modal = null;
    },

    render() {
      const list = this.modal && this.modal.querySelector(".dxe-list");
      if (!list) return;
      list.innerHTML = this.list.map((a, i) => {
        const m = a.manifest || {};
        let host = "";
        try { host = new URL(a.transportUrl).host; } catch (_) { /* odd URL */ }
        const logo = m.logo && /^https:/.test(m.logo) ? `<img class="dxe-logo" src="${esc(m.logo)}" alt="">` : '<div class="dxe-logo"></div>';
        return `<div class="dxe-row" draggable="true" data-i="${i}">
          <span class="dxe-num">${i + 1}</span>${logo}
          <div class="dxe-name">${esc(m.name || host || t("Addon"))}<span>${esc(host)}</span></div>
          <div class="dxe-move" data-act="up" title="${esc(t("Move up"))}">${ICONS.chevronUp}</div>
          <div class="dxe-move" data-act="down" title="${esc(t("Move down"))}">${ICONS.chevronDown}</div>
        </div>`;
      }).join("");
      list.querySelectorAll("img.dxe-logo").forEach((img) => img.addEventListener("error", () => {
        const blank = document.createElement("div");
        blank.className = "dxe-logo";
        img.replaceWith(blank);
      }, { once: true }));
      this.wireDrag(list);
      const changed = this.list.some((a, i) => a !== this.original[i]);
      this.modal.querySelector('[data-act="save"]').disabled = !changed || !this.signedIn;
    },

    wireDrag(list) {
      let from = null;
      list.querySelectorAll(".dxe-row").forEach((row) => {
        row.addEventListener("dragstart", (e) => {
          from = parseInt(row.dataset.i, 10);
          row.classList.add("is-dragging");
          e.dataTransfer.effectAllowed = "move";
        });
        row.addEventListener("dragend", () => row.classList.remove("is-dragging"));
        row.addEventListener("dragover", (e) => {
          e.preventDefault();
          row.classList.add("is-over");
        });
        row.addEventListener("dragleave", () => row.classList.remove("is-over"));
        row.addEventListener("drop", (e) => {
          e.preventDefault();
          const to = parseInt(row.dataset.i, 10);
          if (from !== null && from !== to) this.move(from, to);
          from = null;
        });
      });
    },

    move(from, to) {
      if (to < 0 || to >= this.list.length) return;
      const [item] = this.list.splice(from, 1);
      this.list.splice(to, 0, item);
      this.render();
    },

    say(text, kind) {
      const msg = this.modal && this.modal.querySelector(".dxe-msg");
      if (!msg) return;
      msg.textContent = text;
      msg.className = "dxe-msg" + (kind ? ` is-${kind}` : "");
    },

    lastBackup() {
      try { return JSON.parse(localStorage.getItem("dxbi.addonBackup") || "null"); } catch (_) { return null; }
    },

    async action(act, el) {
      const row = el.closest(".dxe-row");
      if (act === "up" || act === "down") {
        const i = parseInt(row.dataset.i, 10);
        this.move(i, act === "up" ? i - 1 : i + 1);
      } else if (act === "close") {
        this.close();
      } else if (act === "save") {
        await this.apply(this.list, t("Order saved."));
      } else if (act === "export") {
        this.exportFile();
      } else if (act === "import") {
        this.importFile();
      } else if (act === "pack") {
        el.disabled = true;
        const added = await this.installPack();
        this.say(added === 1 ? t("Added 1 catalog addon: its rows are on Home now.") : added ? t("Added {n} catalog addons: their rows are on Home now.", { n: added }) : t("Couldn't reach those addons right now. Try again in a minute."), added ? "good" : "bad");
        const profile = await this.profile().catch(() => null);
        if (profile) {
          this.original = profile.addons.slice();
          this.list = profile.addons.slice();
          this.render();
        }
      } else if (act === "undo") {
        const backup = this.lastBackup();
        if (backup && Array.isArray(backup.addons)) await this.apply(backup.addons, t("Restored the addons from before your last change."), true);
      }
    },

    missingPack(addons) {
      const have = new Set((addons || []).map((a) => a.transportUrl.split("/")[2]));
      return HOME_PACK.filter((p) => !have.has(p.url.split("/")[2]));
    },

    // Installs through Stremio itself (works signed in or not, and syncs to the account)
    async installPack() {
      const profile = await this.profile().catch(() => null);
      const { dispatch } = core();
      if (!profile || !dispatch) return 0;
      const missing = this.missingPack(profile.addons);
      if (!missing.length) return 0;
      try { localStorage.setItem("dxbi.addonBackup", JSON.stringify({ t: Date.now(), addons: profile.addons })); } catch (_) { /* undo just won't be offered */ }
      const manifests = await Promise.all(missing.map((p) => fetch(p.url, { signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
      let added = 0;
      missing.forEach((p, i) => {
        const manifest = manifests[i];
        if (!manifest || typeof manifest.id !== "string") return;
        dispatch({ action: "Ctx", args: { action: "InstallAddon", args: { manifest, transportUrl: p.url, flags: { official: false, protected: false } } } });
        added++;
      });
      return added;
    },

    // Once, on Home, when the account has none of the Home pack yet
    async offerPack() {
      const launcher = window.StremioEnhancedAPI;
      if (!settings.addonTools || typeof launcher?.showAlert !== "function") return;
      try { if (localStorage.getItem("dxbi.packOffered")) return; } catch (_) { return; }
      const profile = await this.profile().catch(() => null);
      if (!profile || !Array.isArray(profile.addons)) return;
      // Signed out, the starter addons already cover it (asked once signed in instead)
      if (!profile.auth) return;
      const missing = this.missingPack(profile.addons);
      if (missing.length < HOME_PACK.length) {
        try { localStorage.setItem("dxbi.packOffered", "1"); } catch (_) { /* ignore */ }
        return;
      }
      try { localStorage.setItem("dxbi.packOffered", "1"); } catch (_) { /* ignore */ }
      const list = missing.map((p) => "• " + p.name + ": " + t(p.what)).join("\n");
      const choice = await launcher.showAlert("question", t("Set up Home like Hank?"), t("Home's rows come from catalog addons on your Stremio account. Add these free ones (no accounts or keys needed)?\n\n{list}\n\nYou can remove them any time in Addons, or undo from Addons → Order & backup.", { list }), [t("Add them"), t("Not now")]);
      if (choice !== 0) return;
      const added = await this.installPack();
      if (!added) launcher.showAlert("info", "Hank", t("Couldn't reach the catalog addons right now. You can add them later from Addons → Order & backup."), [t("OK")]);
    },

    // Replace the account's addon collection, keeping the previous one so it can be undone
    async apply(addons, done, isUndo) {
      const valid = addons.every((a) => a && typeof a.transportUrl === "string" && a.manifest && typeof a.manifest.id === "string");
      if (!valid || !addons.length) return this.say(t("That list doesn't look like addons, so nothing was changed."), "bad");
      const profile = await this.profile().catch(() => null);
      const authKey = profile && profile.auth && profile.auth.key;
      if (!authKey) return this.say(t("Sign in first: addons are saved to your account."), "bad");
      this.say(t("Saving…"));
      try {
        if (!isUndo) localStorage.setItem("dxbi.addonBackup", JSON.stringify({ t: Date.now(), addons: profile.addons }));
        const r = await fetch("https://api.strem.io/api/addonCollectionSet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "addonCollectionSet", authKey, addons }),
          signal: AbortSignal.timeout(15000),
        });
        const j = await r.json().catch(() => null);
        if (!j || !j.result) throw new Error((j && j.error && (j.error.message || j.error)) || `HTTP ${r.status}`);
        const { dispatch } = core();
        if (dispatch) dispatch({ action: "Ctx", args: { action: "PullAddonsFromAPI" } });
        this.original = addons.slice();
        this.list = addons.slice();
        this.render();
        this.say(done, "good");
      } catch (err) {
        this.say(t("Your account didn't accept the change ({error}). Nothing was changed.", { error: err.message }), "bad");
      }
    },

    exportFile() {
      const data = { app: "Hank", type: "stremio-addons", exported: new Date().toISOString(), addons: this.original };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `stremio-addons-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      this.say(t("Backup saved to your downloads. It includes your addon links (and any keys in them): keep it private."), "good");
    },

    importFile() {
      const input = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json" });
      input.addEventListener("change", async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        let addons = null;
        try {
          const parsed = JSON.parse(await file.text());
          addons = Array.isArray(parsed) ? parsed : parsed.addons;
        } catch (_) { /* handled below */ }
        if (!Array.isArray(addons)) return this.say(t("That file isn't an addon backup."), "bad");
        const ok = await (window.StremioEnhancedAPI?.showAlert?.("question", t("Restore addons"), t("Replace your {current} addons with the {backup} in this backup? You can undo it afterwards.", { current: this.original.length, backup: addons.length }), [t("Restore"), t("Cancel")]) ?? Promise.resolve(0));
        if (ok === 0) await this.apply(addons, addons.length === 1 ? t("Restored 1 addon from the backup.") : t("Restored {n} addons from the backup.", { n: addons.length }));
      });
      input.click();
    },
  };

  // ---- Guided setup: on a new device, a few skippable steps instead of finding everything in
  // Settings (who's watching, Home's catalog addons, debrid, the look). Shown once per device, never
  // on a profile that was already in use, and again from Settings or the profile menu. It's the
  // usual sheet (dxe-modal), so the remote moves through its buttons like any other.
  const guidedSetup = {
    KEY: "dxbi.setupDone",
    el: null,
    list: [],
    at: 0,
    note: "",
    // (read as the plugin loads, before the starter addons mark this device as set up)
    wasUsed: (() => { try { return !!(localStorage.getItem("dxbi.packOffered") || localStorage.getItem("dxbi.starterSetup")); } catch (_) { return true; } })(),

    // Pure: the steps a first run gets, in order (the look always: it's where setup ends)
    steps({ viewers, whoOn, signedIn, packMissing, addonTools, debrid }) {
      return [
        whoOn && viewers > 1 && "who",
        // signed out, the starter addons are already in; signed in, the Home pack offer
        signedIn && addonTools && packMissing && "addons",
        !debrid && "debrid",
        "look",
      ].filter(Boolean);
    },

    // Pure: a profile in use before (titles in the library, or its own addons on the account)
    setUp({ library, signedIn, ownAddons }) {
      return library > 0 || (signedIn && ownAddons > 0);
    },

    remember() {
      try { localStorage.setItem(this.KEY, "1"); } catch (_) { /* shown again next start */ }
    },

    // A while after start (in place of the Home pack offer, which it includes)
    async maybeShow() {
      let done = true;
      try { done = !!localStorage.getItem(this.KEY); } catch (_) { /* no storage: never nag */ }
      const offer = () => (currentRoute() === "board" && !document.querySelector(".dxe-who") ? addonTools.offerPack() : null);
      if (done || this.wasUsed) {
        if (!done) this.remember();
        return offer();
      }
      // after the intro, the viewer picker and anything else that's open
      for (let i = 0; i < 240 && (currentRoute() !== "board" || document.querySelector(".dx-splash, .dxe-who, .dxe-modal")); i++) await new Promise((r) => setTimeout(r, 500));
      if (currentRoute() !== "board" || document.querySelector(".dxe-who, .dxe-modal") || restrict.kidsAge()) return; // next start
      const profile = await addonTools.profile().catch(() => null);
      if (!profile || !Array.isArray(profile.addons)) return;
      const signedIn = !!profile.auth;
      this.remember();
      if (this.setUp({ library: stremioLibrary().length, signedIn, ownAddons: profile.addons.filter((a) => !(a.flags && a.flags.official)).length })) return offer();
      try { localStorage.setItem("dxbi.packOffered", "1"); } catch (_) { /* ignore */ }
      this.open(profile);
    },

    async open(profile) {
      profile = profile || (await addonTools.profile().catch(() => null));
      const addons = (profile && profile.addons) || [];
      this.list = this.steps({
        viewers: viewers.list().list.length,
        whoOn: settings.whoIsWatching,
        signedIn: !!(profile && profile.auth),
        packMissing: addonTools.missingPack(addons).length === HOME_PACK.length,
        addonTools: settings.addonTools,
        debrid: debridAccounts.keys().length > 0,
      });
      this.at = 0;
      this.note = "";
      ensureExtrasStyle();
      this.close();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") this.close();
      });
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-act]");
        if (e.target === el) return this.close();
        if (b) this.action(b.dataset.act, b).catch((err) => log("setup", err));
      });
      document.body.append(el);
      this.el = el;
      // A link or Continue Watching can open the player under it: the setup goes, as any sheet does
      this.leave = () => { if (currentRoute() === "player") this.close(); };
      window.addEventListener("hashchange", this.leave);
      this.render();
    },

    render() {
      if (!this.el) return;
      const step = this.list[this.at];
      const last = this.at === this.list.length - 1;
      const body = {
        who: () => `<p class="dxe-msg">${esc(t("More than one person uses Hank here. Each viewer has their own library, Continue Watching and stats."))}</p>
          <div><button class="dxe-btn is-primary" data-act="who">${esc(t("Choose who's watching"))}</button></div>`,
        addons: () => `<p class="dxe-msg">${esc(t("Home's rows come from catalog addons. Add these free ones (no accounts or keys needed)? You can remove them any time in Addons."))}</p>
          <div class="dxe-msg">${addonTools.missingPack([]).map((p) => `• ${esc(p.name)}: ${esc(t(p.what))}`).join("<br>")}</div>
          <div><button class="dxe-btn is-primary" data-act="pack">${esc(t("Add them"))}</button></div>`,
        // (never a key field here: debrid keys go in Debrid accounts only)
        debrid: () => `<p class="dxe-msg">${esc(t("Have Real-Debrid, TorBox, AllDebrid or Premiumize? Add it in Debrid accounts for faster, cached streams. It's also in your profile menu any time."))}</p>
          <div><button class="dxe-btn is-primary" data-act="debrid">${esc(t("Open Debrid accounts"))}</button></div>`,
        look: () => {
          const accent = SCHEMA.find((o) => o.key === "accent");
          return `<p class="dxe-msg">${esc(t("Pick an accent colour, and arrange Home's rows if you like. Both are in Settings later too."))}</p>
          <div class="dxe-setup-accents">${(accent ? accent.options : []).map((o) => `<button class="dxe-btn${o.value === settings.accent ? " is-on" : ""}" data-act="accent" data-value="${esc(o.value)}" aria-pressed="${o.value === settings.accent}"><i style="background:${esc(ACCENTS[o.value] || "#fff")}"></i>${esc(o.label)}</button>`).join("")}</div>
          <div><button class="dxe-btn" data-act="layout">${esc(t("Customise Home"))}</button></div>`;
        },
      }[step]();
      const title = t({ who: "Who's watching", addons: "Home rows", debrid: "Debrid (optional)", look: "Look and feel" }[step]);
      const was = this.el.contains(document.activeElement) ? document.activeElement : null;
      const place = was && was.dataset.act ? `[data-act="${was.dataset.act}"]${was.dataset.value ? `[data-value="${CSS.escape(was.dataset.value)}"]` : ""}` : null;
      this.el.innerHTML = `<div class="dxe-sheet" role="dialog" aria-label="${esc(t("Set up Hank"))}">
        <div class="dxe-head"><b>${esc(t("Set up Hank: {step}", { step: title }))}<small>${esc(t("Step {n} of {total}. Skip anything: it's all in Settings later.", { n: this.at + 1, total: this.list.length }))}</small></b></div>
        <div class="dxe-setup-body">${body}</div>
        <div class="dxe-foot">
          <button class="dxe-btn" data-act="end">${esc(t(last ? "Close" : "Skip setup"))}</button>
          <span class="dxe-spacer"></span>
          ${this.at ? `<button class="dxe-btn" data-act="back">${esc(t("Back"))}</button>` : ""}
          <button class="dxe-btn${last ? " is-primary" : ""}" data-act="next">${esc(t(last ? "Done" : "Next"))}</button>
          <div class="dxe-msg" role="status">${esc(this.note)}</div>
        </div>
      </div>`;
      ((place && this.el.querySelector(place)) || this.el.querySelector(".dxe-setup-body .is-primary") || this.el.querySelector('[data-act="next"]'))?.focus({ preventScroll: true });
    },

    // Another panel opened from a step goes on top; the remote comes back here when it closes
    over(panel) {
      let seen = false, tries = 0;
      const wait = setInterval(() => {
        if (panel.el && panel.el.isConnected) { seen = true; return; }
        if (!seen && ++tries < 25) return; // (still opening)
        clearInterval(wait);
        this.render();
      }, 400);
    },

    async action(act, b) {
      this.note = "";
      if (act === "end" || (act === "next" && this.at === this.list.length - 1)) return this.close();
      if (act === "next") this.at++;
      else if (act === "back") this.at = Math.max(0, this.at - 1);
      else if (act === "who") { whoIsWatching.open(); this.over(whoIsWatching); }
      else if (act === "debrid") { debridAccounts.open(); this.over(debridAccounts); }
      else if (act === "layout") { homeLayout.open(); this.over(homeLayout); }
      else if (act === "pack") {
        b.disabled = true;
        const added = await addonTools.installPack();
        this.note = added === 1 ? t("Added 1 catalog addon.") : added ? t("Added {n} catalog addons.", { n: added }) : t("Couldn't reach those addons right now. They're in Addons → Order & backup later.");
        if (added) this.at++;
      } else if (act === "accent") {
        settingsSaved({ ...settings, accent: b.dataset.value });
        // (the apps keep the settings themselves; a browser keeps them in localStorage)
        if (API) API.saveSetting("accent", b.dataset.value).catch(() => { /* saved on this device */ });
      }
      this.render();
    },

    close() {
      if (this.leave) window.removeEventListener("hashchange", this.leave);
      this.leave = null;
      this.el?.remove();
      this.el = null;
    },
  };

  // ---- Starter addons: signed out (a new install, the web page, after signing out), dx.bi starts
  // with dx.bi's own addons, in dx.bi's order, so Home has rows and titles have streams before
  // anyone makes an account. Stremio's other defaults for visitors (YouTube, WatchHub, Public Domain
  // Movies) are taken out. It's set up once per signed-out stretch: an addon the visitor removes
  // stays removed. Signing in swaps in the account's own addons (none of these are pushed to it), and
  // signing out again starts over. No keys: Torrentio is the plain, unconfigured one.
  const STARTER_ADDONS = [
    HOME_PACK[2].url, // TMDB Collections
    // (Ratings v3 and Cast Search, on dx.bi's own account too, are left out: both answered 404 in
    // November 2026)
    // Anime Catalogs with top airing too (the Home pack leaves it out)
    "https://1fe84bc728af-stremio-anime-catalogs.baby-beamup.club/%7B%22search%22%3A%22on%22%2C%22myanimelist_top-airing%22%3A%22on%22%2C%22myanimelist_top-series%22%3A%22on%22%2C%22myanimelist_top-movies%22%3A%22on%22%7D/manifest.json",
    "https://torrentio.strem.fun/manifest.json",
    "https://opensubtitles-v3.strem.io/manifest.json", // Stremio's own: kept, moved into place
    HOME_PACK[0].url, // Streaming Catalogs
  ];
  // Kept where they are, wherever that is: Stremio won't let Cinemeta or Local Files be removed or moved
  const STARTER_KEEP_ONLY = new Set(["opensubtitles-v3.strem.io"]); // never installed by Hank, only reordered
  const STARTER_DROP = new Set(["v3-channels.strem.io", "watchhub.strem.io", "caching.stremio.net"]);

  const starterAddons = {
    KEY: "dxbi.starterAddons", // hosts already added (or found) while signed out
    SETUP: "dxbi.starterSetup", // set once the visitor's addons were arranged
    busy: false,
    timer: null,

    host(url) {
      try { return new URL(url).host; } catch (_) { return ""; }
    },

    // Pure: which starter URLs to fetch and add, given the profile's addon URLs and the hosts handled
    plan(starter, have, done) {
      const haveHosts = new Set(have.map((u) => this.host(u)));
      return starter.filter((u) => !STARTER_KEEP_ONLY.has(this.host(u)) && !haveHosts.has(this.host(u)) && !done.includes(this.host(u)));
    },

    // Pure: the first setup. From the profile's addons and the manifests fetched for missing starter
    // addons ({url: manifest}), what to remove and what to install, in order. Starter addons already
    // there are removed and installed again: Stremio puts an installed addon last, so that's how
    // they get into dx.bi's order.
    arrange(addons, fetched) {
      const byHost = new Map(addons.map((a) => [this.host(a.transportUrl), a]));
      const remove = addons.filter((a) => !(a.flags && a.flags.protected) && STARTER_DROP.has(this.host(a.transportUrl)));
      const install = [];
      for (const u of STARTER_ADDONS) {
        const present = byHost.get(this.host(u));
        if (present && !(present.flags && present.flags.protected)) {
          remove.push(present);
          install.push({ manifest: present.manifest, transportUrl: present.transportUrl, flags: present.flags || { official: false, protected: false } });
        } else if (!present && fetched[u]) {
          install.push({ manifest: fetched[u], transportUrl: u, flags: { official: false, protected: false } });
        }
      }
      return { remove, install };
    },

    done() {
      try { const d = JSON.parse(localStorage.getItem(this.KEY) || "[]"); return Array.isArray(d) ? d : []; } catch (_) { return []; }
    },

    remember(hosts) {
      try { localStorage.setItem(this.KEY, JSON.stringify([...new Set([...this.done(), ...hosts])])); } catch (_) { /* tried again next start */ }
    },

    async fetchAll(urls) {
      const manifests = await Promise.all(urls.map((u) => fetch(u, { signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
      const out = {};
      urls.forEach((u, i) => { if (manifests[i] && typeof manifests[i].id === "string") out[u] = manifests[i]; });
      return out;
    },

    // Returns false while Stremio's core isn't ready yet
    async apply() {
      if (this.busy) return true;
      const { getState, dispatch } = core();
      if (!getState || !dispatch) return false;
      const ctx = await getState("ctx").catch(() => null);
      const profile = ctx && ctx.profile;
      if (!profile || !Array.isArray(profile.addons)) return false;
      if (profile.auth) {
        // Signed in: the account's addons are in charge. Forget, so signing out sets them up again.
        try { localStorage.removeItem(this.KEY); localStorage.removeItem(this.SETUP); } catch (_) { /* ignore */ }
        return true;
      }
      let setUp = true;
      try { setUp = !!localStorage.getItem(this.SETUP); } catch (_) { /* no storage: just add */ }
      const have = profile.addons.map((a) => a.transportUrl || "");
      const starterHosts = STARTER_ADDONS.filter((u) => !STARTER_KEEP_ONLY.has(this.host(u))).map((u) => this.host(u));
      const already = starterHosts.filter((h) => have.some((u) => this.host(u) === h));
      if (already.length) this.remember(already);
      const todo = this.plan(STARTER_ADDONS, have, this.done());
      if (setUp && !todo.length) return true;
      this.busy = true;
      try {
        const fetched = await this.fetchAll(todo);
        const addons = (await getState("ctx").catch(() => null))?.profile?.addons || profile.addons;
        const uninstall = (a) => dispatch({ action: "Ctx", args: { action: "UninstallAddon", args: a } });
        const install = (x) => dispatch({ action: "Ctx", args: { action: "InstallAddon", args: x } });
        let added = Object.keys(fetched);
        if (!setUp) {
          const { remove, install: list } = this.arrange(addons, fetched);
          for (const a of remove) await uninstall(a);
          for (const x of list) await install(x);
          try { localStorage.setItem(this.SETUP, "1"); } catch (_) { /* arranged again next start */ }
          log(`starter addons arranged: ${list.map((x) => this.host(x.transportUrl)).join(", ")}`);
        } else {
          for (const u of todo) if (fetched[u]) await install({ manifest: fetched[u], transportUrl: u, flags: { official: false, protected: false } });
        }
        added = added.map((u) => this.host(u));
        if (added.length) this.remember(added);
      } finally {
        this.busy = false;
      }
      return true;
    },

    start() {
      let tries = 0;
      const attempt = () => this.apply().then((ready) => {
        if (!ready && ++tries < 20) setTimeout(attempt, 1500);
      }).catch(() => { /* next check */ });
      setTimeout(attempt, 1500);
      // Signing out happens without a reload: check again now and then
      if (!this.timer) this.timer = setInterval(() => { this.apply().catch(() => { /* next check */ }); }, 60000);
    },
  };

