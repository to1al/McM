// tests/persist.test.js: tests for core/persist.js (records, verification, migration, choosing the newest copy).
'use strict';
const assert = require('assert');
const P = () => MM.persist;
const NOW = Date.UTC(2026, 10, 28, 13, 5, 9);

function state(name) {
  let s = MM.model.newTournament('t1', { name: name || 'Club Cup' });
  s = MM.actions.apply(s, 'addPlayer', { first: 'Łukasz', last: 'Żółw' });
  return s;
}
const text = (s, rev) => P().toText(P().makeRecord(s, rev, NOW));

test('hash is FNV-1a 32-bit', () => {
  assert.strictEqual(P().hash(''), '811c9dc5');
  assert.strictEqual(P().hash('a'), 'e40c292c');
});

test('round trip: make, write, parse', () => {
  const s = state(), r = P().parse(text(s, 7));
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.record.rev, 7);
  assert.deepStrictEqual(r.record.state, s);
  assert.strictEqual(r.migratedFrom, undefined);
});

test('an invalid state is never turned into a record', () => {
  const s = state(); s.players.push({ id: 'p1' });
  assert.throws(() => P().makeRecord(s, 1, NOW), /invalid state/);
});

test('damaged copies are detected, never throw', () => {
  const t = text(state(), 3);
  assert.match(P().parse(t.slice(0, t.length - 20)).error, /JSON/);
  assert.match(P().parse('{"x":1}').error, /not a McM/);
  assert.match(P().parse(t.replace('Łukasz', 'Lukasz')).error, /check sum/);
  const newer = JSON.parse(t); newer.schema = 99;
  assert.match(P().parse(JSON.stringify(newer)).error, /newer McM/);
  // Hash fixed up, content invalid: still refused.
  const bad = JSON.parse(t); bad.state.meta.rounds = -1; bad.hash = P().hash(JSON.stringify(bad.state));
  assert.match(P().parse(JSON.stringify(bad)).error, /invalid content/);
});

test('old schema 0 is migrated', () => {
  const s0 = state(); s0.schema = 0; s0.meta.title = 'Old Cup'; delete s0.meta.name;
  const rec = { app: 'McM', schema: 0, id: 't1', rev: 4, savedAt: 'x', hash: P().hash(JSON.stringify(s0)), state: s0 };
  const r = P().parse(JSON.stringify(rec));
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.migratedFrom, 0);
  assert.strictEqual(r.record.schema, MM.model.SCHEMA);
  assert.strictEqual(r.record.state.meta.name, 'Old Cup');
  assert.strictEqual(r.record.hash, P().hash(JSON.stringify(r.record.state)));
});

test('schema 1 → 2 adds settings and skipped rounds', () => {
  const s1 = { schema: 1, id: 't9', meta: { name: 'A', place: '', dateFrom: '', dateTo: '', rounds: 3 },
    players: [{ id: 'p1', first: 'A', last: 'B', rank: '1k', club: '', country: '', egd: '' }], rounds: [] };
  const rec = { app: 'McM', schema: 1, id: 't9', rev: 2, savedAt: 'x', hash: P().hash(JSON.stringify(s1)), state: s1 };
  const r = P().parse(JSON.stringify(rec));
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.migratedFrom, 1);
  assert.deepStrictEqual(r.record.state.settings, MM.model.SETTINGS);
  assert.deepStrictEqual(r.record.state.players[0].skip, []);
});

test('schema 2 → 3: handicap enum becomes parameters; players get rating / preliminary / mmsAdjust', () => {
  const s2 = MM.model.newTournament('t8', { name: 'B' });
  s2.schema = 2; s2.settings.handicap = 'minus2'; delete s2.settings.tiebreak;
  s2.players.push({ id: 'p1', first: 'A', last: 'B', rank: '1k', club: '', country: '', egd: '', skip: [] });
  const rec = { app: 'McM', schema: 2, id: 't8', rev: 5, savedAt: 'x', hash: P().hash(JSON.stringify(s2)), state: s2 };
  const r = P().parse(JSON.stringify(rec));
  assert.ok(r.ok, r.error);
  assert.deepStrictEqual(r.record.state.settings.handicap, { on: true, reduction: 2, limit: 9, below: '', by: 'mms' });
  assert.deepStrictEqual(r.record.state.settings.tiebreak, ['MMS', 'SOS', 'SOSOS']);
  const p = r.record.state.players[0];
  assert.deepStrictEqual([p.rating, p.preliminary, p.mmsAdjust], [null, false, 0]);
});

test('pickNewest: highest valid rev wins, broken copies are reported', () => {
  const s = state();
  const res = P().pickNewest([
    { source: 'browser', text: text(s, 5) },
    { source: 'file', text: '{broken' },
    { source: 'checkpoint', text: text(s, 5) }
  ]);
  assert.strictEqual(res.best.record.rev, 5);
  assert.strictEqual(res.conflict, null);
  assert.strictEqual(res.all.filter(c => !c.ok).length, 1);
  assert.strictEqual(res.all[1].text, '{broken'); // original text kept (needed to back it up)
  assert.strictEqual(P().pickNewest([{ source: 'file', text: 'x' }]).best, null);
});

test('pickNewest: disagreeing copies ask, unless the older is a known ancestor', () => {
  const s1 = state(), s2 = MM.actions.apply(s1, 'addPlayer', { first: 'B' });
  const older = P().makeRecord(s1, 118, NOW), newer = P().makeRecord(s2, 120, NOW);
  const copies = [{ source: 'file', text: P().toText(older) }, { source: 'browser', text: P().toText(newer) }];
  const ask = P().pickNewest(copies);
  assert.strictEqual(ask.best.source, 'browser');
  assert.strictEqual(ask.conflict.older.source, 'file');
  // Browser saved both (file lagged behind): no question.
  assert.strictEqual(P().pickNewest(copies, { 118: older.hash, 120: newer.hash }).conflict, null);
  assert.ok(P().pickNewest(copies, { 118: 'deadbeef', 120: newer.hash }).conflict);
  // File is newer and not from this browser (edited on another PC): ask, even though the older browser copy is known.
  const other = [{ source: 'file', text: P().toText(newer) }, { source: 'browser', text: P().toText(older) }];
  const q = P().pickNewest(other, { 118: older.hash });
  assert.strictEqual(q.conflict.newer.source, 'file');
  // Same rev, different content: diverged → ask.
  const fork = [{ source: 'file', text: text(s1, 9) }, { source: 'browser', text: text(s2, 9) }];
  assert.ok(P().pickNewest(fork).conflict);
});

test('checkpoint file names sort by time and are safe', () => {
  const n = P().checkpointName(state('Puchar Łodzi 2026!'), 57, 'pairing-r2', new Date(2026, 10, 28, 14, 32, 5));
  assert.strictEqual(n, 'puchar-lodzi-2026-20261128-143205-r57-pairing-r2.mcm.json');
  assert.strictEqual(P().slug(''), 'tournament');
});
