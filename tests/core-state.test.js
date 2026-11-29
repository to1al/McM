// tests/core-state.test.js: tests for core/model.js and core/actions.js.
'use strict';
const assert = require('assert');

function sample() {
  let s = MM.model.newTournament('t1', { name: 'Club Cup', rounds: 3 });
  for (const n of ['Ann', 'Bob', 'Cid', 'Dan', 'Eve']) s = MM.actions.apply(s, 'addPlayer', { first: n, last: 'X', rank: '1k' });
  return s;
}

test('new tournament is valid', () => {
  assert.deepStrictEqual(MM.model.validate(MM.model.newTournament('t1', { name: 'A' })), []);
});

test('validate catches broken shapes', () => {
  const s = sample();
  const bad = JSON.parse(JSON.stringify(s));
  bad.players[1].id = 'p1';
  bad.meta.rounds = 0;
  const errs = MM.model.validate(bad);
  assert.ok(errs.some(e => /used twice/.test(e)), errs);
  assert.ok(errs.some(e => /meta.rounds/.test(e)), errs);
  assert.ok(MM.model.validate(null).length);
  const twice = MM.actions.apply(s, 'addRound', { pairs: [['p1', 'p2'], ['p1', 'p3']] });
  assert.ok(MM.model.validate(twice).some(e => /appears twice/.test(e)));
  const unknown = MM.actions.apply(s, 'addRound', { pairs: [['p1', 'p9']] });
  assert.ok(MM.model.validate(unknown).some(e => /unknown player/.test(e)));
  const res = MM.actions.apply(s, 'addRound', { pairs: [['p1', 'p2']] });
  res.rounds[0].pairs[0].result = 'X';
  assert.ok(MM.model.validate(res).some(e => /bad result/.test(e)));
});

test('new player id is max + 1', () => {
  let s = sample();
  s = MM.actions.apply(s, 'removePlayer', { id: 'p5' });
  s = MM.actions.apply(s, 'addPlayer', { first: 'Fay' });
  assert.strictEqual(s.players[s.players.length - 1].id, 'p5'); // max+1 after removing the max is fine: never referenced
  s = MM.actions.apply(s, 'removePlayer', { id: 'p2' });
  s = MM.actions.apply(s, 'addPlayer', { first: 'Gus' });
  assert.strictEqual(s.players[s.players.length - 1].id, 'p6');
});

test('actions do not mutate the input state', () => {
  const s = sample(), before = JSON.stringify(s);
  MM.actions.apply(s, 'setMeta', { field: 'name', value: 'New' });
  MM.actions.apply(s, 'addRound', { pairs: [['p1', 'p2']] });
  assert.strictEqual(JSON.stringify(s), before);
});

test('cannot remove a player who has games', () => {
  const s = MM.actions.apply(sample(), 'addRound', { pairs: [['p1', 'p2']], byes: ['p5'] });
  assert.throws(() => MM.actions.apply(s, 'removePlayer', { id: 'p1' }), /withdraw/);
  assert.throws(() => MM.actions.apply(s, 'removePlayer', { id: 'p5' }), /withdraw/);
  assert.throws(() => MM.actions.apply(s, 'nope', {}), /unknown action/);
});

test('checkpoints: pairing, round complete, before removing a round', () => {
  const s0 = sample();
  const s1 = MM.actions.apply(s0, 'addRound', { pairs: [['p1', 'p2'], ['p3', 'p4']], byes: ['p5'] });
  assert.deepStrictEqual(MM.actions.checkpoint('addRound', s0, s1), { when: 'after', reason: 'pairing-r1' });
  const s2 = MM.actions.apply(s1, 'setResult', { round: 1, board: 1, result: 'B' });
  assert.strictEqual(MM.actions.checkpoint('setResult', s1, s2), null);
  const s3 = MM.actions.apply(s2, 'setResult', { round: 1, board: 2, result: 'W' });
  assert.deepStrictEqual(MM.actions.checkpoint('setResult', s2, s3), { when: 'after', reason: 'complete-r1' });
  const s4 = MM.actions.apply(s3, 'setResult', { round: 1, board: 2, result: 'B' });
  assert.strictEqual(MM.actions.checkpoint('setResult', s3, s4), null); // editing a done round: not complete *again*
  assert.deepStrictEqual(MM.actions.checkpoint('removeLastRound', s4, MM.actions.apply(s4, 'removeLastRound')), { when: 'before', reason: 'before-remove-r1' });
});

test('settings, presets and skipped rounds', () => {
  let s = sample();
  s = MM.actions.apply(s, 'setSetting', { field: 'topBar', value: '3d' });
  s = MM.actions.apply(s, 'setSetting', { field: 'time.basic', value: 45 });
  assert.strictEqual(s.settings.topBar, '3d'); assert.strictEqual(s.settings.time.basic, 45);
  assert.throws(() => MM.actions.apply(s, 'setSetting', { field: 'nope', value: 1 }), /unknown setting/);
  assert.ok(MM.model.validate(MM.actions.apply(s, 'setSetting', { field: 'topBar', value: '99x' })).length, 'bad bar refused');
  s = MM.actions.apply(s, 'applyPreset', { name: 'club' });
  assert.strictEqual(s.meta.rounds, 4); assert.strictEqual(s.settings.handicap.on, true); assert.strictEqual(s.settings.handicap.reduction, 1);
  assert.deepStrictEqual(MM.model.validate(s), []);
  s = MM.actions.apply(s, 'setSkip', { id: 'p2', round: 3, skip: true });
  s = MM.actions.apply(s, 'setSkip', { id: 'p2', round: 1, skip: true });
  assert.deepStrictEqual(s.players[1].skip, [1, 3]);
  s = MM.actions.apply(s, 'addRound', { pairs: [['p1', 'p3']] });
  assert.throws(() => MM.actions.apply(s, 'setSkip', { id: 'p2', round: 1, skip: false }), /already paired/);
});

test('ranks parse and format', () => {
  assert.strictEqual(MM.rank.parse('1k'), -1); assert.strictEqual(MM.rank.parse('1d'), 0);
  assert.strictEqual(MM.rank.parse('30k'), -30); assert.strictEqual(MM.rank.parse(' 9D '), 8);
  assert.strictEqual(MM.rank.parse('1p'), 6); assert.strictEqual(MM.rank.parse('38k'), -38); assert.strictEqual(MM.rank.parse('41k'), null);
  assert.strictEqual(MM.rank.parse(''), null); assert.strictEqual(MM.rank.format(-12), '12k');
  assert.strictEqual(MM.rank.all().length, 39);
});
