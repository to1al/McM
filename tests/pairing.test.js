// tests/pairing.test.js: core/pairing.js unit tests + replay of real tournaments: T261031D (MacMahon 3.10, 91 players), T250111F, T260117M, E140727A (458 players).
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { parse } = require('./egd-results');
const { replay } = require('./replay');

const pl = (id, mms2, extra) => Object.assign({ id, mms2, club: '', country: '', colourBal: 0 }, extra);
const noHistory = { played: new Set() };

test('pairing: equal groups pair inside, rematches avoided, colours balanced', () => {
  const ps = [pl('a', 10), pl('b', 10), pl('c', 8), pl('d', 8)];
  assert.deepStrictEqual(MM.pairing.pairRound(ps, noHistory).pairs.map(p => p.slice().sort().join('')), ['ab', 'cd']);
  const played = new Set(['a|b', 'b|a']);
  const r = MM.pairing.pairRound(ps, { played });
  assert.ok(!r.pairs.some(p => p.includes('a') && p.includes('b')), 'no rematch');
  const col = MM.pairing.pairRound([pl('x', 4, { colourBal: 1 }), pl('y', 4, { colourBal: -1 })], noHistory);
  assert.deepStrictEqual(col.pairs, [['y', 'x']], 'black goes to the one who had white more');
});

test('pairing: same club avoided inside a group, not by crossing groups', () => {
  const inGroup = [pl('a', 10, { club: 'K' }), pl('b', 10, { club: 'K' }), pl('c', 10), pl('d', 10)];
  assert.ok(!MM.pairing.pairRound(inGroup, noHistory).pairs.some(p => p.includes('a') && p.includes('b')));
  const cross = [pl('a', 10, { club: 'K' }), pl('b', 10, { club: 'K' }), pl('c', 8), pl('d', 8)];
  assert.ok(MM.pairing.pairRound(cross, noHistory).pairs.some(p => p.includes('a') && p.includes('b')));
});

test('pairing: explain() gives the cost breakdown; deterministic; odd count refused', () => {
  const e = MM.pairing.explain(pl('a', 10, { club: 'K', country: 'CZ' }), pl('b', 8, { club: 'K', country: 'CZ' }), { played: new Set(['a|b']) });
  assert.deepStrictEqual(Object.keys(e.parts).sort(), ['mmsDiff', 'rematch', 'sameClub', 'sameCountry']);
  const ps = Array.from({ length: 20 }, (_, i) => pl('p' + i, 2 * (i % 4)));
  assert.deepStrictEqual(MM.pairing.pairRound(ps, noHistory), MM.pairing.pairRound(ps, noHistory));
  assert.throws(() => MM.pairing.pairRound(ps.slice(1), noHistory), /even/);
});

test('pairing: refuses weights that would lose integer precision', () => {
  const w = Object.assign({}, MM.pairing.DEFAULTS, { rematch: 1e14 });
  const ps = Array.from({ length: 500 }, (_, i) => pl('p' + i, 0));
  const played = new Set(['p0|p1', 'p1|p0']);
  assert.throws(() => MM.pairing.pairRound(ps, { played, w }), /precision/);
});

const parsed = parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'T261031D.egd.txt'), 'latin1'));

test('T261031D: EGD file parses and is consistent', () => {
  assert.strictEqual(parsed.players.length, 91);
  assert.strictEqual(parsed.rounds.length, 5);
  for (const p of parsed.players) {
    const wins = p.games.filter(g => g && g.res === '+').length, absent = p.games.filter(g => !g).length;
    assert.strictEqual(p.nums[1], wins, p.place + ': wins column');
    // Column 1 = MMS with ½ point per round not played, rounded down; column 3 = MMS without it.
    assert.strictEqual(p.nums[0], Math.floor(p.nums[2] + absent / 2), p.place + ': MMS columns');
  }
  parsed.rounds.forEach(r => assert.strictEqual(r.pairs.length * 2 + r.absent.length, 91));
});

test('T261031D: our pairing of every round is as good as MacMahon 3.10\'s', () => {
  const rs = replay(parsed), sum = (who, k) => rs.reduce((a, r) => a + r[who][k], 0);
  for (const r of rs) {
    assert.strictEqual(r.ours.rematches, 0, 'round ' + r.round + ' rematch');
    assert.ok(r.ours.mmsDiffSq <= r.real.mmsDiffSq, 'round ' + r.round + ' squared MMS difference');
    assert.ok(r.ours.mmsDiffMax <= r.real.mmsDiffMax, 'round ' + r.round + ' max MMS difference');
  }
  for (const k of ['sameClub', 'sameCountry', 'colourBad']) assert.ok(sum('ours', k) <= sum('real', k), k);
  // Known trade-off: round 5 avoids a same-club pair at +2 total MMS difference (same squared cost).
  assert.ok(sum('ours', 'mmsDiffSum') <= sum('real', 'mmsDiffSum') + 2, 'total MMS difference');
});

// More real tournaments (Honte/go-tournaments-archive): Dutch Championship 2025 (59 players, byes as "0+"),
// 2026 (69, handicap games), EGC 2014 main (458 players, 10 rounds). Real pairings may contain rematches
// (organiser's choice or a corrected file), so we compare totals and the worst gap per round.
for (const [file, players, rounds] of [['T250111F', 59, 7], ['T260117M', 69, 7], ['E140727A', 458, 10]]) {
  test(file + ': our pairing is as good as the real one (no rematch, totals, worst gap per round)', () => {
    const p = parse(fs.readFileSync(path.join(__dirname, 'fixtures', file + '.egd.txt'), 'latin1'));
    assert.strictEqual(p.players.length, players);
    assert.strictEqual(p.rounds.length, rounds);
    const rs = replay(p), sum = (who, k) => rs.reduce((a, r) => a + r[who][k], 0);
    for (const r of rs) {
      assert.strictEqual(r.ours.rematches, 0, 'round ' + r.round + ' rematch');
      assert.ok(r.ours.mmsDiffMax <= r.real.mmsDiffMax, 'round ' + r.round + ' max MMS difference');
    }
    for (const k of ['mmsDiffSq', 'mmsDiffSum', 'sameClub', 'sameCountry', 'colourBad']) assert.ok(sum('ours', k) <= sum('real', k), k);
  });
}
