// tests/import-macmahon.test.js: core/xml.js and core/import-macmahon.js (fixture: Pairgoth's MacMahon 3.9 sample, Apache-2.0).
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');

test('xml: elements, attributes, entities, CDATA, comments; errors are reported', () => {
  const r = MM.xml.parse('<?xml version="1.0"?><!-- c --><a x="1 &amp; 2"><b>T&lt;&#233;&#x41;</b><b/><c><![CDATA[<raw>]]></c></a>');
  assert.strictEqual(r.name, 'a'); assert.strictEqual(r.attrs.x, '1 & 2');
  assert.strictEqual(MM.xml.all(r, 'b').length, 2);
  assert.strictEqual(MM.xml.text(r, 'b', ''), 'T<éA');
  assert.strictEqual(MM.xml.text(r, 'c', ''), '<raw>');
  assert.strictEqual(MM.xml.text(r, 'missing', 'def'), 'def');
  assert.throws(() => MM.xml.parse('<a><b></a>'), /does not match/);
  assert.throws(() => MM.xml.parse('<a>'), /not closed/);
  assert.throws(() => MM.xml.parse('hello'), /no element/);
});

const text = fs.readFileSync(path.join(__dirname, 'fixtures', 'macmahon39-sample.xml'), 'utf8');

test('MacMahon import: settings, players, skipped rounds, super bar', () => {
  assert.ok(MM.importMacMahon.isFormat(text));
  assert.ok(!MM.importMacMahon.isFormat('{"app":"McM"}'));
  const { state: s, warnings } = MM.importMacMahon.parse(text, 'imp1');
  assert.deepStrictEqual(warnings, []);
  assert.deepStrictEqual(MM.model.validate(s), []);
  assert.strictEqual(s.meta.name, 'Test MacMahon Tournament');
  assert.strictEqual(s.meta.rounds, 3);
  assert.strictEqual(s.settings.topBar, '1d'); assert.strictEqual(s.settings.bottomBar, '20k');
  assert.strictEqual(s.settings.handicap.on, false);
  assert.deepStrictEqual(s.settings.tiebreak, ['MMS', 'SOS', 'SOSOS']);
  assert.deepStrictEqual(s.players.map(p => p.last + ':' + p.rank), ['Smith:3d', 'Jones:2d', 'White:1d', 'Brown:1k']);
  const [alice, , carol, david] = s.players;
  assert.strictEqual(alice.egd, '12345678'); assert.strictEqual(alice.rating, 2200);
  assert.strictEqual(carol.mmsAdjust, 1, 'super bar member');
  assert.strictEqual(david.preliminary, true); assert.deepStrictEqual(david.skip, [2]);
});

test('MacMahon import: rounds, byes, results (direction UNVERIFIED: see import-macmahon.js)', () => {
  const s = MM.importMacMahon.parse(text, 'imp1').state;
  assert.strictEqual(s.rounds.length, 2, 'round 3 has no pairings yet');
  assert.deepStrictEqual(s.rounds[0].pairs.map(g => [g.board, g.black, g.white, g.result, g.handicap]),
    [[1, 'p2', 'p1', 'B', 0], [2, 'p4', 'p3', 'W', 0]]);
  assert.deepStrictEqual(s.rounds[1].pairs.map(g => [g.black, g.white, g.result]), [['p1', 'p2', 'W']]);
  assert.deepStrictEqual(s.rounds[1].byes, ['p3']);
  // Scores work on the imported state (David skipped round 2: ½ point).
  assert.strictEqual(MM.scoring.scores(s).p4.absent, 1);
});

test('MacMahon import: odd values are clamped with warnings, broken files refused', () => {
  const odd = text.replace('<GoLevel>1k</GoLevel>', '<GoLevel>45k</GoLevel>').replace('<EgdPin>12345678</EgdPin>', '<EgdPin>123</EgdPin>')
    .replace('<Result>0-1</Result>', '<Result>W+R</Result>');
  const r = MM.importMacMahon.parse(odd, 'x');
  assert.strictEqual(r.state.players[3].rank, '40k');
  assert.strictEqual(r.state.players[0].egd, '');
  assert.strictEqual(r.warnings.length, 3, r.warnings.join(' | '));
  assert.throws(() => MM.importMacMahon.parse('<Other/>', 'x'), /not a MacMahon/);
  assert.throws(() => MM.importMacMahon.parse(text.slice(0, 500), 'x'), /XML/);
});
