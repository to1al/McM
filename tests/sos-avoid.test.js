// tests/sos-avoid.test.js: settings.sosHalf (SOS keeps or rounds down an opponent's ½), placeAbsent (absence points in placement) and avoidClub / avoidCountry 'strong' (pairing); schema 9 → 10 → 11. Made-up players.
'use strict';
const assert = require('assert');
const A = (s, n, p) => MM.actions.apply(s, n, p);

// p1 beats p2 in round 1 (p3 absent: ½); round 2: p3 plays p1 (p2 absent: ½). So both of p1's opponents end on 22½.
function withHalf() {
  let s = MM.model.newTournament('t1', { name: 'Cup', rounds: 2 });
  [['A', '2d'], ['B', '2d'], ['C', '2d']].forEach(([n, rank]) => { s = A(s, 'addPlayer', { first: n, last: 'T', rank }); });
  s = A(s, 'addRound', { pairs: [['p1', 'p2']], byes: [] });
  s = A(s, 'setResult', { round: 1, board: 1, result: 'B' });
  s = A(s, 'addRound', { pairs: [['p3', 'p1']], byes: [] });
  return s;
}

test('sosHalf: "down" rounds the absent opponent\'s ½ down (default), "keep" keeps it; SOSOS follows', () => {
  const s = withHalf(), start = 22; // 2d
  assert.strictEqual(s.settings.sosHalf, 'down');
  const down = MM.scoring.tiebreaks(s);
  assert.strictEqual(down.p1.parts[1].value, start, 'p3 has 22½ → 22');
  const k = A(s, 'setSetting', { field: 'sosHalf', value: 'keep' }), keep = MM.scoring.tiebreaks(k);
  assert.strictEqual(keep.p1.parts[1].value, start + 0.5);
  assert.strictEqual(keep.p1.SOS, down.p1.SOS + 1, 'two opponents with ½');
  assert.strictEqual(keep.p2.SOSOS, down.p2.SOSOS + 1, 'p2 played p1, whose SOS grew by 1');
  assert.deepStrictEqual(MM.model.validate(k), []);
  assert.ok(MM.model.validate(A(s, 'setSetting', { field: 'sosHalf', value: 'up' })).length, 'unknown value refused');
});

const pl = (id, mms2, club, country) => ({ id, mms2, club: club || '', country: country || '', colourBal: 0 });
const pairsOf = r => r.pairs.map(p => p.slice().sort().join('')).sort();

test('avoidClub "strong": clubmates are split across a 1-point gap; "normal" keeps them together', () => {
  const ps = [pl('a', 20, 'X'), pl('b', 20, 'X'), pl('c', 18, 'Y'), pl('d', 18, 'Z')], played = new Set();
  assert.deepStrictEqual(pairsOf(MM.pairing.pairRound(ps, { played, w: MM.pairing.weights({ avoidClub: 'normal' }) })), ['ab', 'cd']);
  const strong = pairsOf(MM.pairing.pairRound(ps, { played, w: MM.pairing.weights({ avoidClub: 'strong' }) }));
  assert.ok(!strong.includes('ab'), 'a and b apart: ' + strong);
  // A 3-point gap is never worth it.
  const far = [pl('a', 20, 'X'), pl('b', 20, 'X'), pl('c', 14, 'Y'), pl('d', 14, 'Z')];
  assert.deepStrictEqual(pairsOf(MM.pairing.pairRound(far, { played, w: MM.pairing.weights({ avoidClub: 'strong' }) })), ['ab', 'cd']);
});

test('avoidCountry "strong" works the same for compatriots; the round uses the tournament\'s setting', () => {
  const ps = [pl('a', 20, 'X', 'CZ'), pl('b', 20, 'Y', 'CZ'), pl('c', 18, 'Z', 'PL'), pl('d', 18, 'W', 'SK')], played = new Set();
  assert.deepStrictEqual(pairsOf(MM.pairing.pairRound(ps, { played, w: MM.pairing.weights({}) })), ['ab', 'cd']);
  assert.ok(!pairsOf(MM.pairing.pairRound(ps, { played, w: MM.pairing.weights({ avoidCountry: 'strong' }) })).includes('ab'));
  // Through MM.round: two Czechs at 3d, a Pole and a Slovak at 2d (1 point lower), round 1.
  let s = MM.model.newTournament('t2', { name: 'Open', rounds: 3 });
  s.settings.topBar = s.settings.bottomBar = '';
  [['A', '3d', 'CZ'], ['B', '3d', 'CZ'], ['C', '2d', 'PL'], ['D', '2d', 'SK']].forEach(([n, rank, country]) => { s = A(s, 'addPlayer', { first: n, last: 'T', rank, country }); });
  const both = st => MM.round.make(st).pairs.some(g => ['p1', 'p2'].includes(g[0]) && ['p1', 'p2'].includes(g[1]));
  assert.ok(both(s), 'normal: the two Czechs meet');
  assert.ok(!both(A(s, 'setSetting', { field: 'avoidCountry', value: 'strong' })), 'strong: they do not');
});

test('schema 9 → 10 adds sosHalf "down" and normal club/country avoidance (behaviour unchanged)', () => {
  const s = MM.model.newTournament('t3', { name: 'Old' });
  s.schema = 9; delete s.settings.sosHalf; delete s.settings.avoidClub; delete s.settings.avoidCountry;
  const P = MM.persist, rec = { app: 'McM', schema: 9, id: 't3', rev: 1, savedAt: 'x', hash: P.hash(JSON.stringify(s)), state: s };
  const r = P.parse(JSON.stringify(rec));
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.migratedFrom, 9);
  const st = r.record.state.settings;
  assert.deepStrictEqual([st.sosHalf, st.avoidClub, st.avoidCountry], ['down', 'normal', 'normal']);
  assert.deepStrictEqual(MM.model.validate(r.record.state), []);
});

test('placeAbsent: placement MMS without absence points (default) or with them, rounded down', () => {
  // p3 absent in round 1 (½ point, or 1 point below): without = starting MMS; with = + the absence points, rounded down.
  const s = withHalf(), id = 'p3', start = MM.scoring.scores(s)[id].initial2 / 2;
  assert.strictEqual(s.settings.placeAbsent, 'without');
  assert.strictEqual(MM.scoring.tiebreaks(s)[id].MMS, start);
  const w = A(s, 'setSetting', { field: 'placeAbsent', value: 'with' });
  assert.strictEqual(MM.scoring.tiebreaks(w)[id].MMS, start, '½ rounded down');
  const w1 = A(w, 'setSetting', { field: 'absentScore2', value: 2 });
  assert.strictEqual(MM.scoring.tiebreaks(w1)[id].MMS, start + 1, 'a whole absence point counts');
  assert.strictEqual(MM.scoring.tiebreaks(A(w1, 'setSetting', { field: 'placeAbsent', value: 'without' }))[id].MMS, start);
  assert.ok(MM.model.validate(A(s, 'setSetting', { field: 'placeAbsent', value: 'maybe' })).length, 'unknown value refused');
});

test('schema 10 → 11 adds placeAbsent "without" (behaviour unchanged)', () => {
  const s = MM.model.newTournament('t4', { name: 'Old' });
  s.schema = 10; delete s.settings.placeAbsent;
  const P = MM.persist, rec = { app: 'McM', schema: 10, id: 't4', rev: 1, savedAt: 'x', hash: P.hash(JSON.stringify(s)), state: s };
  const r = P.parse(JSON.stringify(rec));
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.migratedFrom, 10);
  assert.strictEqual(r.record.state.settings.placeAbsent, 'without');
  assert.deepStrictEqual(MM.model.validate(r.record.state), []);
});
