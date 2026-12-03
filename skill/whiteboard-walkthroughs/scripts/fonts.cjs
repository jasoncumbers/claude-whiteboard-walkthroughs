// The board's hand font must really be loaded before anything is measured or filmed. The engine builds itself after
// 3 s whether or not its web font arrived (offline, a misspelled name), and then every line is set in a fallback font:
// a render would look wrong and every width check would measure the wrong letters. document.fonts.check() can't tell
// (WebKit answers true for a family the page never got), so this looks for a loaded face of the family at every weight
// the board's words use. A board that loads no web font (the font link deleted) uses system fonts and always passes.
// Shared by render.cjs and check.cjs:
//   const missing = await page.evaluate(handFontMissing)   // '' when fine, else what's missing
module.exports.handFontMissing = () => {
  const name = s => String(s).split(',')[0].replace(/["']/g, '').trim();
  const fam = name(getComputedStyle(document.documentElement).getPropertyValue('--hand') || '');
  const asks = !!document.querySelector('link[data-hand-font]');
  const faces = [...document.fonts].filter(f => name(f.family).toLowerCase() === fam.toLowerCase());
  if (!faces.length) return asks ? `${fam || 'the hand font'} (the page asks for it, but no face of it loaded: offline?)` : '';
  const texts = [...document.querySelectorAll('#w text:not([data-badge])')]
    .filter(t => name(t.getAttribute('font-family') || '').toLowerCase() === fam.toLowerCase());
  const used = new Set(texts.map(t => Number(getComputedStyle(t).fontWeight) || 400));
  if (!used.size) used.add(400);
  const covers = (f, w) => {
    const [a, b = a] = String(f.weight).trim().split(/\s+/).map(x => ({ normal: 400, bold: 700 }[x] || Number(x)));
    return w >= a && w <= b;
  };
  const loaded = faces.filter(f => f.status === 'loaded');
  const missing = [...used].filter(w => !loaded.some(f => covers(f, w)));
  return missing.length ? `${fam} ${missing.join(', ')}` : '';
};
