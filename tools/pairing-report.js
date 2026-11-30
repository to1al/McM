// tools/pairing-report.js: print our pairing vs the real one, round by round, for an EGD results file. Run: node tools/pairing-report.js [tests/fixtures/private/X.egd.txt] (real files are kept out of git).
'use strict';
const fs = require('fs'), path = require('path');
['mm', 'matching', 'pairing'].forEach(f => require('../src/core/' + f + '.js'));
const { parse } = require('../tests/egd-results');
const { replay } = require('../tests/replay');

const file = process.argv[2] || path.join(__dirname, '..', 'tests', 'fixtures', 'private', 'T261031D.egd.txt');
const parsed = parse(fs.readFileSync(file, 'latin1'));
const KEYS = ['rematches', 'mmsDiffSum', 'mmsDiffSq', 'mmsDiffMax', 'unequal', 'sameClub', 'sameCountry', 'colourBad'];
console.log(parsed.header.EV + ' (' + parsed.players.length + ' players)\n');
console.log('round  n   ' + KEYS.map(k => k.padStart(11)).join(''));
const tot = { real: {}, ours: {} };
for (const r of replay(parsed)) {
  for (const who of ['real', 'ours']) {
    console.log((who === 'real' ? String(r.round).padStart(3) + String(r.n).padStart(5) + ' real' : '          ours') + KEYS.map(k => String(r[who][k]).padStart(11)).join(''));
    KEYS.forEach(k => { tot[who][k] = (tot[who][k] || 0) + r[who][k]; });
  }
}
console.log('\ntotal real' + KEYS.map(k => String(tot.real[k]).padStart(11)).join(''));
console.log('total ours' + KEYS.map(k => String(tot.ours[k]).padStart(11)).join(''));
