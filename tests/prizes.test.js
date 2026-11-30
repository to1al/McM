// tests/prizes.test.js: core/prizes.js on Prague-style rules (places, cumulative "top EGF", best woman, prizes for points; only the biggest non-cumulative prize counts), filters, schema 6 → 7.
'use strict';
const assert = require('assert');
const A = (s, n, p) => MM.actions.apply(s, n, p);
const cat = (o) => Object.assign(MM.prizes.newCategory(o.who), o);

// 6 players, 2 rounds. Results make the order A, B, C, D, E, F (A 2 wins … F 0 wins).
function cup(list) {
  let s = MM.model.newTournament('t1', { name: 'Cup', rounds: 2 });
  [['A', '3d', 'CN'], ['B', '2d', 'CZ'], ['C', '1d', 'PL'], ['D', '1k', 'CZ'], ['E', '2k', 'DE'], ['F', '3k', 'CZ']]
    .forEach(([n, rank, country]) => { s = A(s, 'addPlayer', { first: n, last: 'T', rank, country }); });
  const id = n => s.players.find(p => p.first === n).id;
  s = A(s, 'addRound', { pairs: [[id('A'), id('B')], [id('C'), id('D')], [id('E'), id('F')]] });
  [0, 1, 2].forEach(i => { s = A(s, 'setResult', { round: 1, board: i + 1, result: 'B' }); });
  s = A(s, 'addRound', { pairs: [[id('A'), id('C')], [id('B'), id('E')], [id('D'), id('F')]] });
  [0, 1, 2].forEach(i => { s = A(s, 'setResult', { round: 2, board: i + 1, result: 'B' }); });
  const players = (list.players || []).map(id);
  s = A(s, 'setPrizes', { value: { currency: 'EUR', list: list.map(c => c.who === 'players' ? Object.assign({}, c, { players }) : c) } });
  return { s, id };
}
const won = (s, id) => MM.prizes.award(s).awards.map(a => a.cat + ':' + s.players.find(p => p.id === a.id).first + ':' + a.amount).join(' ');

test('prizes: places; a cumulative category is paid on top', () => {
  const { s } = cup([cat({ who: 'all', amounts: [700, 550, 450] }), cat({ who: 'countries', countries: ['CN'], exclude: true, amounts: [600, 500], cumulative: true })]);
  assert.strictEqual(won(s), '0:A:700 0:B:550 0:C:450 1:B:600 1:C:500');
  assert.deepStrictEqual(MM.prizes.award(s).total[s.players[1].id], 1150);
});

test('prizes: not cumulative = only the bigger prize, the smaller passes to the next eligible player', () => {
  const list = [cat({ who: 'all', amounts: [700, 550] }), cat({ who: 'players', amounts: [100] }), cat({ who: 'wins', wins: [1, 0], amounts: [80, 20] })];
  list.players = ['B', 'D'];
  const { s } = cup(list);
  // "Best woman" B is 2nd (550) → D gets it (100 > 80 for her 1 win); C and E get 80 for 1 win; F 20 for 0 wins.
  assert.strictEqual(won(s), '0:A:700 0:B:550 1:D:100 2:C:80 2:E:80 2:F:20');
});

test('prizes: rank band (either order), players without games are left out', () => {
  let { s } = cup([cat({ who: 'ranks', from: '1k', to: '5k', amounts: [50, 30] })]);
  assert.strictEqual(won(s), '0:D:50 0:E:30');
  s = A(s, 'addPlayer', { first: 'Z', last: 'T', rank: '2k' });
  assert.strictEqual(won(s), '0:D:50 0:E:30');
});

test('prizes: removing a player removes them from chosen-player lists; schema 6 → 7 adds an empty prize list', () => {
  const list = [cat({ who: 'players', amounts: [100] })]; list.players = ['F'];
  let { s, id } = cup(list);
  const f = MM.model.newTournament('t2', { name: 'X' });
  f.players.push(MM.model.newPlayer('p1', { last: 'Q' }));
  f.settings.prizes.list = [cat({ who: 'players', players: ['p1'], amounts: [5] })];
  const g = A(f, 'removePlayer', { id: 'p1' });
  assert.deepStrictEqual(g.settings.prizes.list[0].players, []);
  const old = JSON.parse(JSON.stringify(s)); old.schema = 6; delete old.settings.prizes;
  const P = MM.persist, rec = { app: 'McM', schema: 6, id: 't1', rev: 1, savedAt: 'x', hash: P.hash(JSON.stringify(old)), state: old };
  const r = P.parse(P.toText(rec));
  assert.ok(r.ok, r.error);
  assert.deepStrictEqual(r.record.state.settings.prizes, { currency: 'EUR', list: [] });
  assert.ok(id('F'));
});
