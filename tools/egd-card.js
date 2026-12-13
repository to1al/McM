// tools/egd-card.js: saved EGD "Tournament card" page (.html) → EGD results file in tests/fixtures/private/<TC>.egd.txt (the page's plain-text wall list). Usage: node tools/egd-card.js <page.html>...
'use strict';
const fs = require('fs'), path = require('path');

const OUT = path.join(__dirname, '..', 'tests', 'fixtures', 'private');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const unescape = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) =>
  e[0] !== '#' ? (ENT[e] ?? m) : String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)));

function convert(file) {
  const html = fs.readFileSync(file, 'utf8');
  const m = html.match(/id=.wallist_simple[^>]*>\s*<pre[^>]*>([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('no plain-text wall list in ' + file);
  const text = unescape(m[1].replace(/<[^>]+>/g, ''));
  const tc = (text.match(/;\s*TC\[(\w+)\]/) || [])[1];
  if (!tc) throw new Error('no TC[...] in ' + file);
  // latin1, as tests/real.js reads it: characters outside it become '?' (names only).
  const out = path.join(OUT, tc + '.egd.txt');
  fs.writeFileSync(out, Buffer.from(text.replace(/[^\x00-\xff]/g, '?').replace(/\r?\n/g, '\n'), 'latin1'));
  return out;
}

for (const f of process.argv.slice(2)) console.log(path.basename(convert(f)) + '  ←  ' + path.basename(f));
