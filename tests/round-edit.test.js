// tests/round-edit.test.js: core/handicap.js, seeding inside a score group, unwanted pairs, swap, lock & re-pair (core/round.js + actions), schema 3 → 4.
'use strict';
const assert = require('assert');
const A = (s, n, p) => MM.actions.apply(s, n, p);
const H = (on, extra) => Object.assign({ on, reduction: 0, limit: 9, below: '', by: 'mms' }, extra);

function cup(ranks, rounds) {
  let s = MM.model.newTournament('t1', { name: 'Cup', rounds: rounds || 5 });
  ranks.forEach((rank, i) => { s = A(s, 'addPlayer', { first: 'P' + (i + 1), last: 'T', rank }); });
  return s;
}
const pairKey = s => s.rounds[s.rounds.length - 1].pairs.map(g => [g.black, g.white].sort().join('-')).sort();

test('handicap: stones = difference − reduction, limit, "only below", by rank; weaker takes black', () => {
  const a = { id: 'a', rank: '1d' }, b = { id: 'b', rank: '4k' };
  assert.strictEqual(MM.handicap.stones(H(false), a, b, 42, 34), 0);
  assert.strictEqual(MM.handicap.stones(H(true), a, b, 42, 34), 4, 'MMS 21 vs 17');
  assert.strictEqual(MM.handicap.stones(H(true, { reduction: 1 }), a, b, 42, 34), 3);
  assert.strictEqual(MM.handicap.stones(H(true, { limit: 2 }), a, b, 42, 34), 2);
  assert.strictEqual(MM.handicap.stones(H(true, { by: 'rank' }), a, b, 40, 40), 4, '1d − 4k = 4 ranks');
  assert.strictEqual(MM.handicap.stones(H(true, { below: '1d' }), a, b, 42, 34), 0, 'stronger is 1d: even game');
  assert.strictEqual(MM.handicap.stones(H(true, { below: '2d' }), a, b, 42, 34), 4);
  const g = MM.handicap.game({ handicap: H(true) }, a, b, 42, 34);
  assert.deepStrictEqual(g, { black: 'b', white: 'a', handicap: 4 });
  assert.strictEqual(MM.handicap.komi({ komi: 6.5 }, 0), 6.5);
  assert.strictEqual(MM.handicap.komi({ komi: 6.5 }, 2), 0.5);
});

test('make: handicap tournament stores stones, weaker player black', () => {
  let s = cup(['3d', '1k', '5k', '9k']);
  s.settings.bottomBar = '';
  s = A(s, 'setSetting', { field: 'handicap', value: H(true, { reduction: 1 }) });
  s = A(s, 'addRound', MM.round.make(s));
  for (const g of s.rounds[0].pairs) {
    const rb = MM.rank.parse(s.players.find(p => p.id === g.black).rank), rw = MM.rank.parse(s.players.find(p => p.id === g.white).rank);
    assert.ok(rb < rw, 'weaker is black');
    assert.strictEqual(g.handicap, rw - rb - 1);
  }
});

test('seeding: split-and-fold in round 1, split-and-slip later (inside one score group)', () => {
  let s = cup(['5d', '5d', '5d', '5d', '5d', '5d', '5d', '5d'], 5);
  s.settings.topBar = '5d';
  s.players.forEach((p, i) => { p.rating = 2600 - 10 * i; }); // seeding order p1..p8
  s = A(s, 'addRound', MM.round.make(s));
  assert.deepStrictEqual(pairKey(s), ['p1-p8', 'p2-p7', 'p3-p6', 'p4-p5'], 'fold');
  const sc = MM.scoring.scores(s, 0);
  const ps = s.players.map(p => ({ id: p.id, mms2: sc[p.id].mms2, club: '', country: '', colourBal: 0 }));
  const slip = MM.pairing.pairRound(ps, { played: new Set(), round: 3 }).pairs.map(x => x.slice().sort().join('-')).sort();
  assert.deepStrictEqual(slip, ['p1-p5', 'p2-p6', 'p3-p7', 'p4-p8'], 'slip');
});

test('unwanted pair is avoided like a rematch and warned when forced; removing a player drops it', () => {
  let s = cup(['2d', '2d', '1k', '1k']);
  s = A(s, 'setAvoid', { a: 'p1', b: 'p2', on: true });
  assert.deepStrictEqual(s.settings.avoid, [['p1', 'p2']]);
  s = A(s, 'addRound', MM.round.make(s));
  assert.ok(!pairKey(s).includes('p1-p2'));
  assert.throws(() => A(s, 'setAvoid', { a: 'p1', b: 'p1', on: true }), /different/);
  const g = s.rounds[0].pairs.find(x => x.black === 'p1' || x.white === 'p1');
  const other = g.black === 'p1' ? g.white : g.black;
  const s2 = A(s, 'swapPlayers', { round: 1, a: other, b: 'p2' });
  assert.ok(MM.round.boards(s2, 1).some(b => b.warnings.some(w => w.code === 'avoid')));
  let s3 = A(cup(['2d', '2d', '1k']), 'setAvoid', { a: 'p1', b: 'p3', on: true });
  s3 = A(s3, 'removePlayer', { id: 'p3' });
  assert.deepStrictEqual(s3.settings.avoid, []);
});

test('swapPlayers: between boards, with the bye, colours on one board; refused with a result', () => {
  let s = cup(['3d', '2d', '1d', '1k', '2k']);
  s = A(s, 'addRound', MM.round.make(s));
  const r = s.rounds[0], bye = r.byes[0], g1 = r.pairs[0];
  let t = A(s, 'swapPlayers', { round: 1, a: g1.black, b: bye });
  assert.deepStrictEqual(t.rounds[0].byes, [g1.black]);
  assert.strictEqual(t.rounds[0].pairs[0].black, bye);
  t = A(s, 'swapPlayers', { round: 1, a: g1.black, b: g1.white });
  assert.deepStrictEqual([t.rounds[0].pairs[0].black, t.rounds[0].pairs[0].white], [g1.white, g1.black]);
  const done = A(s, 'setResult', { round: 1, board: 1, result: 'B' });
  assert.throws(() => A(done, 'swapPlayers', { round: 1, a: g1.black, b: r.pairs[1].black }), /result/);
  assert.throws(() => A(s, 'swapPlayers', { round: 1, a: g1.black, b: 'p99' }), /not in round/);
});

test('swap with handicap recomputes stones and gives black to the weaker player', () => {
  let s = cup(['5d', '4d', '1k', '2k']);
  s.settings.bottomBar = '';
  s = A(s, 'setSetting', { field: 'handicap', value: H(true) });
  s = A(s, 'addRound', { pairs: [['p2', 'p1', 1], ['p4', 'p3', 1]], byes: [] });
  s = A(s, 'swapPlayers', { round: 1, a: 'p2', b: 'p3' }); // now p3 (1k) vs p1 (5d), p4 (2k) vs p2 (4d)
  const [b1, b2] = s.rounds[0].pairs;
  assert.deepStrictEqual([b1.black, b1.white, b1.handicap], ['p3', 'p1', 5]);
  assert.deepStrictEqual([b2.black, b2.white, b2.handicap], ['p4', 'p2', 5]);
});

test('lock & re-pair: locked boards and their results stay; the rest is paired again; refused when an unlocked board has a result', () => {
  let s = cup(['3d', '3d', '2d', '2d', '1d', '1d', '1k']);
  s = A(s, 'addRound', MM.round.make(s));
  const locked = s.rounds[0].pairs[1];
  s = A(s, 'setResult', { round: 1, board: 2, result: 'W' });
  assert.throws(() => MM.round.remake(s, []), /locked/);
  const p = MM.round.remake(s, [2]);
  const s2 = A(s, 'replaceRound', p);
  assert.strictEqual(s2.rounds[0].pairs.length, 3);
  assert.strictEqual(s2.rounds[0].byes.length, 1);
  const kept = s2.rounds[0].pairs.find(g => g.black === locked.black);
  assert.strictEqual(kept.white, locked.white);
  assert.strictEqual(kept.result, 'W');
  assert.deepStrictEqual(MM.model.validate(s2), []);
  assert.deepStrictEqual(MM.actions.checkpoint('replaceRound', s, s2), { when: 'before', reason: 'before-repair-r1' });
  const s3 = A(s2, 'addRound', MM.round.make(A(s2, 'setResult', { round: 1, board: 1, result: 'B' })));
  assert.throws(() => A(s3, 'replaceRound', Object.assign({}, p, { round: 1 })), /last round/);
});

test('schema 3 → 4 adds an empty unwanted-pairs list', () => {
  const s = cup(['1d']); s.schema = 3; delete s.settings.avoid;
  const P = MM.persist, rec = { app: 'McM', schema: 3, id: 't1', rev: 1, savedAt: 'x', hash: P.hash(JSON.stringify(s)), state: s };
  const r = P.parse(JSON.stringify(rec));
  assert.ok(r.ok, r.error);
  assert.deepStrictEqual(r.record.state.settings.avoid, []);
  assert.strictEqual(r.record.state.schema, MM.model.SCHEMA);
});
