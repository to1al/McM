// tests/prizes.test.js: core/prizes.js on Prague-style rules (places, cumulative "top EGF", best woman, prizes for points; only the biggest non-cumulative prize counts), filters, ties (shared / full), schema 6 → 8.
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

test('prizes: removing a player removes them from chosen-player lists; schema 6 → 8 adds an empty prize list (ties shared)', () => {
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
  assert.deepStrictEqual(r.record.state.settings.prizes, { currency: 'EUR', list: [], ties: 'shared' });
  assert.ok(id('F'));
});

// Four 1d players, one round: P1 beats P2, P3 beats P4 → P1 = P3 (1st–2nd), P2 = P4 (3rd–4th).
function tied(ties, list) {
  let s = MM.model.newTournament('t1', { name: 'Tie', rounds: 1 });
  ['P1', 'P2', 'P3', 'P4'].forEach(n => { s = A(s, 'addPlayer', { first: n, last: 'T', rank: '1d' }); });
  s = A(s, 'addRound', { pairs: [['p1', 'p2'], ['p3', 'p4']] });
  s = A(s, 'setResult', { round: 1, board: 1, result: 'B' });
  s = A(s, 'setResult', { round: 1, board: 2, result: 'B' });
  return A(s, 'setPrizes', { value: { currency: 'EUR', ties, list } });
}
const paid = s => MM.prizes.award(s).awards.map(a => a.id + ':' + a.amount + (a.tie ? '=' + a.tie : '')).join(' ');

test('tied players: marked; shared = the prizes of their places split equally, full = each the best one', () => {
  const places = [cat({ who: 'all', amounts: [100, 60, 40] })];
  let s = tied('shared', places);
  assert.deepStrictEqual(MM.prizes.ties(MM.scoring.standings(s)), { p1: 2, p2: 2, p3: 2, p4: 2 });
  assert.strictEqual(paid(s), 'p1:80=2 p3:80=2 p2:20=2 p4:20=2', '(100+60)/2; the 3rd prize (40) split by the two tied for 3rd');
  s = tied('full', places);
  assert.strictEqual(paid(s), 'p1:100=2 p3:100=2 p2:40=2 p4:40=2');
  s = tied('shared', [cat({ who: 'all', amounts: [100, 50, 50] })].concat([cat({ who: 'players', players: ['p3', 'p4'], amounts: [90] })]));
  assert.strictEqual(paid(s), 'p1:100 p2:50=2 p4:50=2 p3:90', 'p3 takes 90 (more than a 75 share), so p1 is alone on 1st; p2 = p4 share 50 + 50');
  s = tied('shared', [cat({ who: 'all', amounts: [100, 60, 40] }), cat({ who: 'players', players: ['p4'], amounts: [30] })]);
  assert.strictEqual(paid(s), 'p1:80=2 p3:80=2 p2:40 p4:30', 'p4 takes 30 rather than half of 40; p2 then gets the whole 40');
});
