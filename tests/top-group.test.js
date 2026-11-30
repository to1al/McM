// tests/top-group.test.js: core/top-group.js (bar, size fill by GoR then rank, ticks both ways, freeze at round 1), its effect on starting MMS, schema 5 → 6; missing ratings (check, fill from rank).
'use strict';
const assert = require('assert');
const A = (s, n, p) => MM.actions.apply(s, n, p);

// 2× 7d, 4× 6d (GoR 2650, 2600, none, 2620), 2× 5d.
function cup(size) {
  let s = MM.model.newTournament('t1', { name: 'Cup', rounds: 3 });
  [['A', '7d', 2700], ['B', '7d', 2690], ['C', '6d', 2650], ['D', '6d', 2600], ['E', '6d', null], ['F', '6d', 2620], ['G', '5d', 2550], ['H', '5d', 2500]]
    .forEach(([n, rank, rating]) => { s = A(s, 'addPlayer', { first: n, last: 'T', rank, rating }); });
  s = A(s, 'setSetting', { field: 'topBar', value: '7d' });
  if (size) s = A(s, 'setSetting', { field: 'topGroupSize', value: size });
  return s;
}
const names = s => { const m = MM.topGroup.members(s); return s.players.filter(p => m[p.id]).map(p => p.first).join(''); };
const start = (s, n) => MM.scoring.scores(s)[s.players.find(p => p.first === n).id].initial2 / 2;
const id = (s, n) => s.players.find(p => p.first === n).id;

test('top group: rank only, then filled up to the size by rank and GoR (no GoR = last)', () => {
  assert.strictEqual(names(cup(0)), 'AB');
  assert.strictEqual(names(cup(4)), 'ABCF');
  assert.strictEqual(names(cup(6)), 'ABCDEF');
  assert.strictEqual(names(cup(7)), 'ABCDEFG');
  assert.strictEqual(names(cup(1)), 'AB', 'a size below the bar count keeps the bar');
});

test('top group: members start at the top bar, the rest at their rank', () => {
  const s = cup(4);
  assert.strictEqual(start(s, 'A'), start(s, 'C'));
  assert.strictEqual(start(s, 'F'), start(s, 'A'));
  assert.strictEqual(start(s, 'D'), start(s, 'A') - 1);
});

test('top group: tick a 5d in, untick a 6d out (bar 6d); the unticked starts one point below', () => {
  let s = cup(0);
  s = A(s, 'setSetting', { field: 'topBar', value: '6d' });
  s = A(s, 'setTopGroup', { id: id(s, 'G'), value: true });
  s = A(s, 'setTopGroup', { id: id(s, 'E'), value: false });
  assert.strictEqual(names(s), 'ABCDFG');
  assert.strictEqual(start(s, 'G'), start(s, 'A'));
  assert.strictEqual(start(s, 'E'), start(s, 'A') - 1);
  assert.strictEqual(start(s, 'E'), start(s, 'H'), 'the unticked 6d starts with the 5d players');
  s = A(s, 'setTopGroup', { id: id(s, 'E'), value: true });
  assert.strictEqual(s.players.find(p => p.first === 'E').topGroup, null, 'back to the automatic choice = no tick stored');
});

test('top group: ticks count toward the size; pairing round 1 freezes the fill, later entries do not change it', () => {
  let s = cup(4);
  s = A(s, 'setTopGroup', { id: id(s, 'C'), value: false });
  assert.strictEqual(names(s), 'ABDF');
  s = A(s, 'addRound', { pairs: [[id(s, 'A'), id(s, 'B')]], byes: [] });
  assert.deepStrictEqual(s.players.map(p => p.topGroup), [null, null, false, true, null, true, null, null]);
  s = A(s, 'addPlayer', { first: 'Z', last: 'T', rank: '6d', rating: 2690 });
  assert.strictEqual(names(s), 'ABDF');
});

test('schema 5 → 6 adds the top group size and empty ticks', () => {
  const s = cup(0); s.schema = 5; delete s.settings.topGroupSize; s.players.forEach(p => delete p.topGroup);
  const P = MM.persist, rec = { app: 'McM', schema: 5, id: 't1', rev: 1, savedAt: 'x', hash: P.hash(JSON.stringify(s)), state: s };
  const r = P.parse(P.toText(rec));
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.record.state.settings.topGroupSize, 0);
  assert.ok(r.record.state.players.every(p => p.topGroup === null));
});

test('rating before rank: a 5d with a higher GoR fills the top group before a 6d; no GoR = estimated from the rank', () => {
  let s = cup(3);
  s = A(s, 'editPlayer', { id: id(s, 'G'), field: 'rating', value: 2680 });
  assert.strictEqual(names(s), 'ABG');
  assert.strictEqual(MM.rank.strength({ rank: '6d', rating: null }), 2600);
  assert.strictEqual(MM.rank.strength({ rank: '1k', rating: null }), 2000);
  assert.strictEqual(MM.rank.strength({ rank: '3d', rating: 2150 }), 2150);
});

test('missing rating: flagged; typed by hand or filled from the rank in one step', () => {
  let s = cup(0);
  s = A(s, 'addPlayer', { first: 'N', last: 'T', rank: '' });
  const w = MM.checks.players(s);
  assert.ok(w[id(s, 'E')].includes('noRating'));
  assert.ok(!w[id(s, 'A')].includes('noRating'));
  s = A(s, 'editPlayer', { id: id(s, 'E'), field: 'rating', value: 2575 });
  assert.ok(!MM.checks.players(s)[id(s, 'E')].includes('noRating'));
  s = A(s, 'editPlayer', { id: id(s, 'E'), field: 'rating', value: null });
  s = A(s, 'fillRatings');
  assert.strictEqual(s.players.find(p => p.first === 'E').rating, 2600);
  assert.strictEqual(s.players.find(p => p.first === 'N').rating, null, 'no rank = nothing to estimate from');
  assert.throws(() => A(s, 'fillRatings'), /no player/);
});
