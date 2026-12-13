// tests/congress.test.js: European Go Congress tournaments 2015 / 2023 / 2025 (300–760 players; MacMahon 3.x and OpenGotha; files from EGD tournament cards via tools/egd-card.js): our pairing vs theirs, our MMS / SOS / SODOS / SOSOS / placement vs their numbers. Skipped without tests/fixtures/private/.
'use strict';
const assert = require('assert');
const { realTest } = require('./real');
const { replay, toState } = require('./replay');

const sum = (rs, who, k) => rs.reduce((a, r) => a + r[who][k], 0);
/** 2015 Open: one 10-round tournament uploaded as two weeks of 5 rounds (same places, numbers = all 10 rounds). */
function weeks(a, b) {
  const bp = new Map(b.players.map(p => [p.place, p]));
  for (const p of a.players) {
    const q = bp.get(p.place);
    assert.strictEqual(q.last, p.last, 'week 2 place ' + p.place);
    q.zero.forEach((z, r) => { if (z) p.zero[p.games.length + r] = z; });
    p.games = p.games.concat(q.games);
  }
  a.rounds = a.rounds.concat(b.rounds);
  return a;
}

// ---- Pairing: each round replayed from the real situation before it ---------------------------------------------
// Ours: no rematch, worst MMS gap per round never bigger, total gaps smaller, fewer colour repeats (players alternate).
// Club / country / colour balance are not asserted: the 2025 OpenGotha pairings have a few fewer of those, at bigger MMS gaps (ours puts MMS first).
const PAIRING = [['E150801B', 504, 5], [['E150726A', 'E150803A'], 761, 10], ['T230723B', 670, 10], ['T230723C', 344, 8],
  ['T250726B', 562, 5], ['T250720G', 616, 10], ['T250720H', 390, 8]];
for (const [files, players, rounds] of PAIRING) {
  const names = [].concat(files), title = names.join('+');
  realTest(title + ' (Congress): our pairing is as good as the real one (no rematch, worst gap per round, totals)', names, (a, b) => {
    const p = b ? weeks(a, b) : a;
    assert.strictEqual(p.players.length, players);
    assert.strictEqual(p.rounds.length, rounds);
    const rs = replay(p);
    for (const r of rs) {
      assert.strictEqual(r.ours.rematches, 0, 'round ' + r.round + ' rematch');
      assert.ok(r.ours.mmsDiffMax <= r.real.mmsDiffMax, 'round ' + r.round + ' max MMS difference');
    }
    for (const k of ['mmsDiffSum', 'mmsDiffSq', 'colourRepeat']) assert.ok(sum(rs, 'ours', k) < sum(rs, 'real', k), k);
  });
}

// ---- Scoring -----------------------------------------------------------------------------------------------------
function numbers(p) {
  const s = toState(p), sc = MM.scoring.scores(s), tb = MM.scoring.tiebreaks(s);
  return p.players.map((x, i) => Object.assign({ mms: sc[s.players[i].id].mms2 / 2 }, tb[s.players[i].id]));
}

// OpenGotha 2025 (absent '0=' ½, late '0-' 0): every MMS, SOS, SODOS, SOSOS equal; their standings are
// MMS incl. absence points (rounded down) > SOS > SODOS > SOSOS: ours with placeAbsent 'with' give the same order.
for (const file of ['T250726B', 'T250720H']) {
  realTest(file + ' (Congress, OpenGotha): MMS, SOS, SODOS, SOSOS and the standings order equal the real ones', [file], p => {
    const o = numbers(p);
    p.players.forEach((x, i) => {
      assert.strictEqual(Math.floor(o[i].mms), x.nums[0], x.place + ': MMS');
      ['SOS', 'SODOS', 'SOSOS'].forEach((k, c) => assert.strictEqual(o[i][k], x.nums[c + 1], x.place + ': ' + k));
    });
    const s = toState(p);
    s.settings.placeAbsent = 'with';
    s.settings.tiebreak = ['MMS', 'SOS', 'SODOS', 'SOSOS'];
    assert.deepStrictEqual(MM.scoring.standings(s).map(r => s.players.indexOf(r.player) + 1), p.players.map(x => x.place), 'standings order');
  });
}

// MacMahon 3.x 2023: their MMS = ours and their placement score ScoreX = our placement MMS (absence points left out),
// either exact or with our ½ rounded down (both happen: '25=' = 25½ kept for one player, dropped for others).
for (const file of ['T230723B', 'T230723C']) {
  realTest(file + ' (Congress, MacMahon): MMS and placement MMS (their ScoreX) equal, or ours with the ½ dropped', [file], p => {
    const o = numbers(p), same = (ours, theirs) => theirs === ours || theirs === Math.floor(ours);
    let exact = 0;
    p.players.forEach((x, i) => {
      assert.ok(same(o[i].mms, x.nums[0]), x.place + ': MMS ' + o[i].mms + ' vs ' + x.nums[0]);
      assert.ok(same(o[i].MMS, x.nums[2]), x.place + ': placement MMS ' + o[i].MMS + ' vs ScoreX ' + x.nums[2]);
      if (o[i].MMS === x.nums[2]) exact++;
    });
    assert.ok(exact >= p.players.length - 2, 'ScoreX exact for all but ' + (p.players.length - exact));
  });
}

// MacMahon 3.x 2015 weekend: MMS equal; SOS equal except for 3 of the players with a bye ('0+'): 1 higher in
// the file (their bye's virtual opponent; rule not found: other bye players match).
realTest('E150801B (Congress 2015 weekend, MacMahon): MMS equal, SOS equal except 3 players after a bye (+1)', ['E150801B'], p => {
  const o = numbers(p);
  let off = 0;
  p.players.forEach((x, i) => {
    assert.strictEqual(Math.floor(o[i].mms), x.nums[0], x.place + ': MMS');
    const d = x.nums[2] - o[i].SOS;
    assert.ok(d === 0 || d === 1 && x.zero.includes('+'), x.place + ': SOS ' + o[i].SOS + ' vs ' + x.nums[2]);
    off += d;
  });
  assert.strictEqual(off, 3, 'players with SOS 1 higher in the file');
});
