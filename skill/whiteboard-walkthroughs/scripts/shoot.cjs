// Screenshot every step of a board in headless WebKit (Safari's engine). No browser window opens.
//
//   node shoot.cjs <path/to/index.html> <outdir> [--window WxH] [--from N] [--to N] [--overwrite]
//
// Writes <outdir>/s01.png ... one per step, taken after the step's animations settle (3.3 s).
// --window sets the browser window (default 1920x1080). Try a non-16:9 one, e.g. --window 2560x1080 (ultrawide), to
// catch content that clips or neighboring zones that peek in when the window isn't 16:9.
// Then: python3 sheet.py <outdir>  for contact sheets (the keep-clear box outlined).
// Existing screenshots are never replaced unless --overwrite is given (e.g. to re-shoot a few steps with --from/--to).
//
// Why a copy with a charset: a local file opened without <meta charset> can render arrows and curly quotes as
// mojibake. Why ArrowRight from one load: changing only location.hash doesn't reload the page.
const fs = require('fs'), path = require('path');
const { launchWebkit } = require('./pw.cjs');
const { tempBeside, guardOutputs } = require('./files.cjs');

(async () => {
  const [file, out, ...rest] = process.argv.slice(2);
  if (!file || !out) { console.error('usage: node shoot.cjs <index.html> <outdir> [--window WxH] [--from N] [--to N] [--overwrite]'); process.exit(1); }
  const wi = rest.indexOf('--window'), win = wi >= 0 ? String(rest[wi + 1]).split('x').map(Number) : [1920, 1080];
  if (!(win[0] > 0 && win[1] > 0)) { console.error('--window takes WxH, e.g. --window 2560x1080'); process.exit(1); }
  const wide = wi >= 0;
  const num = f => { const i = rest.indexOf(f); return i >= 0 ? +rest[i + 1] : null; };
  const from = num('--from') || 1, toArg = num('--to');
  const src = path.resolve(file), dir = path.dirname(src);
  const preview = tempBeside(dir, `.shoot-${process.pid}.html`, '<meta charset="utf-8">\n' + fs.readFileSync(src, 'utf8'));

  const b = await launchWebkit();
  const p = await b.newPage({ viewport: { width: win[0], height: win[1] } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + preview);
  await p.waitForFunction(() => !document.getElementById('loading') || document.getElementById('loading').classList.contains('error'), null, { timeout: 15000 }).catch(() => {});
  const stuck = await p.evaluate(() => { const l = document.getElementById('loading'); return l ? l.textContent : ''; });
  if (stuck) { console.error(`the board didn't start: ${stuck}`); await b.close(); process.exit(1); }
  await p.waitForTimeout(500);
  const n = await p.evaluate(() => +document.getElementById('num').textContent.split('/')[1]);
  const to = Math.min(toArg || n, n);
  const shotPath = i => path.join(out, `${wide ? 'w' : 's'}${String(i).padStart(2, '0')}.png`);
  const planned = [];
  for (let i = from; i <= to; i++) planned.push(shotPath(i));
  guardOutputs(planned, rest.includes('--overwrite'));
  fs.mkdirSync(out, { recursive: true });
  for (let i = 1; i <= to; i++) {
    if (i >= from) {
      await p.waitForTimeout(3300);
      await p.screenshot({ path: shotPath(i) });
    }
    await p.keyboard.press('ArrowRight');
    if (i < from) await p.waitForTimeout(150);
  }
  console.log(`steps: ${n} · shot ${from}-${to} into ${out} · page errors: ${errs.length ? errs.join(' | ') : 'none'}`);
  await b.close();
})();
