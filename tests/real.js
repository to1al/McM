// tests/real.js: real tournament results are kept out of git (tests/fixtures/private/, see .gitignore): tests that need them run when the files are there and are skipped (with a note) when not. Exports: real(name) → parsed | null, realTest(title, names, fn), DIR.
'use strict';
const fs = require('fs'), path = require('path');
const { parse } = require('./egd-results');

const DIR = path.join(__dirname, 'fixtures', 'private');

/** An EGD results file from the private folder, parsed; null if it is not on this computer. */
function real(name) {
  const f = path.join(DIR, name + '.egd.txt');
  return fs.existsSync(f) ? parse(fs.readFileSync(f, 'latin1')) : null;
}

/** A test that needs real tournaments: fn(...parsed) runs only when every file is present. */
function realTest(title, names, fn) {
  test(title, () => {
    const ps = names.map(real);
    if (ps.some(p => !p)) { console.log('  skip (real tournament file not on this computer): ' + title); return; }
    return fn(...ps);
  });
}

module.exports = { real, realTest, DIR };
