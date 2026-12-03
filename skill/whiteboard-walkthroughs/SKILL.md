---
name: whiteboard-walkthroughs
description: Build a hand-drawn, click-through whiteboard for a YouTube video (or any screen recording) — one big sketchy board seen through a 16:9 camera that draws the next piece or flies to the next zone on each click, with zoom, pan and live markup (pen, marker, text, eraser). Output is a local HTML folder you open in a browser and screen-record. Can also render the board to video timed to a transcript, with a vertical phone version. Use when the user says "whiteboard walkthrough", "build the visuals for my video", "whiteboard for the video", "walk viewers through X on screen", "Excalidraw-style explainer", "graphics I can click through while I record", "build the whiteboard from the transcript", "render the whiteboard timed to my voiceover". NOT for slide decks, thumbnails, or editing footage.
---

# Whiteboard walkthroughs

One large board made of 1920 × 1080 zones, seen through a 1920 × 1080 camera. Each click either **draws the next
piece** (sketchy boxes stroke themselves in, figures and doodles pop on, checks and crosses get drawn) or **flies the
camera** to the next zone. Two ways to use it, one engine:

- **Live:** the user opens the board in a browser, clicks through it while screen-recording, and can zoom, pan and
  mark it up.
- **Rendered:** after recording the voiceover, the board is rendered to video with every step firing on the word that
  introduces it (needs Node, Playwright and ffmpeg; see *Render from a transcript*).

Paths below are relative to this skill's folder (where this file is).

## Files

- `template/index.html` — the starter board page. The only file a board's author edits: `<title>`, the look (CSS
  variables), and the storyboard (`frames` + `build`).
- `template/engine.js` — the engine (camera, zones, reveal animations, drawing helpers, markup tools). Never edit it
  per board.
- `template/cast.js` — the drawing library: doodles (`Doodle`), stick figures (`Fig`), a robot head (`Bot`).
- `example/index.html` — a complete made-up example: "How a website loads in 5 steps". Read it before writing a board.
- `scripts/new-board.sh` — copies the starter (or `--example`) plus engine and cast into a new folder.
- `scripts/shoot.cjs`, `check.cjs`, `render.cjs` — optional headless checks and rendering (Node + Playwright).
- `scripts/setup.sh` — installs Playwright and WebKit once, outside the skill folder.
- `scripts/sheet.py` — optional contact sheets of the screenshots (Pillow).

## Workflow

1. **Content first.** Agree the order of ideas with the user in plain words: what the viewer needs, in what order.
   One idea per zone.
2. **Make the board folder** in the user's project, by default `./whiteboards/<slug>/`:
   `scripts/new-board.sh ./whiteboards/<slug>` (add `--example` to start from the example). If any file it
   would write (`index.html`, `engine.js`, `cast.js`) already exists there, it stops and copies nothing.
3. **Lay out the grid.** Set `cols` and `rows` to what the video needs. Zone (c, r) is at `X(c) = 240 + 2160c`,
   `Y(r) = 240 + 1320r`. Put a sequence in snake order (left to right, then right to left underneath) so arrows
   between zones stay short. The built-in `F.all` frame is a whole-board zoom-out: a map moment at the end.
4. **Write `build()` as a storyboard** (API below). Every `step()` is one click. Comment each step with the line of
   script it goes with.
5. **Verify.** Open the page yourself if you can render it; if Node and Playwright are available, run
   `node scripts/check.cjs <board>/index.html <outdir> --shots` and look at the frames it saves (and
   `python3 scripts/sheet.py <outdir> --both` for contact sheets if Pillow is installed). Fix the storyboard until
   every step passes. Without Playwright, say the board is unchecked and ask the user to click through it once.
6. **Hand it over:** give the full path to `index.html`, tell the user to open it in a browser, and give them the
   controls below. Publishing it somewhere (a static host, a Claude artifact with `engine.js` and `cast.js` as extra
   files) is optional; the local folder is the deliverable.

## Layout guidance

- **Readable text.** A zone fills the 1920 × 1080 frame at 1:1, so board pixels are screen pixels. Body text around
  44–64 px and titles around 72 px read well on a laptop; `check.cjs` flags anything under 24 px by default
  (`--min-text` to change it). Whole-board zoom-outs are for orientation, not for reading.
- **Prefer drawings to labels.** When the script names a concrete thing, try a `Doodle` of it, and use `Fig` for
  people. If the library lacks it, add a doodle to this board's `cast.js` (strokes in its own box, absolute
  M/L/C/Q/Z commands only, a palette fill key) and screenshot it before use.
- **Group ideas into clusters.** Give each zone a few clusters, one idea each, each started with `group('A')`. A
  simple grid: leave about 100 px of margin, split the remaining width into two columns with a gutter between, and
  leave clear space between clusters so they read as separate. If a keep-clear box is set, keep the columns to its
  left (or above it). Clusters matter most for phone clips, where the phone camera frames one cluster at a time; a
  caption or row of boxes spanning the whole zone can't be framed on a tall screen.
- **Open each zone with substance.** Draw a zone's title together with its first cluster, so no step shows a lone
  title or an empty shape.
- **Size text from the font.** The default hand font (Caveat) runs about 0.35 × font size per character, up to 0.42
  for wide letters: at 48 px a 700 px box holds about 34 characters a line (700 ÷ (0.42 × 48)). Measure again if you
  change `--hand`.
- **Keep-clear box.** If the user records with a webcam overlay, set `<meta name="keep-clear" content="x0,y0,x1,y1">`
  to that part of the 1920 × 1080 frame. `safe: 1` frames fit their content to its left, and `check.cjs` flags
  anything inside it.
- **Style** is the user's call. The defaults lean sketchy and informal (rough strokes, colored side notes, numbered
  badges); change the CSS variables and the storyboard to taste.

## Storyboard API (inside `build(b)`)

Destructure what you need: `build({ step, zone, T, Rr, … }) { … }`.

| Call | Does |
|---|---|
| `step(F.zone)` or `step('zone')` | New click. With a new frame, the camera flies there and this step's items wait 1.2 s for it. `step()` with no frame = new click, same camera. |
| `zone(c, r)` / `abs()` | Following coordinates are relative to zone (c, r) and belong to it / absolute board coordinates. |
| `group('A')` | The following items are one cluster (what a phone camera frames whole). `zone()` resets it. |
| `wait(t)` / `delay(t)` | Stagger: the next items start `t` seconds later within this click / set the delay outright. |
| `Title(num, text, pal)` | Badge (if `num`) + 72 px title + hand-drawn underline in the palette pair's line color. `null` num = no badge. |
| `T(x, y, str, {size, w, fill, anchor, rot, lh, count})` | Handwritten text; `\n` makes lines; `count: N` counts up from 0. |
| `Rr(x, y, w, h, {fill, dash, stroke, sw})` | Sketchy rectangle that draws itself. `fill` is a palette key, `'card'`/`'white'`, or a color. `dash: [10, 8]` = an "unconfirmed" look. |
| `Ln`, `Path(pts)`, `Ar(pts, {head, sw, dash})`, `Ell` | Line, polyline, arrow (keep to straight segments), ellipse (a red scribble circle unless filled). |
| `Ck(x, y, size)` / `Xx(x, y, size)` | Hand-drawn check / cross. |
| `Doodle(name, x, y, w, {flip, fill})` | A library doodle, `w` px wide. Names: see `DOODLES` in `cast.js` (laptop, phone, lock, envelope, rocket, house, tree, …). |
| `Fig(x, y, h, {pose, face, hair, shirt, flip})` | A stick figure standing on (x, y). Poses: stand, wave, point, cheer, shrug, think, armsCrossed, walk, run, sit, swim, hold, carry. Faces: happy, confident, neutral, sad, surprised, angry, determined. Returns hand positions. |
| `Bot(cx, cy, w, {fill, still})` | A robot head, for an AI or assistant. Bobs gently unless `still`. |
| `Bd(cx, cy, r, fill, {angry, bob})` | A round smiley, for a face on an object when that's the joke. |
| `Img(x, y, w, h, 'logo.png')` | An image file beside the page (your logo, a screenshot). Checks treat images as decoration. |
| `tag(el, ['c,r', …])` | Shown only when all listed zones are on screen (arrows between zones). |
| `fx(el, 'dimmed')` | Adds a class from this step on (e.g. dim what didn't make the cut). |
| `C`, `P`, `F`, `X`, `Y` | Colors (`C.ink`, `C.pen`, `C.muted`, `C.alert`, `C.card`, `C.paper`), palette pairs (`P.yellow` = `[fill, line]`; yellow, green, purple, orange, pink, blue), frames, zone origins. |
| `E`, `put`, `prep`, `rc()`, `at(x, y)` | Low level: build any SVG element and add it as a step item. |

Frames: `Z(c, r)` is one zone at 1:1. Custom: `{x, y, w, h, safe: 1, map: 1, zones: ['c,r', …]}`; `zones: '*'` shows
the whole board, `map: 1` tells `check.cjs` the frame is a map moment (no text floor).

## The look (all CSS variables, in the board's `index.html`)

`--paper` (board), `--card` (white fills), `--ink` (words, outlines), `--pen` (arrows), `--muted` (side notes),
`--alert` (crosses), six palette pairs (`--yellow` / `--yellow-line`, …), `--hand` (the board's font), `--badge`
(badge numbers), `--ui` (toolbar). The default is a dark board with white ink. For a light board, swap `--paper` and
`--card` to light colors, `--ink` to near-black, and the palette fills to light tints. The hand font loads from Google
Fonts (Caveat, open license); delete the `data-hand-font` link to use system fonts only, offline.

## Render from a transcript (optional: Node, Playwright, ffmpeg)

1. From a word-timestamped transcript of the voiceover, pick the spans worth drawing. One `step()` per spoken beat;
   comment each step with the phrase that fires it.
2. Write `<clip>.steps.json`: `{ "hash": <opening step>, "duration": s, "steps": [{ "at": s }, …] }`. A step that
   flies to a new zone fires **1.2 s before** its word (its items wait 1.2 s for the camera); any other step about
   0.15 s before. A clip that opens on a new zone needs 1.2 s of lead-in or it shows a blank board.
3. Check first: `node scripts/check.cjs <index.html> <outdir> --shots` (add `--phone WxH` for vertical clips: the
   box the board fills in your vertical layout, e.g. `1080x1920` full frame). A board laid out for TV alone usually
   fails a tall phone box as "sparse": its clusters are wide and short. If phone clips matter, lay clusters out
   taller (about as tall as they are wide) from the start. The included example is laid out for TV only.
4. Render: `node scripts/render.cjs <index.html> <clip.steps.json> <out.mov>` (ProRes; `.mp4` for H.264). Add
   `--phone 1080x1920` for a vertical version with its own camera that frames each step's cluster. Frames are rendered
   on a simulated clock, so slow capture doesn't affect timing. Outputs are never overwritten.
5. Spot-check timing: grab a frame shortly before and after a few cue words and confirm each item appears on cue.

## Setup for the scripts

The boards need nothing but a browser. The scripts need Node 18+ and Playwright's WebKit, installed once with
`scripts/setup.sh`. It installs into `${XDG_DATA_HOME:-~/.local/share}/whiteboard-walkthroughs`, outside the skill
folder, so updating the skill keeps it; `scripts/pw.cjs` looks there first, then `NODE_PATH`, then global npm.

`sheet.py` needs Pillow (`python3 -m pip install pillow`); `render.cjs` needs `ffmpeg`. Each script says what's missing
and exits if a dependency isn't there. Every browser the scripts start is headless: no window opens.

No script replaces an existing file silently. `render.cjs` refuses an output that exists. `shoot.cjs`, `check.cjs`
and `sheet.py` stop before writing anything if any of their output files already exist; add `--overwrite` to replace
them (e.g. re-shooting a few steps with `--from`/`--to`). Temporary copies of the board are created beside it only
under a name no file has, and removed when the script ends.

## Browser notes

- Move things between positions with a `requestAnimationFrame` tween on the SVG `transform` attribute: CSS transitions
  on SVG transforms drift in Safari. CSS transforms are fine for one-shot entrances.
- The stage is never clipped (`overflow: visible`), since a browser window is rarely exactly 16:9. Zone hiding keeps
  neighboring zones from peeking in; during a flight both zones show, then the old one hides after 1.4 s.
- rough.js loads from jsDelivr (`roughjs@4.6.6`). For offline use, download `bundled/rough.js` beside the page and
  point the `<script>` at it.
- The board builds only after its fonts load (titles measure their own width for the underline).
- Safari's pinch sends `gesturestart`/`gesturechange`, not ctrl+wheel. Both are handled.

## Tell the user (controls + recording)

- **Present:** → / space / click = next · ← = back · pinch or ⌘-scroll = zoom · drag or two-finger scroll = pan ·
  0 / Esc = snap back to the planned view · `#s7` in the URL opens at step 7.
- **Mark up:** P pen · M marker · T text (click, type, Enter) · E eraser · 1–4 colors · ⌘Z undo · X clear all ·
  V back to presenting. Marks stick to the board, zoom with it, and stay until X.
- **Record:** browser full screen (F), toolbars hidden (H; the keys still work), then screen-record the display.
