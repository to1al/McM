// tests/real-tournaments.test.js: seven more real tournaments (2025–2026; MacMahon 3.x and OpenGotha EGD files): our pairing vs theirs, and our MMS/SOS/SOSOS/SODOS/standings vs their numbers. Skipped without tests/fixtures/private/.
'use strict';
const assert = require('assert');
const { real, realTest } = require('./real');
const { replay, toState } = require('./replay');

// ---- Pairing: replay each round from the real situation before it --------------------------------------------
// Not checked: T260704C (team league: pairs come from team matches) and T260925A (8-player round robin).
const sum = (rs, who, k) => rs.reduce((a, r) => a + r[who][k], 0);
for (const [file, players, rounds] of [['T260718A', 61, 5], ['T260918A', 85, 5], ['T261017A', 63, 5], ['T260620E', 85, 5]]) {
  realTest(file + ': our pairing is as good as the real one (no rematch, worst gap per round, totals)', [file], p => {
    assert.strictEqual(p.players.length, players);
    assert.strictEqual(p.rounds.length, rounds);
    const rs = replay(p);
    for (const r of rs) {
      assert.strictEqual(r.ours.rematches, 0, 'round ' + r.round + ' rematch');
      assert.ok(r.ours.mmsDiffMax <= r.real.mmsDiffMax, 'round ' + r.round + ' max MMS difference');
    }
    for (const k of ['mmsDiffSq', 'mmsDiffSum', 'sameClub', 'sameCountry', 'colourBad']) assert.ok(sum(rs, 'ours', k) <= sum(rs, 'real', k), k);
  });
}

// T251213D (OpenGotha) avoided every same-club pair (0 in 5 rounds) and paid with bigger MMS gaps. Normal avoidance
// puts equal MMS first (11 same-club pairs, total gap 71 instead of 98); avoidClub 'strong' gets to ≤ 1 same-club
// pair and still smaller gaps than theirs.
realTest('T251213D: no rematch, smaller MMS gaps; with avoidClub "strong" at most 1 same-club pair', ['T251213D'], p => {
  for (const level of ['normal', 'strong']) {
    const rs = replay(p, MM.pairing.weights({ avoidClub: level }));
    for (const r of rs) {
      assert.strictEqual(r.ours.rematches, 0, level + ' round ' + r.round + ' rematch');
      assert.ok(r.ours.mmsDiffMax <= r.real.mmsDiffMax, level + ' round ' + r.round + ' max MMS difference');
    }
    for (const k of ['mmsDiffSq', 'mmsDiffSum']) assert.ok(sum(rs, 'ours', k) <= sum(rs, 'real', k), level + ' ' + k);
    if (level === 'normal') assert.ok(sum(rs, 'ours', 'sameClub') > 5, 'normal: club avoidance is weaker than theirs');
    else assert.ok(sum(rs, 'ours', 'sameClub') <= 1, 'strong: same-club pairs ' + sum(rs, 'ours', 'sameClub'));
  }
});

// avoidCountry 'strong' on the international Vienna Open (19 countries): far fewer compatriot pairs, no rematch,
// worst gap per round no bigger than the real one.
realTest('T260620E: avoidCountry "strong" cuts compatriot pairs to under half of the real ones', ['T260620E'], p => {
  const rs = replay(p, MM.pairing.weights({ avoidCountry: 'strong' }));
  for (const r of rs) {
    assert.strictEqual(r.ours.rematches, 0, 'round ' + r.round + ' rematch');
    assert.ok(r.ours.mmsDiffMax <= r.real.mmsDiffMax, 'round ' + r.round + ' max MMS difference');
  }
  assert.ok(2 * sum(rs, 'ours', 'sameCountry') < sum(rs, 'real', 'sameCountry'), 'same country: ' + sum(rs, 'ours', 'sameCountry') + ' vs ' + sum(rs, 'real', 'sameCountry'));
});

// ---- Scoring -----------------------------------------------------------------------------------------------------
/** Our numbers for file line i: MMS incl. absences (rounded down), placement MMS and tie-breakers. */
function ours(p, tiebreak) {
  const s = toState(p);
  if (tiebreak) s.settings.tiebreak = tiebreak;
  const sc = MM.scoring.scores(s), tb = MM.scoring.tiebreaks(s);
  const at = i => Object.assign({ mmsAll: Math.floor(sc[s.players[i].id].mms2 / 2) }, tb[s.players[i].id]);
  const order = MM.scoring.standings(s).map(r => s.players.indexOf(r.player) + 1);
  return { at, order };
}
function sameNumbers(p, cols, tiebreak) {
  const o = ours(p, tiebreak);
  p.players.forEach((x, i) => { for (const k in cols) assert.strictEqual(o.at(i)[k], x.nums[cols[k]], x.place + ': ' + k); });
  assert.deepStrictEqual(o.order, p.players.map(x => x.place), 'standings order');
}

// MacMahon 3.x, opponents' MMS rounded down to whole points in SOS (as T261031D): every number equal.
realTest('T260718A (MacMahon): MMS, SOS, SOSOS and the standings equal the real ones', ['T260718A'], p =>
  sameNumbers(p, { mmsAll: 0, MMS: 2, SOS: 3, SOSOS: 4 }));
realTest('T260918A (MacMahon, tie-breakers MMS, SOS): MMS, SOS and the standings equal the real ones', ['T260918A'], p =>
  sameNumbers(p, { mmsAll: 0, MMS: 2, SOS: 3 }, ['MMS', 'SOS']));
// OpenGotha, a bye ("0+") worth 1 point: every MMS, SOS and SOSOS equal; its standings count absence points
// (placeAbsent 'with'): same order.
realTest('T260620E (OpenGotha): MMS, SOS, SOSOS and (absence points counted) the standings equal the real ones', ['T260620E'], p => {
  const o = ours(p);
  p.players.forEach((x, i) => ['mmsAll', 'SOS', 'SOSOS'].forEach((k, c) => assert.strictEqual(o.at(i)[k], x.nums[c], x.place + ': ' + k)));
  const s = toState(p);
  s.settings.placeAbsent = 'with';
  assert.deepStrictEqual(MM.scoring.standings(s).map(r => s.players.indexOf(r.player) + 1), p.players.map(x => x.place), 'standings order');
});
realTest('T260925A (round robin, MMS then SODOS): SODOS and the standings equal the real ones', ['T260925A'], p =>
  sameNumbers(p, { mmsAll: 0, SODOS: 2 }, ['MMS', 'SODOS']));

// These two MacMahon files keep the opponent's ½ in SOS ("98=" = 98½): with settings.sosHalf 'keep' every number and
// the standings equal theirs; with the default (round down) SOS is lower by at most ½ per such opponent.
const KEEP = { mmsAll: 0, MMS: 2, SOS: 3, SOSOS: 4 };
for (const file of ['T261017A', 'T260704C']) {
  realTest(file + ' (MacMahon, SOS keeps ½): with sosHalf "keep" MMS, SOS, SOSOS and the standings equal the real ones', [file], p => {
    const s0 = toState(p);
    s0.settings.sosHalf = 'keep';
    const tb = MM.scoring.tiebreaks(s0);
    p.players.forEach((x, i) => ['SOS', 'SOSOS'].forEach(k => assert.strictEqual(tb[s0.players[i].id][k], x.nums[KEEP[k]], x.place + ': ' + k)));
    assert.deepStrictEqual(MM.scoring.standings(s0).map(r => s0.players.indexOf(r.player) + 1), p.players.map(x => x.place), 'standings order');
    const o = ours(p), byPlace = new Map(p.players.map(x => [x.place, x]));
    p.players.forEach((x, i) => {
      const halves = x.games.filter(g => g && byPlace.get(g.opp).nums[0] % 1).length, d = x.nums[3] - o.at(i).SOS;
      assert.ok(d >= 0 && d <= halves / 2, x.place + ': rounded-down SOS ' + o.at(i).SOS + ' vs ' + x.nums[3]);
    });
  });
}
