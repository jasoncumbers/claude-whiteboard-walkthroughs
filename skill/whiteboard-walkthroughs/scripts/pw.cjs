// Finds Playwright for the scripts, or says how to install it and exits. Playwright is optional: boards work without
// it; only shoot.cjs, check.cjs and render.cjs need it. Every browser it starts is headless (no window opens).
//
// Where it looks: the folder setup.sh installs into (outside the skill folder, so reinstalling or updating the skill
// never deletes it), then NODE_PATH and any node_modules above this folder, then the global npm folder.
const path = require('path'), os = require('os');
const { execSync } = require('child_process');

const DEPS = path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'whiteboard-walkthroughs');

function loadPlaywright() {
  const tries = [path.join(DEPS, 'node_modules', 'playwright'), 'playwright'];
  try { tries.push(path.join(execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(), 'playwright')); } catch (e) {}
  for (const t of tries) { try { return require(t); } catch (e) {} }
  console.error(`Playwright isn't installed. These scripts need Node 18+ and Playwright's WebKit browser. Run once:

  "${path.join(__dirname, 'setup.sh')}"

It installs into ${DEPS} (outside the skill folder).
(Already have Playwright somewhere? Run with NODE_PATH=/path/to/node_modules instead.)`);
  process.exit(2);
}

// Launch headless WebKit, or explain what's missing.
async function launchWebkit() {
  const { webkit } = loadPlaywright();
  try { return await webkit.launch({ headless: true }); }
  catch (e) {
    console.error(`Playwright is installed but its WebKit browser isn't. Run:\n\n  "${path.join(__dirname, 'setup.sh')}"\n\n(${String(e.message).split('\n')[0]})`);
    process.exit(2);
  }
}

module.exports = { loadPlaywright, launchWebkit, DEPS };
