// tests/round.test.js: core/scoring.js (MMS) and core/round.js (make a round, bye, boards, progress).
'use strict';
const assert = require('assert');
const A = (s, n, p) => MM.actions.apply(s, n, p);

function seven() {
  let s = MM.model.newTournament('t1', { name: 'Cup', rounds: 3 });
  [['A', '3d', 'X'], ['B', '2d', 'X'], ['C', '1d', ''], ['D', '1k', ''], ['E', '2k', ''], ['F', '5k', ''], ['G', '12k', '']]
    .forEach(([n, rank, club]) => { s = A(s, 'addPlayer', { first: n, last: 'T', rank, club }); });
  return s;
}

test('scoring: initial MMS = rank + 21, clamped to the bars; Swiss starts everyone at 0', () => {
  const st = Object.assign({}, MM.model.SETTINGS, { topBar: '2d', bottomBar: '5k' });
  const i2 = r => MM.scoring.initial2({ rank: r }, st) / 2;
  assert.strictEqual(i2('1k'), 20); assert.strictEqual(i2('1d'), 21);
  assert.strictEqual(i2('6d'), 22, 'top bar 2d'); assert.strictEqual(i2('15k'), 16, 'bottom bar 5k');
  assert.strictEqual(i2(''), 16, 'no rank = bottom bar');
  assert.strictEqual(MM.scoring.initial2({ rank: '6d' }, Object.assign({}, st, { system: 'swiss' })), 0);
});

test('round: odd count → bye to the weakest; results, ½ for bye and absence', () => {
  let s = seven();
  s = A(s, 'setSkip', { id: 'p3', round: 2, skip: true });
  const r1 = MM.round.make(s);
  assert.deepStrictEqual(r1.byes, ['p7']);
  assert.strictEqual(r1.pairs.length, 3);
  s = A(s, 'addRound', r1);
  assert.deepStrictEqual(MM.round.progress(s, 1), { done: 0, total: 3 });
  s.rounds[0].pairs.forEach((g, i) => { s = A(s, 'setResult', { round: 1, board: i + 1, result: 'B' }); });
  assert.deepStrictEqual(MM.round.current(s), { round: 1, complete: true });
  const sc = MM.scoring.scores(s);
  assert.strictEqual(sc.p7.mms2, MM.scoring.initial2(s.players[6], s.settings) + 1, 'bye = ½');
  // Round 2: p3 skips → 6 players, no bye, no rematch.
  const r2 = MM.round.make(s);
  assert.deepStrictEqual(r2.byes, []);
  const played = new Set(s.rounds[0].pairs.map(g => [g.black, g.white].sort().join()));
  assert.ok(r2.pairs.every(p => !played.has(p.slice().sort().join())), 'no rematch');
  assert.ok(r2.pairs.every(p => !p.includes('p3')));
  s = A(s, 'addRound', r2);
  assert.strictEqual(MM.scoring.scores(s).p3.absent, 1);
});

test('scoring: mmsAdjust raises the start; both-win and both-lose results', () => {
  let s = seven();
  s = A(s, 'editPlayer', { id: 'p2', field: 'mmsAdjust', value: 1 });
  assert.strictEqual(MM.scoring.scores(s).p2.initial2, MM.scoring.scores(s).p1.initial2, '2d + 1 = 3d start');
  assert.ok(MM.model.validate(A(s, 'editPlayer', { id: 'p2', field: 'mmsAdjust', value: 1.5 })).length, 'whole numbers only');
  s = A(s, 'addRound', { pairs: [['p1', 'p2'], ['p3', 'p4']], byes: [] });
  s = A(s, 'setResult', { round: 1, board: 1, result: 'V' });
  s = A(s, 'setResult', { round: 1, board: 2, result: 'L' });
  const sc = MM.scoring.scores(s);
  assert.strictEqual(sc.p1.wins + sc.p2.wins, 2);
  assert.strictEqual(sc.p3.wins + sc.p4.wins, 0);
  assert.strictEqual(MM.scoring.outcome(s.rounds[0].pairs[0], 'p2'), 'win');
});

test('round: boards show MMS before the round and warnings; standings sorted', () => {
  let s = seven();
  s = A(s, 'addRound', { pairs: [['p1', 'p2'], ['p3', 'p7']], byes: [] });
  const b = MM.round.boards(s, 1);
  assert.ok(b[0].warnings.some(w => w.code === 'sameClub'));
  assert.ok(b[1].warnings.some(w => w.code === 'mmsDiff' && w.diff === 12));
  s = A(s, 'setResult', { round: 1, board: 2, result: 'W' });
  const st = MM.scoring.standings(s);
  assert.strictEqual(st[0].id, 'p1');
  assert.strictEqual(st.find(r => r.id === 'p7').s.wins, 1);
  assert.throws(() => { let t = s; for (let i = 0; i < 3; i++) t = A(t, 'addRound', MM.round.make(t)); }, /paired/);
});

test('score for display: 1 : 0, 0 : 1, ½ : ½, forfeit flag, both lose / both win, none yet', () => {
  const g = (result) => ({ black: 'p1', white: 'p2', result });
  assert.deepStrictEqual(MM.round.score(g('B')), { b: '1', w: '0', forfeit: false });
  assert.deepStrictEqual(MM.round.score(g('W!')), { b: '0', w: '1', forfeit: true });
  assert.deepStrictEqual(MM.round.score(g('D')), { b: '½', w: '½', forfeit: false });
  assert.deepStrictEqual(MM.round.score(g('L')), { b: '0', w: '0', forfeit: false });
  assert.deepStrictEqual(MM.round.score(g('V')), { b: '1', w: '1', forfeit: false });
  assert.strictEqual(MM.round.score(g(null)), null);
  const rec = { black: { id: 'p1' }, white: { id: 'p2' }, result: 'W' }; // a display board (MM.round.boards) holds player records
  assert.deepStrictEqual(MM.round.score(rec), { b: '0', w: '1', forfeit: false });
});

test('bye: lowest score first, then the lowest rating (GoR, else estimated from the rank); nobody gets a second bye while others have none', () => {
  const A = (s, n, p) => MM.actions.apply(s, n, p);
  let s = MM.model.newTournament('t1', { name: 'Cup', rounds: 3 });
  [['A', '1d', 2100], ['B', '5k', 1650], ['C', '5k', 1580], ['D', '5k', null], ['E', '3k', 1500]]
    .forEach(([n, rank, rating]) => { s = A(s, 'addPlayer', { first: n, last: 'T', rank, rating }); });
  const first = id => s.players.find(p => p.id === id).first;
  let pay = MM.round.make(s);
  assert.strictEqual(first(pay.byes[0]), 'C', 'bottom group (5k): C has the lowest rating (D counts as ≈1600)');
  s = A(s, 'addRound', pay);
  s.rounds[0].pairs.forEach((g, i) => { s = A(s, 'setResult', { round: 1, board: i + 1, result: 'B' }); });
  pay = MM.round.make(s);
  assert.notStrictEqual(first(pay.byes[0]), 'C', 'C already had a bye');
});
