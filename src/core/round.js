// core/round.js: make the next round (participants, bye, pairing, handicap), lock & re-pair, board fix-up after a swap; describe a round for the screens (boards, warnings, why, progress). Exports: MM.round.{score, participants, make, remake, fixBoard, boards, progress, current}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  /** Players who play round k (1-based): not skipping it. */
  function participants(state, k) {
    return state.players.filter(function (p) { return p.skip.indexOf(k) < 0; });
  }

  function playedSet(rounds) {
    var s = new Set();
    rounds.forEach(function (r) { r.pairs.forEach(function (g) { s.add(g.black + '|' + g.white); s.add(g.white + '|' + g.black); }); });
    return s;
  }
  function avoidSet(state) {
    var s = new Set();
    state.settings.avoid.forEach(function (x) { s.add(x[0] + '|' + x[1]); s.add(x[1] + '|' + x[0]); });
    return s;
  }

  var rankOf = function (p) { var v = MM.rank.parse(p.rank); return v === null ? -99 : v; };
  var num = function (p) { return +p.id.slice(1); };
  var info = function (p, sc) { return { id: p.id, mms2: sc[p.id].mms2, club: p.club, country: p.country, colourBal: sc[p.id].colourBal, lastColour: sc[p.id].lastColour }; };

  var gor = function (p) { return MM.rank.strength(p); };
  /** Seeding order: MMS, then EGD rating (estimated from the rank when missing), then rank, then entry order. */
  function seedSort(list, sc) {
    return list.slice().sort(function (a, b) {
      return sc[b.id].mms2 - sc[a.id].mms2 || gor(b) - gor(a) || rankOf(b) - rankOf(a) || num(a) - num(b);
    });
  }

  /**
   * Pair `list` for round k (sc = scores before round k). Bye (odd count): lowest MMS among those with the
   * fewest byes; then weakest (rating, else rank); then latest entry. With handicap the weaker player takes black.
   * @returns {{pairs: Array<[string, string, number]>, byes: string[]}}  [black, white, handicap]
   */
  function pairList(state, k, list, sc) {
    var byes = [];
    if (list.length % 2) {
      var bye = list.slice().sort(function (a, b) {
        return sc[a.id].byes - sc[b.id].byes || sc[a.id].mms2 - sc[b.id].mms2 || gor(a) - gor(b) || rankOf(a) - rankOf(b) || num(b) - num(a);
      })[0];
      byes.push(bye.id);
      list = list.filter(function (p) { return p.id !== bye.id; });
    }
    var seeded = seedSort(list, sc), byId = {};
    seeded.forEach(function (p) { byId[p.id] = p; });
    if (!seeded.length) return { pairs: [], byes: byes };
    var ctx = { played: playedSet(state.rounds.slice(0, k - 1)), avoid: avoidSet(state), round: k, w: MM.pairing.weights(state.settings) };
    var res = MM.pairing.pairRound(seeded.map(function (p) { return info(p, sc); }), ctx);
    return {
      pairs: res.pairs.map(function (x) {
        var g = MM.handicap.game(state.settings, byId[x[0]], byId[x[1]], sc[x[0]].mms2, sc[x[1]].mms2);
        return g.handicap ? [g.black, g.white, g.handicap] : [x[0], x[1], 0];
      }),
      byes: byes
    };
  }

  /**
   * Pair the next round. Returns the payload for MM.app.do('addRound', …): {pairs, byes}.
   * Seeding: MMS, rating, rank; split-and-fold / split-and-slip inside a score group (core/pairing.js).
   */
  function make(state) {
    var k = state.rounds.length + 1;
    if (k > state.meta.rounds) throw new Error('all ' + state.meta.rounds + ' rounds are paired');
    var list = participants(state, k);
    if (list.length < 2) throw new Error('not enough players for round ' + k);
    return pairList(state, k, list, MM.scoring.scores(state));
  }

  /**
   * Lock & re-pair: keep the boards listed in `keep` (board numbers) of the last round and pair everyone
   * else again (the bye too). Boards are renumbered, strongest first. Payload for MM.app.do('replaceRound', …).
   */
  function remake(state, keep) {
    var k = state.rounds.length, r = state.rounds[k - 1];
    if (!r) throw new Error('no round to re-pair');
    if (r.pairs.some(function (g) { return keep.indexOf(g.board) < 0 && g.result !== null; })) throw new Error('boards with a result must stay locked');
    var kept = r.pairs.filter(function (g) { return keep.indexOf(g.board) >= 0; }), inKept = {};
    kept.forEach(function (g) { inKept[g.black] = inKept[g.white] = true; });
    var sc = MM.scoring.scores(state, k - 1);
    var res = pairList(state, k, participants(state, k).filter(function (p) { return !inKept[p.id]; }), sc);
    var all = kept.map(function (g) { return [g.black, g.white, g.handicap, g.result]; })
      .concat(res.pairs.map(function (x) { return x.concat([null]); }));
    var top = function (x) { return Math.max(sc[x[0]].mms2, sc[x[1]].mms2); };
    all.sort(function (x, y) { return top(y) - top(x); }); // stable: equal groups keep their order
    return { round: k, pairs: all, byes: res.byes };
  }

  /**
   * After a manual change of board g in round k (a swap): recompute its handicap; with handicap the weaker
   * player takes black. Mutates g (core/actions.js calls it on its own copy of the state).
   */
  function fixBoard(state, k, g) {
    var sc = MM.scoring.scores(state, k - 1), byId = {};
    state.players.forEach(function (p) { byId[p.id] = p; });
    var x = MM.handicap.game(state.settings, byId[g.black], byId[g.white], sc[g.black].mms2, sc[g.white].mms2);
    g.handicap = x.handicap;
    if (x.handicap) { g.black = x.black; g.white = x.white; }
  }

  /**
   * Boards of round k with MMS before the round, warnings (rematch, avoid, sameClub, mmsDiff in points)
   * and `why` = the pairing cost parts (MM.pairing.explain) for "why this pairing?".
   */
  function boards(state, k) {
    var r = state.rounds[k - 1], sc = MM.scoring.scores(state, k - 1), byId = {};
    state.players.forEach(function (p) { byId[p.id] = p; });
    var ctx = { played: playedSet(state.rounds.slice(0, k - 1)), avoid: avoidSet(state), round: k, w: MM.pairing.weights(state.settings) };
    return r.pairs.map(function (g) {
      var b = byId[g.black], w = byId[g.white], warn = [];
      var d = Math.abs(sc[g.black].mms2 - sc[g.white].mms2) / 2;
      if (ctx.played.has(g.black + '|' + g.white)) warn.push({ code: 'rematch' });
      if (ctx.avoid.has(g.black + '|' + g.white)) warn.push({ code: 'avoid' });
      if (b.club && b.club === w.club) warn.push({ code: 'sameClub', club: b.club });
      if (d >= 2) warn.push({ code: 'mmsDiff', diff: d });
      return {
        board: g.board, black: b, white: w, result: g.result, handicap: g.handicap,
        mmsB: sc[g.black].mms2 / 2, mmsW: sc[g.white].mms2 / 2, warnings: warn,
        why: MM.pairing.explain(info(b, sc), info(w, sc), ctx).parts
      };
    });
  }

  function progress(state, k) {
    var r = state.rounds[k - 1];
    if (!r) return { done: 0, total: 0 };
    return { done: r.pairs.filter(function (g) { return g.result !== null; }).length, total: r.pairs.length };
  }

  /** Where the tournament is: {round: last paired round (0 = none), complete: all its results in}. */
  function current(state) {
    var n = state.rounds.length, p = progress(state, n);
    return { round: n, complete: n > 0 && p.done === p.total };
  }

  /** Score of a game for display: {b, w, forfeit} with '1' / '0' / '½', or null if no result yet. Both lose = 0 : 0. */
  function score(g) {
    if (g.result === null) return null;
    // Display boards (boards()) hold player records, stored rounds hold ids: compare by id.
    var bId = typeof g.black === 'string' ? g.black : g.black.id, wId = typeof g.white === 'string' ? g.white : g.white.id, plain = { black: bId, white: wId, result: g.result };
    var pts = function (id) { var o = MM.scoring.outcome(plain, id); return o === 'win' ? '1' : o === 'draw' ? '½' : '0'; };
    return { b: pts(bId), w: pts(wId), forfeit: g.result.length === 2 };
  }

  MM.round = { score: score, participants: participants, make: make, remake: remake, fixBoard: fixBoard, boards: boards, progress: progress, current: current };
})();
