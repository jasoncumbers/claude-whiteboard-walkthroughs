// Check a board before you record or render it: every step, measured in headless WebKit (no window opens).
//
//   node check.cjs <index.html> <outdir> [--from N] [--to N] [--phone WxH[,WxH]] [--min-text 24] [--keep-clear x0,y0,x1,y1] [--shots] [--why] [--overwrite]
//
// TV     every word >= --min-text px on the 1920x1080 frame (default 24; skipped on map frames) · nothing inside the keep-clear box (the page's
//        <meta name="keep-clear">, or --keep-clear) · nothing cut at the frame's edge
// Board  no words touching a drawing or other words, measured on the ink, not on boxes (inkClash below)
// Phone  only with --phone (e.g. --phone 1080x1920 for a full vertical frame, or the box your vertical layout gives
//        the board): the step's own words >= 36 px (else WIDE) · nothing sliced at the edge · the frame is filled
//        (what's on screen spans >= 65% of it one way and >= 30% of its area) · centered (within 15%)
// Prints a verdict per step, writes <outdir>/report.json, and exits 1 if any step fails. --shots also saves every step's
// settled frame on every screen (<outdir>/tv/, <outdir>/phone-WxH/) for `python3 sheet.py <outdir> --both`. --why prints
// what the phone camera framed at every failing step, and each of that step's own items. An earlier report.json or
// screenshots in <outdir> are never replaced unless --overwrite is given.
const fs = require('fs'), path = require('path');
const cam = require('./phonecam.cjs');
const { handFontMissing } = require('./fonts.cjs');
const { launchWebkit } = require('./pw.cjs');
const { tempBeside, guardOutputs } = require('./files.cjs');

const PHONE_TEXT = 36;
const SPAN_MIN = 0.65, AREA_MIN = 0.3, CENTER_MAX = 0.15;   // a phone frame this empty or this far off-center reads as a mistake

// Runs in the page once a step has settled: what is actually on the board now (shown, not hidden with its zone).
function onBoard() {
  const out = [];
  for (const el of document.querySelectorAll('#w [data-at].on:not(.off)')) {
    const b = el.getBBox();
    if ((!b.width && !b.height) || el.tagName === 'image') continue;
    const sizes = [...el.querySelectorAll('text')].map(t => +t.getAttribute('font-size')).filter(Boolean);
    const sw = Math.max(0, ...[el, ...el.querySelectorAll('*')].map(n => +(n.getAttribute && n.getAttribute('stroke-width')) || 0)) / 2;   // as phonecam.cjs: count the stroke
    out.push({ x: b.x - sw, y: b.y - sw, w: b.width + 2 * sw, h: b.height + 2 * sw, at: +el.dataset.at, font: sizes.length ? Math.min(...sizes) : 0 });
  }
  return out;
}

const settle = () => {
  for (const a of document.getAnimations()) { try { a.finish(); } catch (e) { a.pause(); a.currentTime = 0; } }   // a looping bob can't finish
};

const inter = (a, v) => Math.min(a.x + a.w, v.x + v.w) > Math.max(a.x, v.x) && Math.min(a.y + a.h, v.y + v.h) > Math.max(a.y, v.y);
const inside = (a, v) => a.x >= v.x - 2 && a.y >= v.y - 2 && a.x + a.w <= v.x + v.w + 2 && a.y + a.h <= v.y + v.h + 2;

// Runs in the page: words whose letters touch a drawing's strokes or other words, by the step that brings the later of
// the two. Measured on the ink, not on boxes: each line of words is its letters' own box (canvas measureText), and each
// drawing is points sampled every 4 px along its strokes, each as wide as the stroke. A box's padding (two stacked
// lines) or a diagonal line's empty corners don't count; a thin line drawn through a caption does. Marks (lines, arrows,
// checks, crosses, scribble circles; data-k="mark") may cross anything. A stroke hidden under a filled shape painted
// over it by then (hidden under a filled shape the label sits in) doesn't count. Rotated words are skipped.
function inkClash() {
  const svg = document.getElementById('w'), ctx = document.createElement('canvas').getContext('2d');
  const lines = [], draws = [];
  const name = el => { const t = [...el.querySelectorAll('tspan')].map(x => x.textContent).join(' ') || el.textContent;
    return t.replace(/\s+/g, ' ').trim().slice(0, 30); };
  for (const el of svg.querySelectorAll('[data-at]')) {
    if (el.tagName === 'image') continue;
    const at = +el.dataset.at, ts = [...el.querySelectorAll('text')];
    if (ts.length) {
      for (const t of ts) {
        if (t.getAttribute('transform')) continue;
        ctx.font = `${t.getAttribute('font-weight') || 400} ${t.getAttribute('font-size')}px ${t.getAttribute('font-family')}`;
        ctx.textAlign = { start: 'left', middle: 'center', end: 'right' }[t.getAttribute('text-anchor') || 'start'];
        let y = +t.getAttribute('y');
        const spans = [...t.querySelectorAll('tspan')];
        for (const sp of spans.length ? spans : [t]) {
          y += sp === t ? 0 : (+sp.getAttribute('dy') || 0);
          if (!sp.textContent.trim()) continue;
          const x = +(sp.getAttribute('x') ?? t.getAttribute('x')), m = ctx.measureText(sp.textContent);
          lines.push({ el, at, label: name(el), x0: x - m.actualBoundingBoxLeft, x1: x + m.actualBoundingBoxRight,
            y0: y - m.actualBoundingBoxAscent, y1: y + m.actualBoundingBoxDescent });
        }
      }
    } else if (el.dataset.k !== 'mark') draws.push({ el, at });
  }
  // An item tagged data-gone-at="N" is off the board from step N on, so it can't clash with anything that arrives
  // then or later.
  const gone = el => { const g = el.closest('[data-gone-at]'); return g ? +g.dataset.goneAt : Infinity; };
  const goneBy = (x, at) => gone(x.el) <= at;
  const out = [], seen = new Set();
  const add = (at, key, msg) => { if (!seen.has(key)) { seen.add(key); (out[at] = out[at] || []).push(msg); } };
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j];
    if (a.el === b.el) continue;
    if (goneBy(a, b.at) || goneBy(b, a.at)) continue;
    const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (ox > 1 && oy > 1) add(Math.max(a.at, b.at), `t${[a.el, b.el].map(e => [...svg.querySelectorAll('[data-at]')].indexOf(e)).sort().join('|')}`, `"${a.label}" runs into "${b.label}"`);
  }
  const matrix = n => { let m = new DOMMatrix();   // the transform attributes between n and the board (not CSS animations)
    for (let e = n; e && e !== svg; e = e.parentNode) { const c = e.transform && e.transform.baseVal.consolidate(); if (c) m = new DOMMatrix([c.matrix.a, c.matrix.b, c.matrix.c, c.matrix.d, c.matrix.e, c.matrix.f]).multiply(m); }
    return m; };
  const fills = [...svg.querySelectorAll('[data-at] path, [data-at] ellipse, [data-at] circle, [data-at] rect, [data-at] polygon')]
    .filter(n => { const f = getComputedStyle(n).fill; return f && f !== 'none' && !/rgba\(.*, ?0\)$/.test(f); });
  const hidden = (p, d, at) => fills.some(f => {
    const it = f.closest('[data-at]');
    if (it === d.el || +it.dataset.at > at || !(d.el.compareDocumentPosition(it) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
    const q = matrix(f).inverse().transformPoint(p);
    try { return f.isPointInFill(new DOMPoint(q.x, q.y)); } catch (e) { return false; }
  });
  const textEls = [...new Set(lines.map(l => l.el))];
  for (const d of draws) {
    const bb = d.el.getBBox(), near = lines.filter(l => !goneBy(l, d.at) && gone(d.el) > l.at && l.x1 > bb.x - 40 && l.x0 < bb.x + bb.width + 40 && l.y1 > bb.y - 40 && l.y0 < bb.y + bb.height + 40);
    if (!near.length) continue;
    const geo = [d.el, ...d.el.querySelectorAll('*')].filter(n => typeof n.getTotalLength === 'function' && n.tagName !== 'text' && n.tagName !== 'tspan');
    for (const g of geo) {
      let len; try { len = g.getTotalLength(); } catch (e) { continue; }
      const r = (parseFloat(g.getAttribute('stroke-width') || g.style.strokeWidth) || 0) / 2, M = matrix(g);
      for (let s = 0; s <= len; s += 4) {
        const p = M.transformPoint(g.getPointAtLength(s));
        for (const l of near) if (p.x > l.x0 - r && p.x < l.x1 + r && p.y > l.y0 - r && p.y < l.y1 + r) {
          const key = `d${textEls.indexOf(l.el)}|${draws.indexOf(d)}`, at = Math.max(l.at, d.at);
          if (seen.has(key) || hidden(p, d, at)) continue;
          add(at, key, `"${l.label}" runs into a drawing at (${bb.x.toFixed(0)}, ${bb.y.toFixed(0)}) ${bb.width.toFixed(0)}x${bb.height.toFixed(0)}`);
        }
      }
    }
  }
  return out;
}


(async () => {
  const [file, out, ...rest] = process.argv.slice(2);
  if (!file || !out) { console.error('usage: node check.cjs <index.html> <outdir> [--from N] [--to N] [--phone WxH[,WxH]] [--min-text 24] [--keep-clear x0,y0,x1,y1] [--shots] [--why] [--overwrite]'); process.exit(1); }
  const arg = f => { const i = rest.indexOf(f); return i >= 0 ? rest[i + 1] : null; };
  const phones = arg('--phone') ? arg('--phone').split(',').map(s => s.split('x').map(Number)) : [];
  if (phones.some(([W, H]) => !(W > 0 && H > 0))) { console.error('--phone takes WxH boxes, e.g. --phone 1080x1920'); process.exit(1); }
  const TV_TEXT = +(arg('--min-text') || 24);
  const shots = rest.includes('--shots'), why = rest.includes('--why');
  const src = path.resolve(file), dir = path.dirname(src);
  const preview = tempBeside(dir, `.check-${process.pid}.html`, '<meta charset="utf-8">\n<style>.ui,.tools{display:none!important}</style>\n' + fs.readFileSync(src, 'utf8'));

  const b = await launchWebkit();
  const screens = [{ name: 'tv', W: 1920, H: 1080 }, ...phones.map(([W, H]) => ({ name: `phone-${W}x${H}`, W, H, phone: true }))];
  const errs = [], pages = [];
  for (const sc of screens) {
    const ctx = await b.newContext({ viewport: { width: sc.W, height: sc.H }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: 0 });
    await p.goto('file://' + preview + '#s1');
    if (sc.phone) await p.addStyleTag({ content: `.stage{left:0!important;top:0!important;width:${sc.W}px!important;height:${sc.H}px!important;transform:none!important}#world{transition:none!important}` });
    // fonts and rough.js load in real time; nudge the page's fake clock meanwhile (the engine's 3 s font fallback runs on it)
    for (let i = 0; i < 100 && await p.$('#loading:not(.error)'); i++) { await p.clock.runFor(100); await p.waitForTimeout(100); }
    const stuck = await p.evaluate(() => { const l = document.getElementById('loading'); return l ? l.textContent : ''; });
    if (stuck) { console.error(`the board didn't start: ${stuck}`); process.exit(1); }
    const missingFont = await p.evaluate(handFontMissing);
    if (missingFont) { console.error(`the board's hand font didn't load (${missingFont}): every width would be measured in a fallback font`); process.exit(1); }
    pages.push(p);
  }
  const tvp = pages[0];
  const kcArg = arg('--keep-clear');
  const KC = kcArg ? kcArg.split(',').map(Number) : await tvp.evaluate(() => {
    const m = document.querySelector('meta[name="keep-clear"]');
    const v = m && m.getAttribute('content').split(',').map(s => +s.trim());
    return v && v.length === 4 && v.every(n => isFinite(n)) ? v : null;
  });
  const items = await tvp.evaluate(cam.collectItems);
  const n = await tvp.evaluate(() => +document.getElementById('num').textContent.split('/')[1]);
  for (const sc of screens.filter(s => s.phone)) sc.cam = cam.targets(items, { VW: sc.W, VH: sc.H, minText: PHONE_TEXT });
  const clash = await tvp.evaluate(inkClash);
  const from = +(arg('--from') || 1), to = Math.min(+(arg('--to') || n), n);
  const shotOf = (sc, k) => path.join(out, sc.name, `s${String(k + 1).padStart(2, '0')}.png`);
  const planned = [path.join(out, 'report.json')];
  if (shots) for (const sc of screens) for (let k = from - 1; k < to; k++) planned.push(shotOf(sc, k));
  guardOutputs(planned, rest.includes('--overwrite'));
  fs.mkdirSync(out, { recursive: true });
  if (shots) for (const sc of screens) fs.mkdirSync(path.join(out, sc.name), { recursive: true });

  const report = [];
  for (let k = 0; k < to; k++) {
    for (const p of pages) {
      if (k > 0) await p.keyboard.press('ArrowRight');
      await p.clock.runFor(1600);   // past the 1.4 s zone swap; settle() finishes the drawing
      await p.evaluate(settle);
    }
    if (k + 1 < from) continue;
    const row = { step: k + 1, problems: { board: clash[k] || [] } };
    // TV: the board's own camera, read from the page
    const t = await tvp.evaluate(() => document.getElementById('world').style.transform);
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/.exec(t);
    const [tx, ty, s] = m ? [+m[1], +m[2], +m[3]] : [0, 0, 1];
    const view = { x: -tx / s, y: -ty / s, w: 1920 / s, h: 1080 / s };
    const shown = await tvp.evaluate(onBoard);
    const onTv = shown.filter(i => inter(i, view));
    const tvProblems = [];
    // a frame marked map (the whole-board zoom-out, frames { map: 1 }) is a map moment, not a teaching frame: no text floor
    const isMap = await tvp.evaluate(() => document.documentElement.hasAttribute('data-map'));
    const small = isMap ? [] : onTv.filter(i => i.font && i.font * s < TV_TEXT);
    if (small.length) tvProblems.push(`text ${Math.min(...small.map(i => i.font * s)).toFixed(0)} px`);
    if (KC) {
      const inKc = onTv.filter(i => { const x0 = i.x * s + tx, y0 = i.y * s + ty, x1 = x0 + i.w * s, y1 = y0 + i.h * s;
        return x1 > KC[0] && x0 < KC[2] && y1 > KC[1] && y0 < KC[3]; });
      if (inKc.length) tvProblems.push(`${inKc.length} in the keep-clear box`);
    }
    const tvCut = onTv.filter(i => !inside(i, view));
    if (tvCut.length) tvProblems.push(`${tvCut.length} cut at the edge`);
    row.problems.tv = tvProblems;
    if (shots) await tvp.screenshot({ path: shotOf(screens[0], k) });
    for (const [j, sc] of screens.entries()) {
      if (!sc.phone) continue;
      const tg = sc.cam.target[k], info = sc.cam.info[k], ps = [];
      if (!tg) { row.problems[sc.name] = ['nothing to frame']; continue; }
      const v = { x: tg.cx - sc.W / 2 / tg.s, y: tg.cy - sc.H / 2 / tg.s, w: sc.W / tg.s, h: sc.H / tg.s };
      const vis = shown.filter(i => inter(i, v));
      if (info && info.newFont < 1e9 && info.newFont * tg.s < PHONE_TEXT) ps.push(`text ${(info.newFont * tg.s).toFixed(0)} px (WIDE)`);
      if (info && info.cut) ps.push(`${info.cut} sliced at the edge`);
      if (vis.length) {
        const cx0 = Math.max(v.x, Math.min(...vis.map(i => i.x))), cy0 = Math.max(v.y, Math.min(...vis.map(i => i.y)));
        const cx1 = Math.min(v.x + v.w, Math.max(...vis.map(i => i.x + i.w))), cy1 = Math.min(v.y + v.h, Math.max(...vis.map(i => i.y + i.h)));
        const sw = (cx1 - cx0) / v.w, sh = (cy1 - cy0) / v.h;
        const off = Math.max(Math.abs((cx0 + cx1) / 2 - (v.x + v.w / 2)) / v.w, Math.abs((cy0 + cy1) / 2 - (v.y + v.h / 2)) / v.h);
        if (Math.max(sw, sh) < SPAN_MIN || sw * sh < AREA_MIN) ps.push(`sparse (fills ${(Math.max(sw, sh) * 100).toFixed(0)}% one way, ${(sw * sh * 100).toFixed(0)}% of the area)`);
        if (off > CENTER_MAX) ps.push(`off-center by ${(off * 100).toFixed(0)}%`);
      } else ps.push('empty frame');
      row.problems[sc.name] = ps;
      if (shots) {
        await pages[j].evaluate(([W, H, c]) => { document.getElementById('world').style.transform =
          `translate(${(W / 2 - c.cx * c.s).toFixed(2)}px, ${(H / 2 - c.cy * c.s).toFixed(2)}px) scale(${c.s.toFixed(5)})`; }, [sc.W, sc.H, tg]);
        await pages[j].screenshot({ path: shotOf(sc, k) });
      }
    }
    row.ok = Object.values(row.problems).every(p => !p.length);
    report.push(row);
    console.log(`s${String(k + 1).padStart(2, '0')}  ${row.ok ? 'PASS' : 'FAIL'}  ` + Object.entries(row.problems).map(([scn, ps]) => `${scn.replace('phone-', '')}: ${ps.length ? ps.join(', ') : 'ok'}`).join('  |  '));
    if (why && !row.ok) {
      for (const sc of screens.filter(x => x.phone && row.problems[x.name].length)) if (sc.cam.info[k]) console.log(`      ${sc.name}: ${sc.cam.info[k].line}`);
      for (const i of items[k] || []) console.log(`      item ${i.w.toFixed(0)}x${i.h.toFixed(0)} at (${i.x.toFixed(0)}, ${i.y.toFixed(0)})${i.font ? ` text ${i.font}px` : ''} zone ${i.z}`);
    }
  }

  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ keepClear: KC, steps: report }, null, 1));
  const tally = {};
  for (const row of report) for (const [scn, ps] of Object.entries(row.problems)) for (const p of ps) { const key = scn === 'board' ? `board: words run into ${p.includes('runs into "') ? 'words' : 'a drawing'}` : `${scn}: ${p.replace(/[\d.]+( px|%)/g, 'N$1').replace(/^\d+ /, 'N ')}`; tally[key] = (tally[key] || 0) + 1; }
  const bad = report.filter(r => !r.ok).length;
  console.log(`\n${report.length - bad}/${report.length} steps pass on every screen` + (Object.keys(tally).length ? '\n' + Object.entries(tally).sort((a, c) => c[1] - a[1]).map(([kk, v]) => `  ${v} × ${kk}`).join('\n') : '') + `\npage errors: ${errs.length ? errs.join(' | ') : 'none'}`);
  await b.close();
  process.exitCode = bad ? 1 : 0;
  process.stdout.write('', () => process.exit(bad ? 1 : 0));
})();
