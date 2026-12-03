// The board's drawing vocabulary. Things are doodles from the library below; people are head-to-toe stick figures
// with poses; Bot() is a simple robot head for an AI or assistant. Loaded by the board page beside engine.js, which
// wires it in: in build() you get Doodle, Fig and Bot.
//
// Doodle(name, x, y, w, {flip, fill, stagger}) draws library item `name` with its top-left at (x, y) in zone
//   coordinates, `w` px wide (height follows the item's own box). Strokes draw themselves in one after another.
// Fig(x, y, h, {pose, face, hair, shirt, flip}) draws a person standing on (x, y) (the point between the feet),
//   `h` px tall. Returns {hand: {l: [x, y], r: [x, y]}, head: [x, y]} in zone coordinates, so a doodle can be
//   put in a hand. Poses: POSES below. Faces: happy, confident, neutral, sad, surprised, angry, determined.
//   Hair: none, short, spiky, cap, bun, curly, long. Shirt: a palette key (yellow, green, purple, orange, pink, blue).
// Bot(cx, cy, w, {fill, still}) draws a robot head centered on (cx, cy), w px wide, bobbing gently unless still.
//
// Every doodle is authored as centerline strokes in its own box (x right, y down) so it draws in like a marker,
// using only absolute M/L/C/Q/Z commands (the transform below moves number pairs). "fill" names a palette key
// (index 0, the fill color) or "white" (the card color). Dots are [x, y, r] filled ink circles.
// Add a doodle by writing it here, then screenshot it (scripts/shoot.cjs) and check it reads at small sizes.
(function () {
  const DOODLES = {
    tree: { box: [90, 110], strokes: [
      { d: 'M40 108 L40 67 M50 108 L50 67 M34 108 L56 108' },
      { d: 'M45 4 L78 40 L62 40 L84 66 L8 66 L28 40 L12 40 Z', fill: 'green' }] },
    rock: { box: [90, 56], strokes: [
      { d: 'M4 52 L14 26 L34 12 L58 10 L78 22 L88 52 Z', fill: 'white' },
      { d: 'M34 12 L40 30 L58 36 M40 30 L28 52' }] },
    fish: { box: [110, 64], strokes: [
      { d: 'M8 32 Q40 0 76 20 L104 4 L100 32 L104 60 L76 44 Q40 64 8 32 Z', fill: 'blue' },
      { d: 'M48 14 Q56 32 48 50 M62 18 Q68 32 62 46' }],
      dots: [[24, 28, 3]] },
    bird: { box: [90, 60], strokes: [
      { d: 'M6 40 Q24 22 44 34 Q60 6 84 14' }] },
    bridge: { box: [100, 60], strokes: [
      { d: 'M4 30 C30 6 70 6 96 30' },
      { d: 'M4 30 L96 30 M4 38 L96 38' },
      { d: 'M20 20 L20 30 M36 13 L36 30 M50 11 L50 30 M64 13 L64 30 M80 20 L80 30' },
      { d: 'M10 38 L10 56 M90 38 L90 56' }] },
    boat: { box: [100, 80], strokes: [
      { d: 'M8 54 L92 54 L78 72 L22 72 Z', fill: 'orange' },
      { d: 'M50 54 L50 6 L82 46 L50 46', fill: 'white' },
      { d: 'M4 78 C16 72 26 82 38 76 C50 70 60 82 72 76 C82 72 90 78 96 76' }] },
    road: { box: [100, 60], strokes: [
      { d: 'M30 4 L6 56 M70 4 L94 56' },
      { d: 'M50 8 L50 16 M50 24 L50 34 M50 42 L50 54' }] },
    mountain: { box: [100, 70], strokes: [
      { d: 'M2 66 L36 12 L56 42 L68 26 L98 66 Z', fill: 'purple' },
      { d: 'M28 24 L36 12 L44 24 L40 22 L36 26 L32 22 Z', fill: 'white' }] },
    sun: { box: [80, 80], strokes: [
      { d: 'M40 22 C50 22 58 30 58 40 C58 50 50 58 40 58 C30 58 22 50 22 40 C22 30 30 22 40 22 Z', fill: 'yellow' },
      { d: 'M40 4 L40 14 M40 66 L40 76 M4 40 L14 40 M66 40 L76 40 M14 14 L21 21 M59 59 L66 66 M66 14 L59 21 M14 66 L21 59' }] },
    cloud: { box: [100, 60], strokes: [
      { d: 'M20 50 C8 50 4 38 12 32 C10 20 24 14 32 20 C36 8 58 6 64 18 C74 12 88 20 84 32 C94 36 92 50 80 50 Z', fill: 'blue' }] },
    house: { box: [80, 80], strokes: [
      { d: 'M10 36 L40 8 L70 36' },
      { d: 'M16 32 L16 76 L64 76 L64 32', fill: 'yellow' },
      { d: 'M34 76 L34 54 L46 54 L46 76' },
      { d: 'M22 42 L30 42 L30 50 L22 50 Z M50 42 L58 42 L58 50 L50 50 Z', fill: 'blue' }] },
    car: { box: [100, 60], strokes: [
      { d: 'M6 40 L6 30 L22 28 L34 14 L66 14 L78 28 L94 30 L94 42 L6 42 Z', fill: 'pink' },
      { d: 'M38 18 L36 28 L62 28 L64 18' }],
      dots: [[26, 44, 8], [74, 44, 8]] },
    laptop: { box: [100, 70], strokes: [
      { d: 'M16 8 L84 8 L84 50 L16 50 Z', fill: 'blue' },
      { d: 'M4 56 L96 56 L90 64 L10 64 Z', fill: 'white' },
      { d: 'M26 20 L60 20 M26 30 L70 30 M26 40 L50 40' }] },
    phone: { box: [50, 90], strokes: [
      { d: 'M8 4 L42 4 C46 4 46 8 46 8 L46 82 C46 86 42 86 42 86 L8 86 C4 86 4 82 4 82 L4 8 C4 4 8 4 8 4 Z', fill: 'blue' },
      { d: 'M20 78 L30 78' }] },
    folder: { box: [100, 76], strokes: [
      { d: 'M6 14 L36 14 L44 24 L94 24 L94 70 L6 70 Z', fill: 'yellow' },
      { d: 'M6 30 L94 30' }] },
    document: { box: [70, 90], strokes: [
      { d: 'M6 4 L46 4 L64 22 L64 86 L6 86 Z', fill: 'white' },
      { d: 'M46 4 L46 22 L64 22' },
      { d: 'M16 36 L54 36 M16 48 L54 48 M16 60 L54 60 M16 72 L40 72' }] },
    envelope: { box: [100, 66], strokes: [
      { d: 'M6 6 L94 6 L94 60 L6 60 Z', fill: 'white' },
      { d: 'M6 6 L50 38 L94 6' }] },
    calendar: { box: [80, 80], strokes: [
      { d: 'M6 12 L74 12 L74 76 L6 76 Z', fill: 'white' },
      { d: 'M6 26 L74 26', fill: 'pink' },
      { d: 'M22 4 L22 18 M58 4 L58 18' },
      { d: 'M18 40 L26 40 M36 40 L44 40 M54 40 L62 40 M18 54 L26 54 M36 54 L44 54 M54 54 L62 54 M18 66 L26 66 M36 66 L44 66' }] },
    clock: { box: [80, 80], strokes: [
      { d: 'M40 6 C60 6 74 20 74 40 C74 60 60 74 40 74 C20 74 6 60 6 40 C6 20 20 6 40 6 Z', fill: 'white' },
      { d: 'M40 18 L40 40 L56 50' }] },
    coins: { box: [80, 70], strokes: [
      { d: 'M10 56 C10 50 70 50 70 56 C70 62 10 62 10 56 Z', fill: 'yellow' },
      { d: 'M10 44 C10 38 70 38 70 44 C70 50 10 50 10 44 Z', fill: 'yellow' },
      { d: 'M10 32 C10 26 70 26 70 32 C70 38 10 38 10 32 Z', fill: 'yellow' }] },
    chart: { box: [100, 80], strokes: [
      { d: 'M8 6 L8 72 L96 72' },
      { d: 'M20 72 L20 50 L32 50 L32 72 Z M44 72 L44 36 L56 36 L56 72 Z M68 72 L68 18 L80 18 L80 72 Z', fill: 'green' },
      { d: 'M14 46 L38 32 L60 22 L88 8' }] },
    lightbulb: { box: [60, 90], strokes: [
      { d: 'M30 6 C46 6 56 18 56 32 C56 44 46 50 42 60 L18 60 C14 50 4 44 4 32 C4 18 14 6 30 6 Z', fill: 'yellow' },
      { d: 'M18 66 L42 66 M20 74 L40 74 M24 82 L36 82' },
      { d: 'M22 50 L26 36 L30 44 L34 36 L38 50' }] },
    gear: { box: [80, 90], strokes: [
      { d: 'M34 4 L46 4 L48 14 L58 18 L66 12 L74 20 L68 28 L72 38 L80 40 L80 52 L70 54 L66 62 L72 70 L64 78 L56 72 L48 76 L46 86 L34 86 L32 76 L24 72 L16 78 L8 70 L14 62 L10 54 L0 52 L0 40 L8 38 L12 28 L6 20 L14 12 L22 18 L32 14 Z', fill: 'purple' },
      { d: 'M40 30 C48 30 52 36 52 44 C52 52 48 58 40 58 C32 58 28 52 28 44 C28 36 32 30 40 30 Z', fill: 'white' }] },
    magnifier: { box: [90, 90], strokes: [
      { d: 'M36 8 C52 8 64 20 64 36 C64 52 52 64 36 64 C20 64 8 52 8 36 C8 20 20 8 36 8 Z', fill: 'blue' },
      { d: 'M56 56 L84 84' }] },
    trophy: { box: [80, 90], strokes: [
      { d: 'M18 8 L62 8 L60 34 C58 48 48 54 40 54 C32 54 22 48 20 34 Z', fill: 'yellow' },
      { d: 'M18 16 C4 16 6 36 20 36 M62 16 C76 16 74 36 60 36' },
      { d: 'M40 54 L40 68 M24 82 L56 82 L52 68 L28 68 Z' }] },
    flag: { box: [70, 90], strokes: [
      { d: 'M10 86 L10 6' },
      { d: 'M10 8 L62 16 L46 30 L62 44 L10 40', fill: 'pink' }] },
    lock: { box: [70, 80], strokes: [
      { d: 'M18 34 L18 22 C18 8 52 8 52 22 L52 34' },
      { d: 'M8 34 L62 34 L62 76 L8 76 Z', fill: 'yellow' },
      { d: 'M35 48 L35 62' }] },
    key: { box: [100, 50], strokes: [
      { d: 'M24 10 C36 10 42 18 42 26 C42 34 36 42 24 42 C12 42 6 34 6 26 C6 18 12 10 24 10 Z', fill: 'yellow' },
      { d: 'M42 26 L94 26 M80 26 L80 38 M90 26 L90 36' }] },
    megaphone: { box: [100, 70], strokes: [
      { d: 'M8 26 L30 26 L78 6 L78 64 L30 44 L8 44 Z', fill: 'orange' },
      { d: 'M24 44 L30 64 L40 64 L36 46' },
      { d: 'M86 22 C92 28 92 42 86 48' }] },
    camera: { box: [100, 70], strokes: [
      { d: 'M6 18 L30 18 L36 8 L64 8 L70 18 L94 18 L94 64 L6 64 Z', fill: 'blue' },
      { d: 'M50 26 C60 26 66 32 66 40 C66 48 60 54 50 54 C40 54 34 48 34 40 C34 32 40 26 50 26 Z', fill: 'white' }] },
    microphone: { box: [60, 100], strokes: [
      { d: 'M18 8 C18 2 42 2 42 8 L42 44 C42 52 18 52 18 44 Z', fill: 'purple' },
      { d: 'M8 36 C8 62 52 62 52 36' },
      { d: 'M30 60 L30 88 M16 90 L44 90' }] },
    shovel: { box: [50, 100], strokes: [
      { d: 'M25 4 L25 58' },
      { d: 'M16 4 L34 4' },
      { d: 'M10 58 L40 58 L40 78 C40 92 25 98 25 98 C25 98 10 92 10 78 Z', fill: 'white' }] },
    toolbox: { box: [100, 70], strokes: [
      { d: 'M6 26 L94 26 L94 66 L6 66 Z', fill: 'pink' },
      { d: 'M36 26 L36 14 L64 14 L64 26' },
      { d: 'M6 40 L94 40 M44 36 L56 36 L56 46 L44 46 Z' }] },
    papers: { box: [90, 90], strokes: [
      { d: 'M22 4 L78 4 L78 70 L22 70 Z', fill: 'white' },
      { d: 'M14 12 L70 12 L70 78 L14 78 Z', fill: 'white' },
      { d: 'M6 20 L62 20 L62 86 L6 86 Z', fill: 'white' },
      { d: 'M16 36 L52 36 M16 48 L52 48 M16 60 L52 60 M16 72 L40 72' }] },
    rocket: { box: [70, 100], strokes: [
      { d: 'M35 4 C52 18 56 44 50 70 L20 70 C14 44 18 18 35 4 Z', fill: 'white' },
      { d: 'M20 56 L8 76 L20 72 M50 56 L62 76 L50 72' },
      { d: 'M35 28 C41 28 43 34 43 38 C43 44 39 46 35 46 C31 46 27 44 27 38 C27 34 29 28 35 28 Z', fill: 'blue' },
      { d: 'M26 74 L30 92 L35 82 L40 94 L44 74', fill: 'orange' }] },
  };

  // Poses: [left upper arm, left forearm, right upper arm, right forearm, left thigh, left shin, right thigh, right
  // shin] as angles in degrees, 0 = straight down, positive = toward the figure's right (screen right).
  const POSES = {
    stand:    [-18, -8, 18, 8, -8, -4, 8, 4],
    wave:     [-18, -8, 140, 170, -8, -4, 8, 4],
    point:    [-18, -8, 90, 92, -8, -4, 8, 4],
    cheer:    [-150, -170, 150, 170, -12, -6, 12, 6],
    shrug:    [-60, 30, 60, -30, -8, -4, 8, 4],
    think:    [-18, -8, 40, 170, -8, -4, 8, 4],
    armsCrossed: [-40, 70, 40, -70, -8, -4, 8, 4],
    walk:     [20, 40, -30, -10, -28, -10, 24, 40],
    run:      [50, 110, -60, -120, -50, 20, 40, 90],
    sit:      [-10, 60, 10, -60, 80, 0, 80, 0],
    swim:     [-100, -120, 100, 120, -10, 10, 10, -10],
    hold:     [-30, 60, 30, -60, -8, -4, 8, 4],      // both hands forward at chest height (a box, a tablet)
    carry:    [-10, 110, 10, -110, -8, -4, 8, 4],    // arms up in front, something on top
  };

  window.CAST = function (k) {
    const pal = f => k.fillOf(f);
    function tx(d, x0, y0, s, w, flip) {
      let i = 0;
      return d.replace(/-?\d+(\.\d+)?/g, n => {
        const v = +n, isX = (i++ % 2 === 0);
        return isX ? (x0 + (flip ? (w - v) : v) * s).toFixed(1) : (y0 + v * s).toFixed(1);
      });
    }
    function Doodle(name, x, y, w, o = {}) {
      const dd = DOODLES[name];
      if (!dd) throw new Error(`no doodle "${name}" in cast.js: add it, then shoot a contact sheet`);
      const [ox, oy] = k.off(), s = w / dd.box[0], rc = k.rc();
      const els = [];
      dd.strokes.forEach((st, i) => {
        if (i && o.stagger !== 0) k.wait(o.stagger ?? .06);
        const fill = st.fill ? pal(o.fill && i === 0 ? o.fill : st.fill) : undefined;
        const g = rc.path(tx(st.d, ox + x, oy + y, s, dd.box[0], o.flip), k.R0({
          stroke: o.stroke || k.INK, strokeWidth: o.sw || Math.max(2.5, 3.2 * Math.min(1.6, s)),
          fill, fillStyle: fill ? 'solid' : undefined, roughness: o.rough ?? .9 }));
        els.push(k.put(k.prep(g, true)));
      });
      (dd.dots || []).forEach(([dx, dy, r]) => {
        const g = k.E('g', {});
        g.appendChild(k.E('circle', { cx: ox + x + (o.flip ? dd.box[0] - dx : dx) * s, cy: oy + y + dy * s, r: r * Math.max(1, s * .9), fill: k.INK }));
        els.push(k.put(g, 'pop'));
      });
      return { els, h: dd.box[1] * s };
    }
    function Fig(x, y, h, o = {}) {
      const [ox, oy] = k.off(), rc = k.rc();
      const P = POSES[o.pose || 'stand'] || POSES.stand;
      const flip = o.flip ? -1 : 1;
      const r = h * .11, sw = Math.max(3, h * .018);
      const hip = [x, y - h * .46], neck = [x, y - h + 2 * r], sh = [x, neck[1] + h * .06];
      const sw0 = o.shirt ? h * .085 : 0;   // with a shirt, the arms hang from its shoulders, not from behind it
      const shl = [x - sw0, sh[1]], shr = [x + sw0, sh[1]];
      const W = t => { if (o.stagger !== 0) k.wait(t); };
      const seg = (p, ang, len) => [p[0] + Math.sin(ang * Math.PI / 180) * len * flip, p[1] + Math.cos(ang * Math.PI / 180) * len];
      const ua = h * .17, fa = h * .16, th = h * .23, sn = h * .23;
      const el = seg(o.flip ? shr : shl, P[0], ua), hl = seg(el, P[1], fa), er = seg(o.flip ? shl : shr, P[2], ua), hr = seg(er, P[3], fa);
      const kl = seg(hip, P[4], th), fl = seg(kl, P[5], sn), kr = seg(hip, P[6], th), fr = seg(kr, P[7], sn);
      const line = pts => k.put(k.prep(rc.linearPath(pts.map(([a, b]) => [ox + a, oy + b]), k.R0({ stroke: k.INK, strokeWidth: sw, roughness: .7 })), true));
      const els = [];
      if (o.shirt) {   // a colored tunic from the shoulders to the hips tells people apart
        const w0 = h * .09, w1 = h * .115;
        els.push(k.put(k.prep(rc.polygon([[sh[0] - w0, sh[1]], [sh[0] + w0, sh[1]], [hip[0] + w1, hip[1] + h * .02], [hip[0] - w1, hip[1] + h * .02]].map(([a, b]) => [ox + a, oy + b]),
          k.R0({ fill: pal(o.shirt), fillStyle: 'solid', stroke: k.INK, strokeWidth: sw * .8, roughness: .8 })), true)));
      }
      els.push(line([neck, hip]));
      W(.08); els.push(line([fl, kl, hip])); els.push(line([hip, kr, fr]));
      W(.08); els.push(line([hl, el, o.flip ? shr : shl])); els.push(line([o.flip ? shl : shr, er, hr]));
      if (o.shirt) els.push(line([shl, shr]));
      // head
      W(.08);
      const hc = [x, y - h + r];
      els.push(k.put(k.prep(rc.ellipse(ox + hc[0], oy + hc[1], 2 * r, 2 * r, k.R0({ fill: k.CARD, fillStyle: 'solid', stroke: k.INK, strokeWidth: sw, roughness: .6 })), true)));
      const hair = o.hair || 'none', H = k.E('g', {});
      const hp = d => H.appendChild(k.E('path', { d, stroke: k.INK, 'stroke-width': sw, fill: 'none', 'stroke-linecap': 'round' }));
      const X = ox + hc[0], Y = oy + hc[1];
      if (hair === 'short') hp(`M${X - r * .95} ${Y - r * .2} C${X - r} ${Y - r * 1.25} ${X + r} ${Y - r * 1.25} ${X + r * .95} ${Y - r * .2}`);
      if (hair === 'spiky') hp(`M${X - r * .9} ${Y - r * .5} L${X - r * .6} ${Y - r * 1.4} L${X - r * .2} ${Y - r * .9} L${X + r * .1} ${Y - r * 1.5} L${X + r * .4} ${Y - r * .9} L${X + r * .8} ${Y - r * 1.3} L${X + r * .9} ${Y - r * .5}`);
      if (hair === 'cap') { hp(`M${X - r} ${Y - r * .3} C${X - r} ${Y - r * 1.3} ${X + r} ${Y - r * 1.3} ${X + r} ${Y - r * .3} Z`); hp(`M${X + r * flip * .2} ${Y - r * .3} L${X + r * flip * 1.7} ${Y - r * .3}`); }
      if (hair === 'bun') { hp(`M${X - r * .95} ${Y - r * .2} C${X - r} ${Y - r * 1.25} ${X + r} ${Y - r * 1.25} ${X + r * .95} ${Y - r * .2}`); H.appendChild(k.E('circle', { cx: X, cy: Y - r * 1.25, r: r * .35, fill: k.INK })); }
      if (hair === 'curly') for (let i = -2; i <= 2; i++) H.appendChild(k.E('circle', { cx: X + i * r * .42, cy: Y - r * (1 - Math.abs(i) * .12), r: r * .28, fill: 'none', stroke: k.INK, 'stroke-width': sw * .8 }));
      if (hair === 'long') hp(`M${X - r * .95} ${Y + r * 1.3} C${X - r * 1.3} ${Y - r * 1.4} ${X + r * 1.3} ${Y - r * 1.4} ${X + r * .95} ${Y + r * 1.3}`);
      // face
      const face = o.face || 'happy', er_ = Math.max(2.2, r * .1), ex = r * .38, ey = Y - r * .05;
      H.appendChild(k.E('circle', { cx: X - ex, cy: ey, r: er_, fill: k.INK }));
      H.appendChild(k.E('circle', { cx: X + ex, cy: ey, r: er_, fill: k.INK }));
      const my = Y + r * .38, mw = r * .38;
      const mouth = { happy: `M${X - mw} ${my - r * .08} Q${X} ${my + r * .3} ${X + mw} ${my - r * .08}`,
        neutral: `M${X - mw * .8} ${my} L${X + mw * .8} ${my}`,
        sad: `M${X - mw} ${my + r * .12} Q${X} ${my - r * .22} ${X + mw} ${my + r * .12}`,
        surprised: `M${X - r * .12} ${my} C${X - r * .12} ${my - r * .2} ${X + r * .12} ${my - r * .2} ${X + r * .12} ${my} C${X + r * .12} ${my + r * .2} ${X - r * .12} ${my + r * .2} ${X - r * .12} ${my}`,
        angry: `M${X - mw} ${my + r * .1} Q${X} ${my - r * .18} ${X + mw} ${my + r * .1}`,
        determined: `M${X - mw * .8} ${my + r * .04} L${X + mw * .8} ${my - r * .04}`,
        confident: `M${X - mw * 1.05} ${my - r * .1} Q${X} ${my + r * .34} ${X + mw * 1.05} ${my - r * .1}` }[face] || '';
      hp(mouth);
      if (face === 'confident') { hp(`M${X - ex - r * .24} ${ey - r * .3} Q${X - ex} ${ey - r * .46} ${X - ex + r * .22} ${ey - r * .34}`); hp(`M${X + ex + r * .24} ${ey - r * .3} Q${X + ex} ${ey - r * .46} ${X + ex - r * .22} ${ey - r * .34}`); }
      if (face === 'angry' || face === 'determined') { hp(`M${X - ex - r * .25} ${ey - r * .35} L${X - ex + r * .2} ${ey - r * .2}`); hp(`M${X + ex + r * .25} ${ey - r * .35} L${X + ex - r * .2} ${ey - r * .2}`); }
      els.push(k.put(H, 'pop'));
      return { els, hand: { l: hl, r: hr }, head: hc };
    }
    // Bot: a rounded robot head with an antenna, two square eyes and a grille mouth. Returns its top point.
    function Bot(cx, cy, w, o = {}) {
      const [ox, oy] = k.off(), rc = k.rc(), q = w / 200, pp = k.P[o.fill || 'blue'] || k.P.blue;
      const X = ox + cx, Y = oy + cy, sw = Math.max(2.5, 3.5 * q);
      const outer = k.E('g', {}), g = k.E('g', { class: 'bb' });
      outer.appendChild(g);
      const R = (x, y, ww, hh, fill) => g.appendChild(rc.rectangle(X + x * q, Y + y * q, ww * q, hh * q,
        k.R0({ fill, fillStyle: fill ? 'solid' : undefined, stroke: k.INK, strokeWidth: sw, roughness: .7 })));
      g.appendChild(rc.line(X, Y - 70 * q, X, Y - 105 * q, k.R0({ stroke: k.INK, strokeWidth: sw, roughness: .5 })));
      g.appendChild(rc.circle(X, Y - 112 * q, 18 * q, k.R0({ fill: pp[1], fillStyle: 'solid', stroke: k.INK, strokeWidth: sw, roughness: .5 })));
      R(-112, -10, 16, 50, pp[0]); R(96, -10, 16, 50, pp[0]);      // ears
      R(-96, -70, 192, 150, pp[0]);                                 // head
      R(-60, -36, 36, 36, k.CARD); R(24, -36, 36, 36, k.CARD);      // eyes
      R(-50, 28, 100, 28, k.CARD);                                  // mouth
      [-25, 0, 25].forEach(dx => g.appendChild(k.E('path', { d: `M${X + dx * q} ${Y + 28 * q} L${X + dx * q} ${Y + 56 * q}`,
        stroke: k.INK, 'stroke-width': Math.max(2, 3 * q), fill: 'none' })));
      k.put(k.prep(outer, true), o.still ? '' : 'bob');
      return { top: [cx, cy - 121 * q] };
    }
    return { Doodle, Fig, Bot, DOODLES, POSES };
  };
})();
