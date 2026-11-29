// tests/egd-export.test.js: core/egd-export.js: T261031D round trip (same games as MacMahon 3.10's file), header, forfeits/byes, time class, ASCII names, checklist problems.
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { parse } = require('./egd-results');
const { toState } = require('./replay');
const A = (s, n, p) => MM.actions.apply(s, n, p);

test('T261031D: our EGD file has the same players, order, games, colours, handicaps and PINs as MacMahon 3.10\'s', () => {
  const orig = parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'T261031D.egd.txt'), 'latin1'));
  const s = toState(orig);
  s.meta.place = 'Brno'; s.meta.country = 'CZ'; s.meta.dateFrom = '2026-10-31'; s.meta.dateTo = '2026-11-01';
  const out = MM.egdExport.build(s);
  assert.ok(/^[\x00-\x7f]*$/.test(out.text), 'ASCII only');
  const ours = parse(out.text);
  assert.strictEqual(ours.players.length, 91);
  ours.players.forEach((p, i) => {
    const o = orig.players[i], tag = o.place + ' ' + o.last;
    assert.deepStrictEqual([p.place, p.last, p.first, p.rank, p.country, p.egd], [o.place, o.last, o.first, o.rank, o.country, o.egd], tag);
    assert.deepStrictEqual(p.games, o.games, tag + ': games');
    assert.deepStrictEqual(p.zero, o.zero, tag + ': rounds without a game');
    assert.deepStrictEqual(p.nums.slice(0, 3), [o.nums[2], o.nums[3], o.nums[4]], tag + ': MMS SOS SOSOS');
  });
  assert.deepStrictEqual(ours.header, { CL: 'A', EV: '1st Wube Open 2026', PC: 'CZ,Brno', DT: '2026-10-31,2026-11-01', HA: 'h9', KM: '6.5', TM: '83', CM: ours.header.CM });
  assert.deepStrictEqual(out.problems, []);
});

function small() {
  let s = MM.model.newTournament('t1', { name: 'Žabka Cup 2026', rounds: 2 });
  [['Łukasz', 'Wójcik', '2d', 'PL', '12345678'], ['Jiří', 'Novák', '1d', 'CZ', '87654321'], ['Ann', 'Lee', '1k', 'GB', ''], ['Bo', 'Kim', '2k', 'KR', '11112222'], ['Never', 'Played', '5k', 'DE', '']]
    .forEach(([first, last, rank, country, egd]) => { s = A(s, 'addPlayer', { first, last, rank, country, egd, club: last === 'Kim' ? '' : 'Club Long Name' }); });
  s = A(s, 'setSkip', { id: 'p5', round: 1, skip: true }); s = A(s, 'setSkip', { id: 'p5', round: 2, skip: true });
  return s;
}

test('export: forfeit / both-lose become rounds without a game, never-played players left out, ASCII names', () => {
  let s = small();
  s = A(s, 'addRound', { pairs: [['p2', 'p1'], ['p4', 'p3', 2]], byes: [] });
  s = A(s, 'setResult', { round: 1, board: 1, result: 'W' });
  s = A(s, 'setResult', { round: 1, board: 2, result: 'B!' });
  s = A(s, 'addRound', { pairs: [['p3', 'p1'], ['p2', 'p4']], byes: [] });
  s = A(s, 'setResult', { round: 2, board: 1, result: 'L' });
  s = A(s, 'setResult', { round: 2, board: 2, result: 'D' });
  const out = MM.egdExport.build(s), p = parse(out.text);
  assert.strictEqual(p.players.length, 3, 'p5 never played; Lee had only a forfeit and a both-lose');
  const by = n => p.players.find(x => x.last === n);
  assert.strictEqual(by('Wojcik').first, 'Lukasz');
  assert.strictEqual(by('Novak').first, 'Jiri');
  assert.deepStrictEqual(by('Kim').zero[0], '+', 'forfeit win → 0+');
  assert.deepStrictEqual(by('Wojcik').zero[1], '-', 'both lose → 0-');
  assert.strictEqual(by('Wojcik').games[0].res, '+');
  assert.strictEqual(by('Kim').games[1].res, '=');
  assert.ok(/ Kim Bo {26}2k KR XXXX /.test(out.text), 'empty club = XXXX');
  assert.ok(out.text.includes('|12345678') && !/\|\s*$/m.test(out.text));
  const codes = out.problems.map(x => x.code).sort();
  assert.deepStrictEqual(codes, ['meta']);
  assert.strictEqual(MM.egdExport.filename(s), 'Zabka_Cup_2026.h9');
});

test('export: bye token follows the bye score; handicap header and file name; unfinished results reported', () => {
  let s = small();
  s = A(s, 'setSetting', { field: 'byeScore2', value: 2 });
  s = A(s, 'setSetting', { field: 'handicap', value: { on: true, reduction: 2, limit: 9, below: '', by: 'mms' } });
  s = A(s, 'setSkip', { id: 'p4', round: 1, skip: true });
  s = A(s, 'addRound', { pairs: [['p2', 'p1']], byes: ['p3'] });
  s = A(s, 'setResult', { round: 1, board: 1, result: 'B' });
  const out = MM.egdExport.build(s), p = parse(out.text);
  assert.strictEqual(p.players.find(x => x.last === 'Lee'), undefined, 'bye only: not a played game');
  assert.strictEqual(p.header.HA, 'h2');
  assert.strictEqual(MM.egdExport.filename(s), 'Zabka_Cup_2026.h2');
  s = A(s, 'addPlayer', { first: 'X', last: 'Y', rank: '3k' });
  s = A(s, 'addRound', { pairs: [['p1', 'p3']], byes: ['p2'] });
  const o2 = MM.egdExport.build(s);
  assert.ok(o2.problems.some(x => x.code === 'missingResults' && x.n === 1));
  assert.ok(parse(o2.text).players.find(x => x.last === 'Novak').zero[1] === '+', 'bye worth 1 point → 0+');
});

test('time class and adjusted time (EGD table)', () => {
  const T = (basic, overtime, periods, seconds, stones) => ({ basic, overtime, periods, seconds, stones });
  assert.strictEqual(MM.egdExport.adjustedMinutes(T(60, 'japanese', 5, 30, 0)), 82.5);
  assert.strictEqual(MM.egdExport.timeClass(T(60, 'japanese', 5, 30, 0)), 'A');
  assert.strictEqual(MM.egdExport.timeClass(T(40, 'canadian', 0, 300, 25)), 'B', '40 + 60 × 12 s = 52');
  assert.strictEqual(MM.egdExport.timeClass(T(45, 'fischer', 0, 15, 0)), 'A', 'Fischer: 45 + 30 = 75');
  assert.strictEqual(MM.egdExport.timeClass(T(25, 'absolute', 0, 0, 0)), 'X');
  assert.strictEqual(MM.egdExport.timeClass(T(30, 'japanese', 3, 10, 0)), 'C');
});
