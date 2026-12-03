#!/usr/bin/env python3
"""Contact sheets of a board's steps, so you (or Claude) can review a whole board in a few images.

    python3 sheet.py <outdir> [s05 s12 ...]                # shoot.cjs output: 6 frames per sheet
    python3 sheet.py <checkdir> --both [s05 s12 ...]       # check.cjs --shots output: TV and phone frames side by side
    python3 sheet.py <outdir> --keep-clear x0,y0,x1,y1     # outline a keep-clear box (check.cjs records the board's own)

Sheets land in <outdir>/sheet-N.png (or both-N.png). Existing sheets are never replaced unless --overwrite is given.
Needs Pillow: python3 -m pip install pillow
"""
import glob, json, os, sys

try:
    from PIL import Image, ImageDraw
except ImportError:
    sys.exit('sheet.py needs Pillow. Install it with:  python3 -m pip install pillow')

OUTLINE = (255, 0, 140)


def save_all(sheets):
    """Write [(path, image), ...], refusing before writing anything if any path exists (unless --overwrite)."""
    taken = [p for p, _ in sheets if os.path.exists(p)]
    if taken and '--overwrite' not in sys.argv:
        sys.exit(f'Refusing to overwrite {len(taken)} existing sheet(s), e.g. {taken[0]}. Nothing was written. '
                 'Delete them, or add --overwrite to replace them.')
    for p, im in sheets:
        im.save(p)
        print(p)


def keep_clear(out):
    if '--keep-clear' in sys.argv:
        return tuple(int(float(v)) for v in sys.argv[sys.argv.index('--keep-clear') + 1].split(','))
    rep = os.path.join(out, 'report.json')
    if os.path.exists(rep):
        data = json.load(open(rep))
        if isinstance(data, dict) and data.get('keepClear'):
            return tuple(int(v) for v in data['keepClear'])
    return None


def names_from_args():
    skip, out = False, []
    for a in sys.argv[2:]:
        if skip:
            skip = False
            continue
        if a == '--keep-clear':
            skip = True
            continue
        if not a.startswith('--'):
            out.append(a)
    return out


def both(out, names, kc):
    """One row per step: TV, then each phone box, at the same height, with check.cjs's verdict under it."""
    rep_path = os.path.join(out, 'report.json')
    if not os.path.exists(rep_path):
        sys.exit(f'no report.json in {out}: run check.cjs <board> {out} --shots first')
    data = json.load(open(rep_path))
    rows_in = data['steps'] if isinstance(data, dict) else data
    rep = {f"s{r['step']:02d}": r for r in rows_in}
    boxes = ['tv'] + sorted(d for d in os.listdir(out) if d.startswith('phone-'))
    steps = names or sorted(rep)
    H = 300
    rows = []
    for st in steps:
        ims = []
        for b in boxes:
            f = os.path.join(out, b, st + '.png')
            if not os.path.exists(f):
                continue
            im = Image.open(f).convert('RGB')
            if b == 'tv' and kc:
                ImageDraw.Draw(im).rectangle(kc, outline=OUTLINE, width=5)
            im = im.resize((round(im.width * H / im.height), H))
            ims.append(im)
        if not ims:
            continue
        r = rep.get(st, {})
        verdict = ('PASS' if r.get('ok') else 'FAIL') + '  ' + '  |  '.join(
            f"{k.replace('phone-', '')}: {', '.join(v) or 'ok'}" for k, v in r.get('problems', {}).items())
        row = Image.new('RGB', (sum(i.width for i in ims) + 12 * len(ims) + 60, H + 34), (150, 150, 150))
        x = 60
        for i in ims:
            row.paste(i, (x, 0))
            x += i.width + 12
        d = ImageDraw.Draw(row)
        d.text((8, 8), st, fill=(255, 255, 255))
        d.text((64, H + 10), verdict[:230], fill=(255, 255, 255) if r.get('ok') else (255, 220, 220))
        rows.append(row)
    if not rows:
        sys.exit(f'no frames in {out}/tv: run check.cjs with --shots first')
    sheets = []
    for k in range(0, len(rows), 4):
        chunk = rows[k:k + 4]
        sheet = Image.new('RGB', (max(r.width for r in chunk), sum(r.height + 8 for r in chunk)), (110, 110, 110))
        y = 0
        for r in chunk:
            sheet.paste(r, (0, y))
            y += r.height + 8
        sheets.append((os.path.join(out, f'both-{k // 4 + 1}.png'), sheet))
    save_all(sheets)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out = sys.argv[1]
    kc = keep_clear(out)
    names = names_from_args()
    if '--both' in sys.argv:
        return both(out, names, kc)
    files = [os.path.join(out, n if n.endswith('.png') else n + '.png') for n in names] or \
        sorted(f for f in glob.glob(os.path.join(out, '*.png')) if not os.path.basename(f).startswith(('sheet-', 'both-')))
    if not files:
        sys.exit(f'no PNG frames in {out}: run shoot.cjs first')
    tiles = []
    for f in files:
        im = Image.open(f).convert('RGB')
        if im.size == (1920, 1080) and kc:
            ImageDraw.Draw(im).rectangle(kc, outline=OUTLINE, width=5)
        im.thumbnail((960, 540))
        tile = Image.new('RGB', (960, 540), (120, 120, 120))
        tile.paste(im, (0, 0))
        ImageDraw.Draw(tile).text((8, 8), os.path.basename(f), fill=OUTLINE)
        tiles.append(tile)
    sheets = []
    for k in range(0, len(tiles), 6):
        chunk = tiles[k:k + 6]
        rows = (len(chunk) + 1) // 2
        sheet = Image.new('RGB', (1930, 550 * rows), (150, 150, 150))
        for i, t in enumerate(chunk):
            sheet.paste(t, ((i % 2) * 970, (i // 2) * 550))
        sheets.append((os.path.join(out, f'sheet-{k // 6 + 1}.png'), sheet))
    save_all(sheets)


if __name__ == '__main__':
    main()
