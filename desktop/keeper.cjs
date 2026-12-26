// Keeps small things in files, so that neither a crash nor a full disk can take them. A file is written beside the old one
// and then changes places with it; the one before stays as a spare. Plain Node, so that it can be tested without a window.
const {
  closeSync,
  copyFileSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  writeSync,
} = require('node:fs');
const { dirname } = require('node:path');

/** What this very file holds, if it is whole. */
function whole(file) {
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : undefined;
  } catch {
    return undefined;
  }
}

/** What was kept, or the one before if that is broken, or nothing. */
const read = (file) => whole(file) ?? whole(file + '.spare');

/** True when it is safely down. */
function write(file, kept) {
  try {
    mkdirSync(dirname(file), { recursive: true });
    const fresh = file + '.new';
    const handle = openSync(fresh, 'w');
    writeSync(handle, JSON.stringify(kept));
    fsyncSync(handle);
    closeSync(handle);
    // Only a whole one may become the spare.
    if (whole(file)) copyFileSync(file, file + '.spare');
    renameSync(fresh, file);
    return true;
  } catch {
    return false;
  }
}

module.exports = { read, write };
