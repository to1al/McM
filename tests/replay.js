// tests/replay.js: replay a real tournament round by round: same players, MMS and history as before each real round; our pairing vs the real one. Also a real EGD file as our state. Exports: replay(parsed, weights?) → [{round, n, real, ours, ourPairs}], toState(parsed), initialMms2, zero2.
'use strict';
const { metrics } = require('./metrics');

// EGD uses XXXX for "no club": never counts as the same club.
const clubOf = c => (c === 'XXXX' || c === '-' ? '' : c);
const id = place => 'p' + place;

/** Points (×2) for a round without a game: '0+' = 1, '0=' = ½, '0-' = 0. */
const zero2 = res => (res === '+' ? 2 : res === '-' ? 0 : 1);

/**
 * Starting MMS in half points (EGD files carry none): final MMS (column 1, rounded down) − game points − points
 * for rounds without a game; an odd result means a ½ was rounded away, so round up to whole points.
 */
function initialMms2(p) {
  let v = 2 * p.nums[0];
  p.games.forEach((g, r) => { v -= g ? (g.res === '+' ? 2 : g.res === '=' ? 1 : 0) : zero2(p.zero[r]); });
  return v % 2 ? v + 1 : v;
}

/**
 * A real tournament as our state (needs core/ loaded): starting MMS via mmsAdjust (the file has no bars),
 * rounds as played, '0+' as a bye worth 1 point, '0-' / '-' as a no-show (0); names, rank, country, club ('XXXX' = none) and PIN from the file.
 */
function toState(parsed) {
  const A = (s, n, p) => MM.actions.apply(s, n, p);
  let s = MM.model.newTournament('t', { name: parsed.header.EV || 'T', rounds: parsed.rounds.length });
  s.settings.topBar = s.settings.bottomBar = '';
  for (const p of parsed.players) {
    s = A(s, 'addPlayer', { first: p.first.replace(/_/g, ' '), last: p.last.replace(/_/g, ' '), rank: p.rank.toLowerCase(), club: clubOf(p.club), country: p.country, egd: p.egd });
    const me = s.players[s.players.length - 1];
    me.mmsAdjust = initialMms2(p) / 2 - (MM.rank.parse(me.rank) + 21);
  }
  // Places may have gaps (a line commented out in the file): look players up by place.
  const at = new Map(parsed.players.map((p, i) => [p.place, i])), id = place => s.players[at.get(place)].id;
  // '0+' = a bye counted as a win (OpenGotha, Dutch files): our bye with byeScore2 = 1 point; '0=' stays absent (½).
  if (parsed.players.some(p => p.zero.includes('+'))) s.settings.byeScore2 = 2;
  for (const [ri, r] of parsed.rounds.entries()) {
    const byes = r.absent.filter(pl => parsed.players[at.get(pl)].zero[ri] === '+').map(id);
    s = A(s, 'addRound', { pairs: r.pairs.map(g => [id(g.black), id(g.white), g.hcp]), byes });
    r.pairs.forEach((g, i) => { s = A(s, 'setResult', { round: s.rounds.length, board: i + 1, result: g.winner === 'b' ? 'B' : g.winner === 'w' ? 'W' : 'D' }); });
    // '0-' / '-' = a round without a game worth 0 points: our no-show (penalised).
    r.absent.filter(pl => parsed.players[at.get(pl)].zero[ri] === '-').forEach(pl => { s = A(s, 'setNoShow', { round: ri + 1, id: id(pl), on: true }); });
  }
  return s;
}

function replay(parsed, weights) {
  const { players, rounds } = parsed, byPlace = new Map(players.map(p => [p.place, p]));
  const state = new Map(players.map(p => [id(p.place), {
    id: id(p.place), place: p.place, mms2: initialMms2(p), club: clubOf(p.club), country: p.country, colourBal: 0, lastColour: null
  }]));
  const played = new Set(), out = [];
  rounds.forEach((r, ri) => {
    const absent = new Set(r.absent.map(id));
    // Seeding order: MMS, then the order of the file (a stand-in for rank/rating).
    const present = [...state.values()].filter(s => !absent.has(s.id)).sort((a, b) => b.mms2 - a.mms2 || a.place - b.place);
    const snap = new Map(present.map(s => [s.id, Object.assign({}, s)]));
    const ctx = { byId: snap, played: new Set(played) };
    const realPairs = r.pairs.map(g => [id(g.black), id(g.white)]);
    const ours = MM.pairing.pairRound(present.map(s => snap.get(s.id)), { played: ctx.played, w: weights, round: ri + 1 });
    out.push({ round: ri + 1, n: present.length, real: metrics(realPairs, ctx), ours: metrics(ours.pairs, ctx), ourPairs: ours.pairs });
    // Apply the REAL round, so the next round starts from the real situation.
    for (const g of r.pairs) {
      const b = state.get(id(g.black)), w = state.get(id(g.white));
      played.add(b.id + '|' + w.id).add(w.id + '|' + b.id);
      b.colourBal++; w.colourBal--; b.lastColour = 'B'; w.lastColour = 'W';
      if (g.winner === 'b') b.mms2 += 2; else if (g.winner === 'w') w.mms2 += 2; else { b.mms2++; w.mms2++; }
    }
    for (const a of absent) state.get(a).mms2 += zero2(byPlace.get(state.get(a).place).zero[ri]); // a round without a game
  });
  return out;
}

module.exports = { replay, initialMms2, zero2, toState };
