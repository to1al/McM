// tests/scoring.test.js: core/scoring.js tie-breakers (SOS, SOSOS, SODOS), standings order, placesChanged; T261031D compared with MacMahon 3.10.
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { parse } = require('./egd-results');
const { toState: fromEgd } = require('./replay');
const A = (s, n, p) => MM.actions.apply(s, n, p);


const parsed = parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'T261031D.egd.txt'), 'latin1'));

test('T261031D: MMS, SOS, SOSOS and the order of the standings equal MacMahon 3.10\'s', () => {
  const s = fromEgd(parsed), tb = MM.scoring.tiebreaks(s);
  parsed.players.forEach((p, i) => {
    const t = tb[s.players[i].id];
    assert.strictEqual(t.MMS, p.nums[2], p.place + ': MMS for placement = without the ½ for rounds not played');
    assert.strictEqual(Math.floor(MM.scoring.scores(s)[s.players[i].id].mms2 / 2), p.nums[0], p.place + ': MMS incl. absences');
    assert.strictEqual(t.SOS, p.nums[3], p.place + ': SOS');
    assert.strictEqual(t.SOSOS, p.nums[4], p.place + ': SOSOS');
  });
  const order = MM.scoring.standings(s).map(r => s.players.indexOf(r.player) + 1);
  assert.deepStrictEqual(order, parsed.players.map(p => p.place));
});

function tiny() {
  let s = MM.model.newTournament('t1', { name: 'Cup', rounds: 3 });
  [['A', '2d'], ['B', '2d'], ['C', '2d'], ['D', '2d']].forEach(([n, rank]) => { s = A(s, 'addPlayer', { first: n, last: 'T', rank }); });
  return s;
}

test('tiebreaks: SODOS counts beaten opponents, draws ½; bye = virtual opponent at own start', () => {
  let s = tiny();
  s = A(s, 'addRound', { pairs: [['p1', 'p2'], ['p3', 'p4']], byes: [] });
  s = A(s, 'setResult', { round: 1, board: 1, result: 'B' });
  s = A(s, 'setResult', { round: 1, board: 2, result: 'D' });
  const t = MM.scoring.tiebreaks(s), start = 22; // 2d + 21 (1d = 21)
  assert.strictEqual(t.p1.SOS, start);
  assert.strictEqual(t.p1.SODOS, start);
  assert.strictEqual(t.p2.SODOS, 0);
  assert.strictEqual(t.p3.MMS, start + 0.5);
  assert.strictEqual(t.p3.SODOS, Math.floor(start + 0.5) / 2, 'draw: half the opponent');
  assert.strictEqual(t.p3.NBW, 0.5);
  s = A(s, 'addRound', { pairs: [['p1', 'p3']], byes: ['p2', 'p4'] });
  const t2 = MM.scoring.tiebreaks(s);
  assert.deepStrictEqual(t2.p2.parts[1], { opp: null, value: start, why: 'bye' });
  assert.strictEqual(t2.p2.SOSOS, t2.p1.SOS + start * 2);
});

test('standings: order follows settings.tiebreak; placesChanged counts moved players', () => {
  let s = tiny();
  s = A(s, 'addRound', { pairs: [['p1', 'p2'], ['p3', 'p4']], byes: [] });
  s = A(s, 'setResult', { round: 1, board: 1, result: 'B' });
  s = A(s, 'setResult', { round: 1, board: 2, result: 'W' });
  // p1 and p4 both won against equal opponents: shared place 1 by MMS-SOS-SOSOS.
  let st = MM.scoring.standings(s);
  assert.deepStrictEqual(st.map(r => r.place), [1, 1, 3, 3]);
  const s2 = A(s, 'setSetting', { field: 'tiebreak', value: ['MMS'] });
  assert.strictEqual(MM.scoring.placesChanged(s, s2), 0);
  const s3 = A(s, 'editPlayer', { id: 'p4', field: 'rank', value: '5d' });
  assert.ok(MM.scoring.placesChanged(s, s3) > 0, 'rank change moves p4 ahead alone');
});

// Three more real tournaments, made by other programs (Dutch Championships 2025/2026, EGC 2014: 586 players).
// They score rounds without a game their own way (e.g. a bye as a win), and the EGD file does not say how, so only
// players whose own games and opponents' games were all played can be compared: their SOS must match exactly.
test('SOS equals three other real tournaments wherever every game was played', () => {
  for (const [f, col, min] of [['T250111F', 2, 2], ['T260117M', 2, 3], ['E140727A', 2, 25]]) {
    const P = parse(fs.readFileSync(path.join(__dirname, 'fixtures', f + '.egd.txt'), 'latin1'));
    const s = fromEgd(P), tb = MM.scoring.tiebreaks(s), byPlace = new Map(P.players.map(p => [p.place, p]));
    const allPlayed = p => p.games.every(g => g) && p.games.every(g => byPlace.get(g.opp).games.every(x => x));
    let n = 0;
    P.players.forEach((p, k) => {
      if (!allPlayed(p)) return;
      n++;
      assert.strictEqual(tb[s.players[k].id].SOS, p.nums[col], f + ' place ' + p.place + ': SOS');
    });
    assert.ok(n >= min, f + ': players to compare: ' + n); // the Dutch Championships had many absences
  }
});
