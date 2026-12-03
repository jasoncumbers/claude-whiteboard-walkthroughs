// Whiteboard walkthrough engine. One large hand-drawn board seen through a 1920x1080 camera: each click draws the next
// piece or flies the camera to the next zone. Zoom, pan and live markup (pen, marker, text, eraser) are built in.
//
// You never edit this file. A board page (index.html beside it) loads rough.js, cast.js and this file, then calls:
//
//   Whiteboard({
//     title: 'How a website loads',           // the aria label
//     cols: 4, rows: 2,                        // how many 1920x1080 zones the board holds
//     frames: ({ Z, X, Y }) => ({ intro: Z(0, 0), ... }),   // named camera frames
//     build(b) { const { step, zone, T, Rr } = b; ... },   // the storyboard: every step() is one click
//   });
//
// Colors and fonts come from CSS variables on :root in the board page (see the template), so restyling never
// touches this file. See SKILL.md for the storyboard API.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const ZW = 1920, ZH = 1080, GAPX = 240, GAPY = 240;
  const X = c => GAPX + (ZW + GAPX) * c, Y = r => GAPY + (ZH + GAPY) * r;
  const Z = (c, r) => ({ x: X(c), y: Y(r), w: ZW, h: ZH, zones: [c + ',' + r] });
  const PALETTE = ['yellow', 'green', 'purple', 'orange', 'pink', 'blue'];

  const BASE_CSS = `
html, body { height: 100%; }
body { margin: 0; background: var(--paper, #14161a); color: var(--ink, #f4f4f0); overflow: hidden; font-family: var(--hand, cursive); }
.stage { position: absolute; left: 50%; top: 50%; width: 1920px; height: 1080px; transform: translate(-50%, -50%) scale(var(--k, .5)); background: var(--paper, #14161a); overflow: visible; cursor: pointer; touch-action: none; }
#world { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
#world.moving { transition: transform 1.3s cubic-bezier(.65, 0, .35, 1); }
#w { display: block; overflow: visible; }
#w [data-at] { opacity: 0; transition: opacity .35s ease; }
#w [data-at].on { opacity: 1; transition-delay: var(--d, 0s); }
#w .t { transform: translateY(14px); transition: opacity .35s ease, transform .55s cubic-bezier(.34, 1.56, .64, 1); }
#w .t.on { transform: none; }
#w .dr { transition: opacity .01s linear; }
#w .dr path.s { stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset .75s ease; }
#w .dr.on path.s { stroke-dashoffset: 0; transition-delay: var(--d, 0s); }
#w .dr.on .hd path.s { transition-delay: calc(var(--d, 0s) + .55s); }
#w .dr path.f { opacity: 0; transition: opacity .45s ease; }
#w .dr.on path.f { opacity: 1; transition-delay: calc(var(--d, 0s) + .3s); }
#w .pop { transform: scale(.15); transform-box: fill-box; transform-origin: center; transition: opacity .3s ease, transform .6s cubic-bezier(.34, 1.56, .64, 1); }
#w .pop.on { transform: none; }
#w .fly { transform: translateX(-170px) rotate(-5deg); transform-box: fill-box; transform-origin: center; transition: opacity .35s ease, transform .75s cubic-bezier(.34, 1.4, .64, 1); }
#w .fly.on { transform: none; }
#w .bob.on .bb { animation: wb-bob 1.4s ease-in-out infinite; transform-box: fill-box; }
#w .bob.on:nth-of-type(2n) .bb { animation-delay: -.5s; }
#w .bob.on:nth-of-type(3n) .bb { animation-delay: -.9s; }
@keyframes wb-bob { 50% { transform: translateY(-12px); } }
#w .dimmed { opacity: .22 !important; filter: grayscale(1); transition: opacity .6s ease, filter .6s ease; }
#w .off, #w .dimmed.off { opacity: 0 !important; transition: opacity .45s ease !important; }
@media (prefers-reduced-motion: reduce) { #w .bb { animation: none !important; } #world.moving { transition-duration: .01s; } }
.ui { position: fixed; right: 18px; bottom: 16px; display: flex; gap: 10px; align-items: center; font: 400 15px/1 var(--ui, system-ui, sans-serif); color: var(--muted, #9aa1ab); z-index: 5; transition: opacity .3s; }
.ui.hide, .tools.hide { opacity: 0; pointer-events: none; }
.ui button, .tools button { font: 600 14px/1 var(--ui, system-ui, sans-serif); border: 2px solid var(--pen, #9cc4ff); border-radius: 999px; padding: 8px 14px; cursor: pointer; background: var(--card, #1f2329); color: var(--ink, #f4f4f0); }
.ui button.next, .tools button[aria-pressed="true"] { background: var(--pen, #9cc4ff); color: var(--paper, #14161a); }
.ui button:focus-visible, .tools button:focus-visible { outline: 3px solid var(--muted, #9aa1ab); outline-offset: 2px; }
.tools { position: fixed; left: 18px; bottom: 16px; display: flex; gap: 8px; align-items: center; z-index: 5; transition: opacity .3s; }
.tools kbd { font: 400 12px/1 var(--ui, system-ui, sans-serif); opacity: .7; margin-left: 3px; }
.tools .sw { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--ink, #f4f4f0); padding: 0; }
.tools .sw[aria-pressed="true"] { outline: 3px solid var(--pen, #9cc4ff); outline-offset: 2px; }
.tools .sep { width: 2px; height: 26px; background: var(--muted, #9aa1ab); opacity: .4; }
.typer { position: fixed; z-index: 6; border: 0; outline: 2px dashed var(--muted, #9aa1ab); background: rgba(0, 0, 0, .35); font-family: var(--hand, cursive); font-weight: 700; padding: 0 4px; min-width: 40px; }
.loading { position: absolute; inset: 0; display: grid; place-items: center; font: 400 40px var(--hand, cursive); color: var(--muted, #9aa1ab); padding: 40px; text-align: center; white-space: pre-wrap; }
.loading.error { color: var(--alert, #ff6b6b); font: 400 26px/1.4 var(--ui, system-ui, sans-serif); }
`;

  const MARKUP = `
<div class="stage" id="stage">
  <div class="loading" id="loading">getting the whiteboard ready…</div>
  <div id="world"><svg id="w" xmlns="http://www.w3.org/2000/svg" role="img"></svg></div>
</div>
<div class="tools" id="tools" aria-label="Markup tools">
  <button type="button" data-tool="present" aria-pressed="true">Present<kbd>V</kbd></button>
  <button type="button" data-tool="pen" aria-pressed="false">Pen<kbd>P</kbd></button>
  <button type="button" data-tool="marker" aria-pressed="false">Marker<kbd>M</kbd></button>
  <button type="button" data-tool="text" aria-pressed="false">Text<kbd>T</kbd></button>
  <button type="button" data-tool="eraser" aria-pressed="false">Eraser<kbd>E</kbd></button>
  <span class="sep"></span>
  <button type="button" class="sw" data-c="0" aria-label="Color 1"></button>
  <button type="button" class="sw" data-c="1" aria-label="Color 2"></button>
  <button type="button" class="sw" data-c="2" aria-label="Color 3"></button>
  <button type="button" class="sw" data-c="3" aria-label="Color 4"></button>
  <span class="sep"></span>
  <button type="button" id="undo">Undo<kbd>⌘Z</kbd></button>
  <button type="button" id="clear">Clear<kbd>X</kbd></button>
</div>
<div class="ui" id="ui">
  <span>→ / space / click · pinch or ⌘-scroll zooms · drag pans · 0 resets · H hides · F fullscreen</span>
  <button id="prev" type="button">Back</button>
  <span id="num">1</span>
  <button id="next" class="next" type="button">Next</button>
</div>`;

  window.Whiteboard = function (board) {
    const style = document.createElement('style');
    style.textContent = BASE_CSS;
    document.head.prepend(style);   // first, so the page's own :root variables and rules win
    const mount = () => { document.body.insertAdjacentHTML('afterbegin', MARKUP); boot(board); };
    if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
  };

  // The keep-clear box: a part of the 1920x1080 frame where nothing should be drawn, e.g. where your webcam overlay
  // sits. Set it in the page with <meta name="keep-clear" content="x0,y0,x1,y1">; empty or missing = none.
  function keepClear() {
    const m = document.querySelector('meta[name="keep-clear"]');
    const v = m && m.getAttribute('content').split(',').map(s => +s.trim());
    return v && v.length === 4 && v.every(n => isFinite(n)) && v[2] > v[0] && v[3] > v[1] ? v : null;
  }

  function boot(board) {
    const cols = board.cols || 5, rows = board.rows || 3;
    const WW = X(cols - 1) + ZW + GAPX, WH = Y(rows - 1) + ZH + GAPY;
    const svg = document.getElementById('w');
    const world = document.getElementById('world');
    const stage = document.getElementById('stage');
    const loading = document.getElementById('loading');
    svg.setAttribute('width', WW); svg.setAttribute('height', WH); svg.setAttribute('viewBox', `0 0 ${WW} ${WH}`);
    svg.setAttribute('aria-label', (board.title || 'Whiteboard') + ' walkthrough');
    const fail = msg => { loading.classList.add('error'); loading.textContent = msg; console.error('[whiteboard] ' + msg); };

    // ---- colors and fonts, read from the page's CSS variables ----
    const css = getComputedStyle(document.documentElement);
    const v = (n, d) => css.getPropertyValue(n).trim() || d;
    const C = {
      paper: v('--paper', '#14161a'), ink: v('--ink', '#f4f4f0'), pen: v('--pen', '#9cc4ff'),
      muted: v('--muted', '#9aa1ab'), alert: v('--alert', '#ff6b6b'), card: v('--card', '#1f2329'),
    };
    const DEF = { yellow: ['#4a3f1a', '#f2c94c'], green: ['#1d4433', '#6fcf97'], purple: ['#342b5a', '#b39dff'],
      orange: ['#4d2f1f', '#f2994a'], pink: ['#4d2232', '#f28aa0'], blue: ['#1c3a4a', '#6ec1e4'] };
    const P = {};
    PALETTE.forEach(k => { P[k] = [v(`--${k}`, DEF[k][0]), v(`--${k}-line`, DEF[k][1])]; });
    const FONT = { hand: v('--hand', 'cursive'), badge: v('--badge', 'system-ui, sans-serif') };
    const INK = C.ink, PEN = C.pen, ALERT = C.alert;

    const F = Object.assign({ all: { x: GAPX, y: GAPY, w: WW - 2 * GAPX, h: WH - 2 * GAPY, safe: 1, map: 1, zones: '*' } },
      board.frames ? board.frames({ Z, X, Y }) : {});

    // ---- storyboard state ----
    let OX = 0, OY = 0, STEP = -1, D = 0, seed = 11, CURZ = null, CURG = null, rc;
    const CAM = [], FX = [];
    const zone = (c, r) => { OX = X(c); OY = Y(r); CURZ = c + ',' + r; CURG = null; };
    const abs = () => { OX = 0; OY = 0; CURZ = null; CURG = null; };
    // group('A'): the items that follow are one cluster, one idea a phone camera frames whole (render.cjs --phone and
    // check.cjs --phone gather only a cluster's own earlier items). Live mode ignores it.
    const group = g => { CURG = g; };
    const tag = (el, zs) => { el.dataset.z = zs.join('|'); return el; };
    function step(frame) {
      if (typeof frame === 'string') {
        if (!F[frame]) throw new Error(`step('${frame}'): no frame named ${frame} (frames: ${Object.keys(F).join(', ')})`);
        frame = F[frame];
      }
      STEP++;
      const prev = CAM[STEP - 1];
      CAM[STEP] = frame || prev;
      if (!CAM[STEP]) throw new Error('the first step() needs a frame: step(F.intro) or step(\'intro\')');
      D = (frame && prev && frame !== prev) ? 1.2 : 0;
    }
    const wait = t => { D += t; };
    const delay = t => { D = t; };
    function E(tagName, attrs) { const e = document.createElementNS(NS, tagName); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
    function put(el, cls) {
      el.dataset.at = STEP;
      if (CURZ) el.dataset.z = CURZ;
      if (CURG) el.dataset.g = CURG;
      el.style.setProperty('--d', D.toFixed(2) + 's');
      if (cls) cls.split(' ').filter(Boolean).forEach(c => el.classList.add(c));
      svg.appendChild(el);
      return el;
    }
    const fx = (el, cls) => { FX.push({ el, at: STEP, cls }); return el; };
    // A mark (line, path, arrow, scribble circle, check, cross) may sit over other items (a strike-through, an X over a
    // drawing, an underline): check.cjs's overlap test skips marks and flags words that run into anything else.
    const mark = el => { el.dataset.k = 'mark'; return el; };
    const at = (x, y) => [OX + x, OY + y];

    function R0(o) {
      const base = { roughness: 1.1, bowing: 1.1, stroke: INK, strokeWidth: 3, seed: seed++ };
      for (const k in o) if (o[k] !== undefined) base[k] = o[k];
      return base;
    }
    function prep(g, draw) {
      g.querySelectorAll('path').forEach(p => {
        const f = p.style.fill || p.getAttribute('fill');
        const s = p.style.stroke || p.getAttribute('stroke');
        if (f && f !== 'none' && (!s || s === 'none')) p.classList.add('f');
        else if (draw) { p.setAttribute('pathLength', '1'); p.classList.add('s'); }
      });
      if (draw) g.classList.add('dr');
      return g;
    }
    const fillOf = f => (f === 'white' || f === 'card') ? C.card : (P[f] ? P[f][0] : f);

    // ---- drawing helpers (coordinates relative to the current zone) ----
    function T(x, y, str, o = {}) {
      const g = E('g', {});
      const size = o.size || 44;
      const t = E('text', {
        x: OX + x, y: OY + y, 'font-family': o.fam || FONT.hand, 'font-size': size,
        'font-weight': o.w || 400, fill: o.fill || INK, 'text-anchor': o.anchor || 'start',
      });
      if (o.fam === FONT.badge) t.setAttribute('data-badge', '1');
      String(str).split('\n').forEach((ln, i) => {
        const ts = E('tspan', { x: OX + x, dy: i ? (o.lh || 1.25) * size : 0 });
        ts.textContent = ln;
        t.appendChild(ts);
      });
      if (o.rot) t.setAttribute('transform', `rotate(${o.rot} ${OX + x} ${OY + y})`);
      if (o.count) t.dataset.count = o.count;
      g.appendChild(t);
      return put(g, 't ' + (o.cls || ''));
    }
    const width = g => g.querySelector('text').getComputedTextLength();
    function Rr(x, y, w, h, o = {}) {
      const g = rc.rectangle(OX + x, OY + y, w, h, R0({
        fill: o.fill ? fillOf(o.fill) : undefined, fillStyle: o.fill ? 'solid' : undefined, stroke: o.stroke || INK,
        strokeWidth: o.sw || 3, strokeLineDash: o.dash, roughness: o.rough,
      }));
      return put(prep(g, !o.dash), o.cls);
    }
    function Ln(x1, y1, x2, y2, o = {}) {
      const g = rc.line(OX + x1, OY + y1, OX + x2, OY + y2, R0({ stroke: o.stroke || PEN, strokeWidth: o.sw || 3, roughness: o.rough ?? 1 }));
      return mark(put(prep(g, true), o.cls));
    }
    function Path(pts, o = {}) {
      const g = rc.linearPath(pts.map(([x, y]) => [OX + x, OY + y]), R0({ stroke: o.stroke || PEN, strokeWidth: o.sw || 3, roughness: o.rough ?? 1, strokeLineDash: o.dash }));
      return mark(put(prep(g, !o.dash), o.cls));
    }
    function Ar(pts, o = {}) {
      pts = pts.map(([x, y]) => [OX + x, OY + y]);
      const col = o.stroke || PEN, sw = o.sw || 3.5;
      const g = E('g', {});
      g.appendChild(rc.linearPath(pts, R0({ stroke: col, strokeWidth: sw, roughness: .8, strokeLineDash: o.dash })));
      const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1];
      const a = Math.atan2(y2 - y1, x2 - x1), L = o.head || 24, th = .48;
      const hd = E('g', { class: 'hd' });
      hd.appendChild(rc.linearPath([[x2 - L * Math.cos(a - th), y2 - L * Math.sin(a - th)], [x2, y2], [x2 - L * Math.cos(a + th), y2 - L * Math.sin(a + th)]], R0({ stroke: col, strokeWidth: sw, roughness: .5 })));
      g.appendChild(hd);
      return mark(put(prep(g, !o.dash), o.cls));
    }
    function Ell(cx, cy, w, h, o = {}) {
      const g = rc.ellipse(OX + cx, OY + cy, w, h, R0({ stroke: o.stroke || ALERT, strokeWidth: o.sw || 4, roughness: o.rough ?? 1.8, fill: o.fill ? fillOf(o.fill) : undefined, fillStyle: o.fill ? 'solid' : undefined }));
      const el = put(prep(g, true), o.cls);
      return o.fill ? el : mark(el);   // a scribble circle is a mark; a filled ellipse is a drawing
    }
    function Ck(x, y, s, o = {}) {
      const g = rc.linearPath([[OX + x - .5 * s, OY + y], [OX + x - .12 * s, OY + y + .4 * s], [OX + x + .55 * s, OY + y - .5 * s]], R0({ stroke: o.stroke || P.green[1], strokeWidth: o.sw || 6, roughness: .7 }));
      return mark(put(prep(g, true), o.cls));
    }
    function Xx(x, y, s, o = {}) {
      const g = E('g', {});
      g.appendChild(rc.line(OX + x - s / 2, OY + y - s / 2, OX + x + s / 2, OY + y + s / 2, R0({ stroke: o.stroke || ALERT, strokeWidth: o.sw || 6, roughness: .7 })));
      g.appendChild(rc.line(OX + x + s / 2, OY + y - s / 2, OX + x - s / 2, OY + y + s / 2, R0({ stroke: o.stroke || ALERT, strokeWidth: o.sw || 6, roughness: .7 })));
      return mark(put(prep(g, true), o.cls));
    }
    function Bd(cx, cy, r, fill, o = {}) {
      cx += OX; cy += OY;
      const outer = E('g', {}), g = E('g', { class: 'bb' });
      g.appendChild(prep(rc.circle(cx, cy, 2 * r, R0({ fill: fillOf(fill || 'blue'), fillStyle: 'solid', strokeWidth: Math.max(2.5, r * .05), roughness: .9 })), false));
      const ey = cy - (o.angry ? .02 : .08) * r, ex = .3 * r, er = Math.max(4, .1 * r), sw = Math.max(3, .08 * r);
      g.appendChild(E('circle', { cx: cx - ex, cy: ey, r: er, fill: INK }));
      g.appendChild(E('circle', { cx: cx + ex, cy: ey, r: er, fill: INK }));
      const line = d => g.appendChild(E('path', { d, stroke: INK, 'stroke-width': sw, 'stroke-linecap': 'round', fill: 'none' }));
      if (o.angry) {
        line(`M${cx - .52 * r} ${cy - .42 * r} L${cx - .14 * r} ${cy - .22 * r} M${cx + .52 * r} ${cy - .42 * r} L${cx + .14 * r} ${cy - .22 * r}`);
        line(`M${cx - .3 * r} ${cy + .44 * r} Q${cx} ${cy + .22 * r} ${cx + .3 * r} ${cy + .44 * r}`);
      } else {
        line(`M${cx - .32 * r} ${cy + .22 * r} Q${cx} ${cy + .52 * r} ${cx + .32 * r} ${cy + .22 * r}`);
      }
      outer.appendChild(g);
      return put(outer, 'pop ' + (o.bob ? 'bob ' : '') + (o.cls || ''));
    }
    // An image (your logo, a screenshot) from a file beside the page. Checks treat images as decoration.
    function Img(x, y, w, h, href, o = {}) {
      const el = E('image', { x: OX + x, y: OY + y, width: w, height: h, href, preserveAspectRatio: 'xMidYMid meet' });
      return put(el, o.cls ?? 'pop');
    }
    function Title(num, text, pal) {
      pal = pal || P.blue;
      let tx = 120;
      if (num) {
        const b = rc.circle(OX + 170, OY + 150, 96, R0({ fill: pal[0], fillStyle: 'solid', stroke: pal[1], strokeWidth: 3, roughness: .9 }));
        put(prep(b, false), 'pop');
        T(170, 166, num, { size: 44, w: 800, fam: FONT.badge, anchor: 'middle', cls: '' });
        tx = 240;
      }
      const tg = T(tx, 178, text, { size: 72, w: 700 });
      wait(.3);
      Ln(tx - 4, 208, tx + width(tg) + 6, 204, { stroke: pal[1], sw: 7, rough: 1.4 });
      wait(-.3);
      return tg;
    }

    // ---- camera + stepping ----
    const KC = keepClear();
    const cam = { s: 1, tx: 0, ty: 0 };
    const applyCam = () => { world.style.transform = `translate(${cam.tx}px, ${cam.ty}px) scale(${cam.s})`; };
    function camTo(f) {
      let s, tx, ty;
      if (f.safe) {   // fit into the frame with a margin, left of the keep-clear box when there is one
        const x0 = 40, y0 = 40, x1 = KC ? Math.max(400, KC[0] - 40) : 1880, y1 = 1040, aw = x1 - x0, ah = y1 - y0;
        s = Math.min(aw / f.w, ah / f.h); tx = x0 + (aw - f.w * s) / 2 - f.x * s; ty = y0 + (ah - f.h * s) / 2 - f.y * s;
      } else { s = Math.min(1920 / f.w, 1080 / f.h); tx = (1920 - f.w * s) / 2 - f.x * s; ty = (1080 - f.h * s) / 2 - f.y * s; }
      Object.assign(cam, { s, tx, ty }); applyCam();
    }
    function countUp(t, d) {
      const to = +t.dataset.count;
      const ts = t.querySelector('tspan') || t;
      ts.textContent = '0';
      setTimeout(() => {
        const t0 = performance.now();
        const tick = now => {
          const p = Math.min(1, (now - t0) / 1300), e = 1 - Math.pow(1 - p, 3);
          ts.textContent = Math.round(to * e).toLocaleString('en-US');
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, d * 1000);
    }
    let k = 0, all = [], zoned = [], shown = null, zoneTimer = null;
    function showZones(zs) {
      shown = zs;
      const set = zs === '*' ? null : new Set(zs);
      zoned.forEach(el => el.classList.toggle('off', !!set && !el.dataset.z.split('|').every(z => set.has(z))));
    }
    function go(n, instant) {
      k = Math.max(0, Math.min(CAM.length - 1, n));
      if (instant) world.classList.remove('moving'); else world.classList.add('moving');
      camTo(CAM[k]);
      document.documentElement.toggleAttribute('data-map', !!CAM[k].map);   // a map moment: words too small to teach with
      all.forEach(el => {
        const on = +el.dataset.at <= k;
        if (on && !el.classList.contains('on')) {
          el.classList.add('on');
          el.querySelectorAll('[data-count]').forEach(t => countUp(t, parseFloat(el.style.getPropertyValue('--d')) || 0));
        } else if (!on && el.classList.contains('on')) {
          el.classList.remove('on');
          el.querySelectorAll('[data-count]').forEach(t => { (t.querySelector('tspan') || t).textContent = '0'; });
        }
      });
      FX.forEach(({ el, at: a, cls }) => el.classList.toggle(cls, k >= a));
      const was = shown, now = CAM[k].zones || '*';
      showZones(instant || was === now ? now : (was === '*' || now === '*' ? '*' : [...new Set([...was, ...now])]));
      clearTimeout(zoneTimer);
      if (!instant && was !== now) zoneTimer = setTimeout(() => showZones(now), 1400);
      document.getElementById('num').textContent = `${k + 1} / ${CAM.length}`;
      try { history.replaceState(null, '', '#s' + (k + 1)); } catch (e) {}
    }
    function stagePoint(e) { const r = stage.getBoundingClientRect(), kk = r.width / 1920; return [(e.clientX - r.left) / kk, (e.clientY - r.top) / kk, kk]; }
    function zoomAt(px, py, f) {
      const ns = Math.max(.05, Math.min(8, cam.s * f));
      const wx = (px - cam.tx) / cam.s, wy = (py - cam.ty) / cam.s;
      cam.s = ns; cam.tx = px - wx * ns; cam.ty = py - wy * ns;
      world.classList.remove('moving'); applyCam();
    }
    function pan(dx, dy) { cam.tx += dx; cam.ty += dy; world.classList.remove('moving'); applyCam(); }
    addEventListener('wheel', e => {
      e.preventDefault();
      const [px, py, kk] = stagePoint(e);
      if (e.ctrlKey || e.metaKey) zoomAt(px, py, Math.exp(-e.deltaY * .01));
      else pan(-e.deltaX / kk, -e.deltaY / kk);
    }, { passive: false });
    let g0 = 1;   // Safari's pinch sends gesture events, not ctrl+wheel
    addEventListener('gesturestart', e => { e.preventDefault(); g0 = 1; });
    addEventListener('gesturechange', e => { e.preventDefault(); const [px, py] = stagePoint(e); zoomAt(px, py, e.scale / g0); g0 = e.scale; });
    let drag = null, dragged = false;
    stage.addEventListener('pointerdown', e => {
      if (tool !== 'present') { e.preventDefault(); toolDown(e); return; }
      drag = [e.clientX, e.clientY]; dragged = false;
    });
    addEventListener('pointermove', e => { if (tool !== 'present') toolMove(e); });
    addEventListener('pointerup', e => { if (tool !== 'present') toolUp(e); });

    // ---- markup: pen, marker, text, eraser (drawn in board coordinates, so marks stick when zooming) ----
    const PAL = { pen: [PEN, ALERT, INK, P.green[1]], marker: [P.yellow[1], P.pink[1], P.green[1], P.purple[1]] };
    let tool = 'present', ci = 0, cur = null, inkLayer = null, typer = null;
    const undoStack = [];
    const worldPt = e => { const [px, py] = stagePoint(e); return [(px - cam.tx) / cam.s, (py - cam.ty) / cam.s]; };
    const colorFor = t => (t === 'marker' ? PAL.marker : PAL.pen)[ci];
    function smooth(pts) {
      if (pts.length < 3) return `M${pts[0][0]} ${pts[0][1]} L${pts[pts.length - 1][0]} ${pts[pts.length - 1][1]}`;
      let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
        d += ` Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
      }
      return d;
    }
    function setTool(t) {
      commitText();
      tool = t;
      document.querySelectorAll('.tools [data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
      stage.style.cursor = { present: 'pointer', pen: 'crosshair', marker: 'crosshair', text: 'text', eraser: 'cell' }[t];
      paintSwatches();
    }
    function paintSwatches() {
      const pal = tool === 'marker' ? PAL.marker : PAL.pen;
      document.querySelectorAll('.tools .sw').forEach(b => { b.style.background = pal[+b.dataset.c]; b.setAttribute('aria-pressed', String(+b.dataset.c === ci)); });
    }
    function eraseAt(e) {
      const [wx, wy] = worldPt(e), r = 18 / cam.s;
      [...inkLayer.children].forEach(el => {
        let hit = false;
        if (el._pts) hit = el._pts.some(([x, y]) => Math.hypot(x - wx, y - wy) < r + (+el.getAttribute('stroke-width') || 0) / 2);
        else { const b = el.getBBox(); hit = wx > b.x - r && wx < b.x + b.width + r && wy > b.y - r && wy < b.y + b.height + r; }
        if (hit) el.remove();
      });
    }
    function toolDown(e) {
      if (tool === 'eraser') { cur = 'erasing'; eraseAt(e); return; }
      if (tool === 'text') { openTyper(e); return; }
      const p = worldPt(e);
      const path = E('path', {
        d: smooth([p, p]), fill: 'none', stroke: colorFor(tool), 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        'stroke-width': (tool === 'marker' ? 28 : 5) / cam.s,
      });
      if (tool === 'marker') path.setAttribute('opacity', '.45');
      path._pts = [p];
      inkLayer.appendChild(path);
      cur = path;
    }
    function toolMove(e) {
      if (!cur) return;
      if (cur === 'erasing') { eraseAt(e); return; }
      const p = worldPt(e), last = cur._pts[cur._pts.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.5 / cam.s) return;
      cur._pts.push(p);
      cur.setAttribute('d', smooth(cur._pts));
    }
    function toolUp() {
      if (cur && cur !== 'erasing') undoStack.push(cur);
      cur = null;
    }
    function openTyper(e) {
      commitText();
      const kk = stage.getBoundingClientRect().width / 1920, size = 44;
      const [wx, wy] = worldPt(e);
      typer = document.createElement('input');
      typer.className = 'typer';
      typer.setAttribute('aria-label', 'Type a note on the board');
      Object.assign(typer.style, { left: e.clientX + 'px', top: (e.clientY - size * kk * .75) + 'px', fontSize: size * kk + 'px', color: colorFor('text') });
      typer._at = [wx, wy]; typer._size = size / cam.s; typer._color = colorFor('text');
      document.body.appendChild(typer);
      setTimeout(() => typer && typer.focus(), 0);
      typer.addEventListener('keydown', ev => {
        ev.stopPropagation();
        if (ev.key === 'Enter') commitText();
        if (ev.key === 'Escape') { typer.remove(); typer = null; }
      });
      typer.addEventListener('blur', () => setTimeout(commitText, 0));
    }
    function commitText() {
      if (!typer) return;
      const t = typer; typer = null;
      const val = t.value.trim();
      t.remove();
      if (!val) return;
      const el = E('text', { x: t._at[0], y: t._at[1] + t._size * .3, fill: t._color, 'font-family': FONT.hand, 'font-weight': 700, 'font-size': t._size });
      el.textContent = val;
      inkLayer.appendChild(el);
      undoStack.push(el);
    }
    function undo() { const el = undoStack.pop(); if (el) el.remove(); }
    function clearInk() { commitText(); inkLayer.replaceChildren(); undoStack.length = 0; }
    addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
      if (!dragged && Math.hypot(dx, dy) < 6) return;
      dragged = true; const kk = stage.getBoundingClientRect().width / 1920;
      pan(dx / kk, dy / kk); drag = [e.clientX, e.clientY];
    });
    addEventListener('pointerup', () => { drag = null; });
    const next = () => { if (k < CAM.length - 1) go(k + 1); };
    const prev = () => { if (k > 0) go(k - 1); };

    function fit() { stage.style.setProperty('--k', Math.min(innerWidth / 1920, innerHeight / 1080)); }
    addEventListener('resize', fit); fit();

    function start() {
      rc = rough.svg(svg);
      const cast = window.CAST ? window.CAST({ rc: () => rc, put, prep, R0, E, P, INK, CARD: C.card, fillOf, off: () => [OX, OY], wait }) : null;
      const needCast = name => () => { throw new Error(`${name}() needs cast.js beside the page`); };
      const api = {
        step, zone, abs, group, wait, delay, tag, fx, mark, at, E, put, prep, R0, rc: () => rc,
        T, width, Rr, Ln, Path, Ar, Ell, Ck, Xx, Bd, Img, Title,
        Doodle: cast ? cast.Doodle : needCast('Doodle'), Fig: cast ? cast.Fig : needCast('Fig'), Bot: cast ? cast.Bot : needCast('Bot'),
        F, P, C, FONT, X, Y, Z,
      };
      try { board.build(api); }
      catch (e) { return fail('The storyboard stopped: ' + (e && e.message || e)); }
      if (!CAM.length) return fail('The storyboard has no steps: call step(F.someFrame) in build().');
      all = [...svg.querySelectorAll('[data-at]')];
      zoned = all.filter(el => el.dataset.z);
      loading.remove();
      const m = /^#s(\d+)$/.exec(location.hash);
      const first = m ? +m[1] - 1 : 0;
      go(first, true);
      if (first === 0) { all.forEach(el => el.classList.remove('on')); requestAnimationFrame(() => requestAnimationFrame(() => go(0, true))); }
      inkLayer = E('g', { id: 'ink' });
      svg.appendChild(inkLayer);
      paintSwatches();
      document.querySelectorAll('.tools [data-tool]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); setTool(b.dataset.tool); }));
      document.querySelectorAll('.tools .sw').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); ci = +b.dataset.c; if (tool === 'present' || tool === 'eraser') setTool('pen'); paintSwatches(); }));
      document.getElementById('undo').addEventListener('click', e => { e.stopPropagation(); undo(); });
      document.getElementById('clear').addEventListener('click', e => { e.stopPropagation(); clearInk(); });
      stage.addEventListener('click', () => { if (tool !== 'present') return; if (dragged) { dragged = false; return; } next(); });
      document.getElementById('next').addEventListener('click', e => { e.stopPropagation(); next(); });
      document.getElementById('prev').addEventListener('click', e => { e.stopPropagation(); prev(); });
      addEventListener('keydown', e => {
        if (e.target && e.target.tagName === 'INPUT') return;
        const key = e.key.toLowerCase();
        if ((e.metaKey || e.ctrlKey) && key === 'z') { e.preventDefault(); undo(); return; }
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (key === 'v') { setTool('present'); return; }
        if (key === 'p') { setTool('pen'); return; }
        if (key === 'm') { setTool('marker'); return; }
        if (key === 't') { setTool('text'); return; }
        if (key === 'e') { setTool('eraser'); return; }
        if (key === 'x') { clearInk(); return; }
        if (tool !== 'present' && ['1', '2', '3', '4'].includes(e.key)) { ci = +e.key - 1; paintSwatches(); return; }
        if (e.key === 'Escape' && tool !== 'present') { setTool('present'); return; }
        if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); next(); }
        else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); prev(); }
        else if (e.key === 'Home') go(0);
        else if (e.key === 'End') go(CAM.length - 1);
        else if (e.key === '0' || e.key === 'Escape') go(k);
        else if (e.key === '+' || e.key === '=') zoomAt(960, 540, 1.4);
        else if (e.key === '-' || e.key === '_') zoomAt(960, 540, 1 / 1.4);
        else if (key === 'h') { document.getElementById('ui').classList.toggle('hide'); document.getElementById('tools').classList.toggle('hide'); }
        else if (key === 'f') {
          try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } catch (err) {}
        }
      });
    }
    // Build only once the fonts are in: titles measure their own width for the underline. A font that never arrives
    // (offline) falls back after 3 s; check.cjs and render.cjs refuse to measure or film a board in a fallback font.
    const fam = FONT.hand, fontsReady = document.fonts ? Promise.all([
      document.fonts.load(`700 72px ${fam}`), document.fonts.load(`400 44px ${fam}`),
    ]).catch(() => {}) : Promise.resolve();
    Promise.race([fontsReady, new Promise(r => setTimeout(r, 3000))]).then(() => {
      if (window.rough) start();
      else fail("The drawing library (rough.js) didn't load. Check your connection, or put rough.js beside the page and point the <script> at it.");
    });
  }
})();
