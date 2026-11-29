// tests/registration.test.js: core/zip.js, core/egd-list.js (real EGD lines) and core/import-reg.js (real go-tournaments.eu page).
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const fx = f => path.join(__dirname, 'fixtures', f);

/** Minimal one-file zip (local header + central directory + end record), deflated. */
function makeZip(name, content) {
  const data = zlib.deflateRawSync(Buffer.from(content)), nb = Buffer.from(name);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(Buffer.byteLength(content), 22); local.writeUInt16LE(nb.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10);
  cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(Buffer.byteLength(content), 24); cen.writeUInt16LE(nb.length, 28); cen.writeUInt32LE(0, 42);
  const cdOff = 30 + nb.length + data.length, end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + nb.length, 12); end.writeUInt32LE(cdOff, 16);
  return Buffer.concat([local, nb, data, cen, nb, end]);
}

test('zip: finds the file and its deflated data', () => {
  const z = makeZip('allworld_lp.html', 'hello EGD');
  const e = MM.zip.entries(new Uint8Array(z));
  assert.strictEqual(e.length, 1); assert.strictEqual(e[0].name, 'allworld_lp.html'); assert.strictEqual(e[0].method, 8);
  assert.strictEqual(zlib.inflateRawSync(Buffer.from(e[0].data)).toString(), 'hello EGD');
  assert.throws(() => MM.zip.entries(new Uint8Array(100)), /not a zip/);
});

const egdText = fs.readFileSync(fx('egd-list-sample.html'), 'utf8');
const ix = MM.egdList.index(MM.egdList.parse(egdText));

test('EGD list: parses real rows (UTF-8, "_" in names, 38k, empty last tournament, placeholder skipped)', () => {
  const l = MM.egdList.parse(egdText);
  assert.strictEqual(l.date, '28 Nov 2026');
  assert.strictEqual(l.players.length, 33); assert.strictEqual(l.skipped, 2, 'two "- -" placeholder rows');
  const by = n => l.players.find(p => (p.last + ' ' + p.first).startsWith(n));
  assert.deepStrictEqual(by('Kubes'), { pin: '29125479', last: 'Kubes', first: 'Matyas', country: 'CZ', club: 'APmG', rank: '8k', gor: 1317, tournaments: 38, lastT: 'T261121G' });
  assert.strictEqual(by('Delacroix').first, 'Noé');
  assert.strictEqual(by('Aagren Thune').first, 'Anders');
  assert.strictEqual(by('Mahmood').rank, '38k');
  assert.strictEqual(by('Benedict').lastT, '');
  assert.throws(() => MM.egdList.parse('<html>nothing</html>'), /no EGD players/);
});

test('EGD list: type-ahead search (any word order, accents, PIN, typed rank ignored)', () => {
  const names = r => r.map(p => p.last + ' ' + p.first);
  assert.deepStrictEqual(names(MM.egdList.search(ix, 'kube mat')), ['Kubes Matyas']);
  assert.deepStrictEqual(names(MM.egdList.search(ix, 'matyáš kubeš 8k')), ['Kubes Matyas']);
  const k = MM.egdList.search(ix, 'kowal');
  assert.ok(k.length >= 5 && k.every(p => p.last === 'Kowalczyk'));
  assert.ok(k[0].gor >= k[1].gor, 'stronger (active) first');
  assert.deepStrictEqual(names(MM.egdList.search(ix, '2912547')), ['Kubes Matyas']);
  assert.deepStrictEqual(MM.egdList.search(ix, ''), []);
  assert.strictEqual(MM.egdList.findPin(ix, '29949643').last, 'Sip');
  assert.deepStrictEqual(MM.egdList.toPlayer(MM.egdList.findPin(ix, '29949643')),
    { last: 'Sip', first: 'Edgar', rank: '17k', club: 'APmG', country: 'CZ', egd: '29949643', rating: 467 });
});

const regHtml = fs.readFileSync(fx('registration-sample.reg.html'), 'utf8');

test('registration page: 22 rows, native names, PIN, GoR, country codes', () => {
  assert.ok(MM.importReg.isFormat(regHtml));
  const rows = MM.importReg.parse(regHtml);
  assert.strictEqual(rows.length, 22);
  assert.deepStrictEqual([rows[0].last, rows[0].first, rows[0].country, rows[0].rank], ['Sýkora', 'Adam', 'CZ', '']);
  const kubes = rows[9];
  assert.deepStrictEqual([kubes.last, kubes.first, kubes.rank, kubes.rating, kubes.pin, kubes.club], ['Kubeš', 'Matyáš', '8k', 1305, '29125479', 'APmG']);
  assert.strictEqual(rows[20].rank, '21k'); assert.strictEqual(rows[20].rating, -115);
  assert.strictEqual(rows[8].country, '', 'Jelinkova: no country given');
  assert.strictEqual(MM.importReg.country('Slovakia'), 'SK'); assert.strictEqual(MM.importReg.country('Narnia'), '');
});

test('registration import: every problem row is flagged (M5 "done when")', () => {
  let s = MM.model.newTournament('t', { name: 'Sample' });
  s = MM.actions.apply(s, 'addPlayer', { last: 'Orlov', first: 'Igor', egd: '29198475' }); // already registered by hand
  const res = MM.importReg.resolve(MM.importReg.parse(regHtml), ix, s);
  const by = n => res.find(r => (r.src.last + ' ' + r.src.first).startsWith(n));
  assert.deepStrictEqual(by('Kubeš').problems, []); assert.strictEqual(by('Kubeš').match, 'pin');
  assert.ok(by('Karimov').problems.includes('nameDiffers'), 'Farrukhjon vs EGD Farukhjon');
  const krivanek = by('Křivánek');
  assert.strictEqual(krivanek.match, 'name'); assert.strictEqual(krivanek.fields.egd, '29898967');
  assert.ok(krivanek.problems.includes('rankDiffers'), '13k registered, 14k in EGD');
  assert.strictEqual(by('Lindqvist').match, 'possible'); assert.strictEqual(by('Lindqvist').fields.first, 'Erik');
  assert.deepStrictEqual(by('Sýkora').problems.sort(), ['noEgd', 'noRank']);
  assert.ok(by('Orlov').problems.includes('already') && !by('Orlov').take);
  const nn = res.find(r => r.src.last === 'N.N.');
  assert.deepStrictEqual(nn.problems, ['placeholder']); assert.strictEqual(nn.take, false);
  // Every row without full data (rank + EGD match) carries at least one flag.
  res.forEach(r => {
    if (!r.fields.rank || !r.fields.egd) assert.ok(r.problems.length, 'unflagged: ' + r.src.last);
  });
  // Without an EGD list loaded, nothing is matched and nothing claims "noEgd".
  const bare = MM.importReg.resolve(MM.importReg.parse(regHtml), null, null);
  assert.ok(bare.every(r => !r.problems.includes('noEgd')));
});
