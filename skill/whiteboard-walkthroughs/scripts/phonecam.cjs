// The phone camera for vertical clips (Shorts, Reels, TikTok): where it looks at each step. Shared by render.cjs
// (which films it) and check.cjs (which measures it before anything is filmed), so the check sees exactly what the
// render will.
//
// Each step, the camera frames that step's new items whole (images, such as a logo, are decoration and left out),
// zooming out rather than slicing anything on the board, then widens to take in the zone's earlier items for as
// long as the smallest text in frame stays >= minText px on screen. maxScale caps the zoom on a single short line.
// A step whose own items are too wide for minText is framed whole and flagged WIDE.

// Runs inside the page: every drawn item's box, step (the board's 0-based data-at), zone and smallest font.
function collectItems() {
  const out = [];
  for (const el of document.querySelectorAll('#w [data-at]')) {
    const b = el.getBBox(), k = +el.dataset.at;
    if ((!b.width && !b.height) || el.tagName === 'image') continue;
    const sizes = [...el.querySelectorAll('text')].map(t => +t.getAttribute('font-size')).filter(Boolean);
    // getBBox leaves out the stroke, so pad each box by half the widest stroke width inside it
    const sw = Math.max(0, ...[el, ...el.querySelectorAll('*')].map(n => +(n.getAttribute && n.getAttribute('stroke-width')) || 0)) / 2;
    (out[k] = out[k] || []).push({ x: b.x - sw, y: b.y - sw, w: b.width + 2 * sw, h: b.height + 2 * sw, z: el.dataset.z || '', g: el.dataset.g || '', font: sizes.length ? Math.min(...sizes) : 0 });
  }
  return Array.from(out, a => a || []);
}

const union = rs => { const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y));
  return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y }; };
const minFont = its => Math.min(...its.map(i => i.font || 1e9));

// items: collectItems()'s result. Returns { target, zoneOf, info }: per step (0-based) the camera {cx, cy, s},
// its zone, and what it framed ({ r, took, s, font, newFont, cut, line }) for logs and checks.
function targets(items, { VW, VH, minText = 36, maxScale = 1.4, pad = 40 }) {
  const fitS = r => Math.min(maxScale, VW / (r.w + 2 * pad), VH / (r.h + 2 * pad));
  const target = [], zoneOf = [], info = [];
  for (let k = 0; k < items.length; k++) {
    const its = items[k];
    if (!its.length) { target[k] = target[k - 1]; zoneOf[k] = zoneOf[k - 1]; continue; }
    zoneOf[k] = its[0].z;
    let r = union(its), took = [k], font = minFont(its);
    // A step's own items are always framed whole, even when that puts their text under minText (a cropped box
    // reads as a mistake). It widens only to its own group's earlier items (group() marks a cluster; untagged items
    // are all one group).
    for (let j = k - 1; j >= 0 && zoneOf[j] === zoneOf[k] && zoneOf[k]; j--) {
      if (!items[j].length || (items[j][0].g || '') !== (its[0].g || '')) continue;
      const c = union([r, ...items[j]]), cf = Math.min(font, minFont(items[j]));
      if (cf * fitS(c) < minText) break;
      r = c; font = cf; took.push(j);
    }
    const newFont = minFont(its);
    // Place the view so it doesn't slice through anything already on the board (a title cut in half at
    // the top edge): try positions and slightly tighter zooms that still hold the framed items, keep the
    // one that cuts the fewest, nearest the center.
    const shown = items.slice(0, k + 1).flat().filter(i => i.z === zoneOf[k]);
    let best = null;
    // zf > 1 zooms in, zf < 1 zooms out: when no placement at the fitted zoom avoids slicing an item already
    // on the board, the camera widens until one does (an item may leave the frame whole, never be cut in two)
    for (const zf of [1, 1.08, 1.16, 1.25, 1.35, 0.92, 0.85, 0.78, 0.7, 0.62, 0.55, 0.48]) {
      const sc = Math.min(maxScale, fitS(r) * zf), vw = VW / sc, vh = VH / sc;
      const m = pad * .6;   // keep at least this much margin around the framed items
      if (vw < r.w + 2 * m || vh < r.h + 2 * m) continue;
      for (let a = 0; a <= 20; a++) for (let b2 = 0; b2 <= 20; b2++) {
        const vx = r.x + r.w + m - vw + (vw - r.w - 2 * m) * a / 20, vy = r.y + r.h + m - vh + (vh - r.h - 2 * m) * b2 / 20;
        let cut = 0;
        for (const i of shown) {
          const ox = Math.min(vx + vw, i.x + i.w) - Math.max(vx, i.x), oy = Math.min(vy + vh, i.y + i.h) - Math.max(vy, i.y);
          if (ox > 0 && oy > 0 && (i.x < vx - 2 || i.y < vy - 2 || i.x + i.w > vx + vw + 2 || i.y + i.h > vy + vh + 2)) cut++;
        }
        const off = Math.hypot(a / 20 - .5, b2 / 20 - .5) + Math.abs(zf - 1) * (zf < 1 ? 3 : 1);
        if (!best || cut < best.cut || (cut === best.cut && off < best.off)) best = { cut, off, cx: vx + vw / 2, cy: vy + vh / 2, s: sc };
      }
    }
    if (!best) best = { cut: 0, cx: r.x + r.w / 2, cy: r.y + r.h / 2, s: fitS(r) };
    const s = best.s;
    target[k] = { cx: best.cx, cy: best.cy, s };
    const line = `step ${k + 1}: frames ${r.w.toFixed(0)}x${r.h.toFixed(0)} board px (steps ${took.map(t => t + 1).reverse().join(',')}) at ${s.toFixed(2)}x · smallest text ${font < 1e9 ? (font * s).toFixed(0) + ' px' : '-'}${best.cut ? ` · ${best.cut} item(s) cut at the edge` : ''}${newFont * s < minText ? '  (WIDE: under --min-text)' : ''}`;
    info[k] = { r, took, s, font, newFont, cut: best.cut, line };
  }
  return { target, zoneOf, info };
}

module.exports = { collectItems, targets };
