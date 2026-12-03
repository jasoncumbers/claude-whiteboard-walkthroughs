# whiteboard-walkthroughs: hand-drawn explainer boards for your videos

Tell Claude Code what your video explains, and it builds a hand-drawn whiteboard you click through while you
record. Each click draws the next piece (sketchy boxes, arrows, stick figures, doodles) or flies the camera to the
next part of one big board. You get a plain HTML folder: open it in a browser, go full screen, hit record.

- **Draws what you say:** a library of doodles (laptop, lock, rocket, house, …) and posable stick figures, so "the
  server" is a drawing, not a labeled box.
- **Live tools:** zoom, pan, and mark up the board mid-recording with a pen, marker, text and eraser.
- **Checks itself:** an optional headless check measures every step for text too small to read, things cut off at
  the edge, words running into drawings, and anything under your webcam overlay.
- **Or renders itself:** optionally turn the board into video timed to your voiceover. A vertical (phone) version is
  possible too, for boards laid out with phone screens in mind.
- **Easy to restyle:** dark board and white ink by default; colors and fonts are a handful of CSS variables.

Built by Jason Cumbers.

## Install

Requires [Claude Code](https://claude.com/claude-code). macOS or Linux.

```bash
git clone https://github.com/jasoncumbers/claude-whiteboard-walkthroughs.git
cd claude-whiteboard-walkthroughs
./install.sh
```

This copies one folder: `~/.claude/skills/whiteboard-walkthroughs/` (or into `$CLAUDE_CONFIG_DIR` if you set it).

That's all a board needs. For the optional check, screenshots and video rendering, install Node 18+, then run once:

```bash
~/.claude/skills/whiteboard-walkthroughs/scripts/setup.sh
```

It installs Playwright and its headless WebKit into `~/.local/share/whiteboard-walkthroughs`, outside the skill
folder, so updating the skill keeps it.

Contact sheets also need Pillow (`python3 -m pip install pillow`), and rendering needs `ffmpeg`.

## Use

In a new Claude Code session, in your video's project folder:

```
build a whiteboard walkthrough for my video on how compound interest works
whiteboard for the video: the 4 steps of our onboarding, from this script: <paste>
build the whiteboard from transcript.json and render it timed to my voiceover
```

Boards land in `./whiteboards/<name>/index.html`. To see the included example (laid out for a 16:9 screen) first:

```bash
~/.claude/skills/whiteboard-walkthroughs/scripts/new-board.sh ./whiteboards/example --example
open ./whiteboards/example/index.html   # or open it in any browser
```

Controls: → / space / click next · ← back · pinch or ⌘-scroll zoom · drag pan · P pen · M marker · T text ·
E eraser · H hide toolbars · F full screen. The full reference is in
[`skill/whiteboard-walkthroughs/SKILL.md`](skill/whiteboard-walkthroughs/SKILL.md).

## Uninstall

```bash
./uninstall.sh
```

Boards you made stay where they are. If you ran `setup.sh`, delete `~/.local/share/whiteboard-walkthroughs` too.

## License

MIT. See [LICENSE](LICENSE). Uses [rough.js](https://roughjs.com) (MIT) from a CDN and the
[Caveat](https://fonts.google.com/specimen/Caveat) font (SIL Open Font License) from Google Fonts.
