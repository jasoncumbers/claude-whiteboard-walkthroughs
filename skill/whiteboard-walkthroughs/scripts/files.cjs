// File safety shared by the scripts: they never replace a file without being told to.
const fs = require('fs'), path = require('path');

// A temporary copy of the board beside it (so its relative files load), created only if no file has that name.
// Removed when the script exits. Returns its path.
function tempBeside(dir, name, content) {
  const p = path.join(dir, name);
  try { fs.writeFileSync(p, content, { flag: 'wx' }); }
  catch (e) {
    if (e.code !== 'EEXIST') throw e;
    console.error(`${p} already exists (left from an interrupted run?). Nothing was written. Move or delete it, then run again.`);
    process.exit(1);
  }
  process.on('exit', () => { try { fs.unlinkSync(p); } catch (e) {} });
  return p;
}

// Stops before writing anything if any output file already exists, unless overwrite is set (--overwrite).
function guardOutputs(paths, overwrite) {
  if (overwrite) return;
  const taken = paths.filter(p => fs.existsSync(p));
  if (!taken.length) return;
  console.error(`Refusing to overwrite ${taken.length} existing file(s), e.g.\n  ${taken.slice(0, 3).join('\n  ')}\n` +
    'Nothing was written. Use a new output folder, or add --overwrite to replace them.');
  process.exit(1);
}

module.exports = { tempBeside, guardOutputs };
