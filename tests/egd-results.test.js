// tests/egd-results.test.js: the test helper tests/egd-results.js reads the notations other programs write (½ marks, '?' flags, forfeits, rounds without a game). Made-up players only.
'use strict';
const assert = require('assert');
const { parse } = require('./egd-results');

const HEAD = '; TC[T000000A]\n; EV[Made-up Cup]\n; HA[h9]\n;.\n';

test('egd-results: MacMahon 3.x "98=" is 98½, and "0=" / "4=" before the games are numbers, not games', () => {
  const p = parse(HEAD + [
    ' 1 Alpha Ann      3d CZ  Club  2=   2    2    4=   13   2+/w    3+/b    0=       |11111111',
    ' 2 Beta Bob       2d CZ  Club  0=   0    0    6    6    1-/b    0=      3-/w     |22222222',
    ' 3 Gamma Cid      1k SK  XXXX  1    1    1    5=   9    0=      1-/w    2+/b     |33333333',
  ].join('\n'));
  assert.deepStrictEqual(p.players[0].nums, [2.5, 2, 2, 4.5, 13]);
  assert.deepStrictEqual(p.players[1].nums, [0.5, 0, 0, 6, 6]);
  assert.strictEqual(p.rounds.length, 3);
  assert.deepStrictEqual(p.rounds[0].absent, [3]);
  assert.strictEqual(p.players[0].zero[2], '=');
});

test('egd-results: OpenGotha "895?" flags, "+!w0" forfeit, "0+" bye', () => {
  const p = parse(HEAD + [
    ' 1 Alpha Ann      3d AT  Wien  12   20   95?  1    2+!w0   0+       |11111111',
    ' 2 Beta Bob       2d AT  Wien  10   20   90   0    1-!b0   0=       |22222222',
  ].join('\n'));
  assert.deepStrictEqual(p.players[0].nums, [12, 20, 95, 1]);
  assert.strictEqual(p.players[0].games[0].forfeit, true);
  assert.strictEqual(p.players[0].games[0].colour, 'w');
  assert.deepStrictEqual(p.rounds[0].pairs, [{ black: 2, white: 1, winner: 'w', hcp: 0 }]);
  assert.deepStrictEqual(p.rounds[1].absent, [1, 2]);
  assert.strictEqual(p.players[0].zero[1], '+');
});
