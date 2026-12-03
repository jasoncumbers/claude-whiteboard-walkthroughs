// Render a board to video, timed to your voiceover: each step fires on the word that introduces it.
// Headless WebKit (no window opens) piping frames into ffmpeg.
//
//   node render.cjs <path/to/index.html> <clip.steps.json> <out.mov|out.mp4> [--fps 30] [--out-fps 60] [--phone WxH]
//
// clip.steps.json (written from the word timestamps of your transcript):
//   { "hash": 1, "duration": 42.5, "steps": [{ "at": 3.1 }, { "at": 7.85 }, ...] }
//   hash     = the step the clip opens on, already in place (the board's own #sN address)
//   duration = seconds of video to produce
//   steps    = each later step, in order, fired `at` seconds into the clip (one ArrowRight each).
//              A step that flies the camera to a new zone should fire 1.2 s before its word (its items wait 1.2 s
//              for the camera); any other step about 0.15 s before its word.
//
// Time is virtual, so the video is exact however slowly frames are captured: Playwright's clock drives the page's
// timers and requestAnimationFrame, and every CSS transition and animation is paused and set to the frame's time.
// The toolbars are hidden. .mov = ProRes 422 (for editing), .mp4 = H.264. --out-fps repeats frames so the clip cuts
// frame for frame into a 60 fps edit. Outputs are write-once: an existing file is never overwritten.
//
// Phone mode for vertical clips: --phone WxH (e.g. 1080x1920) [--min-text 36] [--max-scale 1.4] [--pad 40]
//   Renders at exactly that size with its own camera (phonecam.cjs, shared with check.cjs): each step it frames that
//   step's new items whole, zooming out rather than slicing anything on the board, then widens to the cluster's earlier
//   items while the smallest text stays >= --min-text px. Same steps.json and timing as the TV render. The log lists
//   each step's framing; steps marked WIDE are laid out too wide to read whole on a phone.
const fs = require('fs'), path = require('path');
const { spawn, spawnSync } = require('child_process');
const cam = require('./phonecam.cjs');
const { launchWebkit } = require('./pw.cjs');
const { tempBeside } = require('./files.cjs');

(async () => {
  const [file, stepsFile, out, ...rest] = process.argv.slice(2);
  if (!file || !stepsFile || !out) { console.error('usage: node render.cjs <index.html> <clip.steps.json> <out.mov|out.mp4> [--fps 30] [--out-fps 60] [--phone WxH]'); process.exit(1); }
  const num = (f, d) => { const i = rest.indexOf(f); return i >= 0 ? +rest[i + 1] : d; };
  const fps = num('--fps', 30), outFps = num('--out-fps', 60);
  const pi = rest.indexOf('--phone'), phone = pi >= 0 ? String(rest[pi + 1]).split('x').map(Number) : null;
  if (phone && !(phone[0] > 0 && phone[1] > 0)) { console.error('--phone takes WxH, e.g. --phone 1080x1920'); process.exit(1); }
  const [VW, VH] = phone || [1920, 1080];
  const MINTXT = num('--min-text', 36), SMAX = num('--max-scale', 1.4), PAD = num('--pad', 40);
  if (fs.existsSync(out)) { console.error(`REFUSED: ${out} exists (outputs are write-once)`); process.exit(1); }
  const ext = path.extname(out).toLowerCase();
  if (ext !== '.mov' && ext !== '.mp4') { console.error('the output must end in .mov (ProRes) or .mp4 (H.264)'); process.exit(1); }
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).error) {
    console.error('ffmpeg is not installed (or not on PATH). Install it: brew install ffmpeg (macOS), or your package manager.'); process.exit(2);
  }
  const clip = JSON.parse(fs.readFileSync(stepsFile, 'utf8'));
  if (!(clip.duration > 0) || !Array.isArray(clip.steps)) { console.error(`${stepsFile}: expected { "hash": 1, "duration": <s>, "steps": [{ "at": <s> }, ...] }`); process.exit(1); }
  const frames = Math.round(clip.duration * fps);
  const fireAt = clip.steps.map(s => Math.round(s.at * fps));

  const src = path.resolve(file), dir = path.dirname(src);
  const phoneCss = phone ? `.stage{left:0!important;top:0!important;width:${VW}px!important;height:${VH}px!important;transform:none!important}#world{transition:none!important}` : '';
  const preview = tempBeside(dir, `.render-${process.pid}.html`, '<meta charset="utf-8">\n<style>.ui,.tools{display:none!important}' + phoneCss + '</style>\n' + fs.readFileSync(src, 'utf8'));

  const b = await launchWebkit();
  const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: 0 });
  await p.goto('file://' + preview + '#s' + (clip.hash || 1));
  // Fonts and rough.js load in real time; the board builds itself once they're in. Nudge the fake clock meanwhile.
  for (let i = 0; i < 100 && await p.$('#loading:not(.error)'); i++) { await p.clock.runFor(100); await p.waitForTimeout(100); }
  const stuck = await p.evaluate(() => { const l = document.getElementById('loading'); return l ? l.textContent : ''; });
  if (stuck) { console.error(`the board didn't start: ${stuck}`); process.exit(1); }
  const missingFont = await p.evaluate(require('./fonts.cjs').handFontMissing);
  if (missingFont) { console.error(`the board's hand font didn't load (${missingFont}): the render would use a fallback font`); process.exit(1); }

  // Phone camera: one target framing per step (0-based), eased between on the step times.
  let camAt = null;
  if (phone) {
    const { target, zoneOf, info } = cam.targets(await p.evaluate(cam.collectItems), { VW, VH, minText: MINTXT, maxScale: SMAX, pad: PAD });
    info.forEach((x, k) => { if (x && k + 1 >= (clip.hash || 1)) console.log(x.line); });
    const first = (clip.hash || 1) - 1;
    const keys = [{ f: 0, dur: 0, to: target[first] }];
    clip.steps.forEach((st, i) => {
      const k = first + 1 + i;
      if (!target[k]) return;
      keys.push({ f: fireAt[i], dur: (zoneOf[k] !== zoneOf[k - 1] ? 1.2 : 0.7) * fps, to: target[k] });
    });
    const ease = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const mix = (a, c, u) => ({ cx: a.cx + (c.cx - a.cx) * u, cy: a.cy + (c.cy - a.cy) * u, s: Math.exp(Math.log(a.s) + (Math.log(c.s) - Math.log(a.s)) * u) });
    camAt = f => {
      let from = keys[0].to, cur = keys[0];
      for (let i = 1; i < keys.length && keys[i].f <= f; i++) {
        const prev = cur; cur = keys[i];   // where the camera was when this move started (the last move may not have finished)
        const u = prev.dur ? Math.min(1, (cur.f - prev.f) / prev.dur) : 1;
        from = mix(from, prev.to, ease(u));
      }
      const u = cur.dur ? Math.min(1, (f - cur.f) / cur.dur) : 1;
      const c = cur === keys[0] ? cur.to : mix(from, cur.to, ease(u));
      return `translate(${(VW / 2 - c.cx * c.s).toFixed(2)}px, ${(VH / 2 - c.cy * c.s).toFixed(2)}px) scale(${c.s.toFixed(5)})`;
    };
  }

  const codec = ext === '.mov'
    ? ['-vf', `fps=${outFps},format=yuv422p10le`, '-c:v', 'prores_ks', '-profile:v', '2']
    : ['-vf', `fps=${outFps},format=yuv420p`, '-c:v', 'libx264', '-crf', '16', '-preset', 'medium'];
  const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-',
    ...codec, '-an', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('exit', c => c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));

  const seek = (t, camT) => p.evaluate(([t, camT]) => {
    if (camT) document.getElementById('world').style.transform = camT;
    const born = window.__born || (window.__born = new WeakMap());
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, t);
      a.pause();
      a.currentTime = (t - born.get(a)) * 1000;
    }
  }, [t, camT]);

  let next = 0;
  const t0 = Date.now();
  for (let f = 0; f < frames; f++) {
    while (next < fireAt.length && fireAt[next] <= f) { await p.keyboard.press('ArrowRight'); next++; }
    await p.clock.runFor(1000 / fps);
    await seek(f / fps, camAt && camAt(f));
    const png = await p.screenshot({ type: 'png' });
    if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % (fps * 10) === 0) console.log(`frame ${f}/${frames} · step ${next + (clip.hash || 1)} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  ff.stdin.end();
  await done;
  await b.close();
  console.log(`rendered ${out}: ${VW}x${VH} · ${frames} frames at ${fps} fps → ${outFps} fps · ${clip.steps.length} steps fired · page errors: ${errs.length ? errs.join(' | ') : 'none'}`);
})();
