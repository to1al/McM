// core/scoring.js: derived scores from stored inputs: initial MMS (bars), MMS, wins, colours; tie-breakers SOS/SOSOS/SODOS (as MacMahon 3.10); standings by settings.tiebreak. Exports: MM.scoring.{initial2, outcome, scores, tiebreaks, standings, placesChanged}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  // All MMS values are in HALF points (…2 suffix), so ½-point absences stay integers.

  /**
   * Starting MMS ×2. Swiss: everyone 0. MacMahon: rank, clamped to the bars, + 21 (1k = 20, 1d = 21),
   * members of the top group (core/top-group.js) start at the top bar, players unticked out of it one point lower, plus the player's mmsAdjust (3.x super bar).
   */
  function initial2(player, settings, inTop) {
    if (settings.system === 'swiss') return 0;
    return 2 * (barred(player, settings, inTop) + 21 + (player.mmsAdjust || 0));
  }
  function barred(player, settings, inTop) {
    var v = MM.rank.parse(player.rank);
    if (v === null) v = -30;
    var top = settings.topBar ? MM.rank.parse(settings.topBar) : null, bottom = settings.bottomBar ? MM.rank.parse(settings.bottomBar) : null;
    if (top !== null && (v > top || inTop)) v = top;
    if (top !== null && inTop === false && v >= top) v = top - 1; // unticked out of the top group
    if (bottom !== null && v < bottom) v = bottom;
    return v;
  }

  /** 'win' | 'loss' | 'draw' | null (not played yet) for player `id` in game g. Forfeit wins count as wins. */
  function outcome(g, id) {
    var r = g.result;
    if (r === null) return null;
    if (r === 'D') return 'draw';
    if (r === 'V') return 'win';
    if (r === 'L') return 'loss';
    return (r[0] === 'B') === (g.black === id) ? 'win' : 'loss';
  }

  /**
   * Scores after the first `upTo` rounds (default: all paired rounds).
   * @returns {Object<string, {mms2:number, initial2:number, wins:number, games:number, byes:number, absent:number, noShow:number, colourBal:number, lastColour:('B'|'W'|null), opponents:string[]}>}
   */
  function scores(state, upTo) {
    var st = state.settings, out = {}, top = MM.topGroup.members(state);
    if (upTo == null) upTo = state.rounds.length;
    state.players.forEach(function (p) {
      var i = initial2(p, st, !!top[p.id]);
      out[p.id] = { mms2: i, initial2: i, wins: 0, games: 0, byes: 0, absent: 0, noShow: 0, colourBal: 0, lastColour: null, opponents: [] };
    });
    for (var r = 0; r < upTo; r++) {
      var round = state.rounds[r], seen = {};
      round.pairs.forEach(function (g) {
        var b = out[g.black], w = out[g.white];
        seen[g.black] = seen[g.white] = true;
        b.colourBal++; w.colourBal--; b.lastColour = 'B'; w.lastColour = 'W';
        b.opponents.push(g.white); w.opponents.push(g.black);
        if (g.result === null) return; // not finished yet: no points
        b.games++; w.games++;
        [[b, g.black], [w, g.white]].forEach(function (x) {
          var o = outcome(g, x[1]);
          if (o === 'win') { x[0].mms2 += 2; x[0].wins++; } else if (o === 'draw') x[0].mms2++;
        });
      });
      round.byes.forEach(function (id) { seen[id] = true; out[id].byes++; out[id].mms2 += st.byeScore2; });
      state.players.forEach(function (p) {
        if (seen[p.id]) return;
        if (round.noShow.indexOf(p.id) >= 0) out[p.id].noShow++; // did not come: penalised, no points
        else { out[p.id].absent++; out[p.id].mms2 += st.absentScore2; }
      });
    }
    return out;
  }

  /**
   * Tie-breakers after the first `upTo` rounds, matching MacMahon 3.10 (verified on T261031D):
   * - MMS for placement leaves out the points for rounds not played (absentScore2), unless settings.placeAbsent 'with'; pairing and SOS include them.
   * - an opponent counts with their MMS rounded down to whole points, minus the handicap stones they gave
   *   (as white) or plus the stones they received; a round without a game (bye, absent) counts as a
   *   virtual opponent with the player's own starting MMS.
   *   settings.sosHalf 'keep': the opponent's ½ is kept instead of rounded down (SOSOS and SODOS follow).
   * - MMS (placement): settings.placeAbsent 'with' counts the absence points too, rounded down to a whole point.
   * - SOSOS: sum of the opponents' SOS; a round without a game counts own starting MMS × rounds.
   * - SODOS: like SOS, but only beaten opponents (½ for a draw).
   * @returns {Object<string, {MMS:number, NBW:number, SOS:number, SOSOS:number, SODOS:number, parts:Array}>}
   *   parts[r] = {opp, value, outcome} or {opp:null, value, why:'bye'|'absent'|'noShow'}, for explanations.
   */
  function tiebreaks(state, upTo) {
    if (upTo == null) upTo = state.rounds.length;
    var sc = scores(state, upTo), out = {};
    // Opponent's MMS incl. absence ½: rounded down to a whole point (MacMahon 3.10 default), or the ½ kept.
    var keep = state.settings.sosHalf === 'keep';
    var val = function (id) { return keep ? sc[id].mms2 / 2 : Math.floor(sc[id].mms2 / 2); };
    state.players.forEach(function (p) {
      var x = sc[p.id];
      var place = state.settings.placeAbsent === 'with' ? Math.floor(x.mms2 / 2) : (x.mms2 - x.absent * state.settings.absentScore2) / 2;
      out[p.id] = { MMS: place, NBW: x.wins, SOS: 0, SOSOS: 0, SODOS: 0, parts: [] };
    });
    for (var r = 0; r < upTo; r++) {
      var round = state.rounds[r], seen = {};
      round.pairs.forEach(function (g) {
        [[g.black, g.white, -1], [g.white, g.black, 1]].forEach(function (x) {
          var me = x[0], opp = x[1], v = val(opp) + x[2] * (g.handicap || 0), o = outcome(g, me);
          seen[me] = true;
          out[me].parts[r] = { opp: opp, value: v, outcome: o };
        });
      });
      state.players.forEach(function (p) {
        if (!seen[p.id]) out[p.id].parts[r] = { opp: null, value: Math.floor(sc[p.id].initial2 / 2), why: round.byes.indexOf(p.id) >= 0 ? 'bye' : round.noShow.indexOf(p.id) >= 0 ? 'noShow' : 'absent' };
      });
    }
    state.players.forEach(function (p) {
      var t = out[p.id];
      t.parts.forEach(function (x) {
        t.SOS += x.value;
        if (x.outcome === 'win') t.SODOS += x.value;
        else if (x.outcome === 'draw') { t.SODOS += x.value / 2; t.NBW += 0.5; }
      });
    });
    state.players.forEach(function (p) {
      var t = out[p.id];
      t.parts.forEach(function (x) { t.SOSOS += x.opp ? out[x.opp].SOS : x.value * upTo; });
    });
    return out;
  }

  /**
   * Rows sorted by settings.tiebreak (e.g. MMS, SOS, SOSOS), then rank, then id.
   * place is shared when every criterion is equal. row.t = this player's tiebreaks() entry.
   */
  function standings(state, upTo) {
    var tb = tiebreaks(state, upTo), sc = scores(state, upTo), crit = state.settings.tiebreak;
    var rows = state.players.map(function (p) {
      var rv = MM.rank.parse(p.rank);
      return { id: p.id, player: p, s: sc[p.id], t: tb[p.id], rankValue: rv === null ? -99 : rv };
    });
    var same = function (a, b) { return crit.every(function (c) { return a.t[c] === b.t[c]; }); };
    rows.sort(function (a, b) {
      for (var i = 0; i < crit.length; i++) { var d = b.t[crit[i]] - a.t[crit[i]]; if (d) return d; }
      return b.rankValue - a.rankValue || (a.id < b.id ? -1 : 1);
    });
    rows.forEach(function (r, i) { var prev = rows[i - 1]; r.place = prev && same(prev, r) ? prev.place : i + 1; });
    return rows;
  }

  /** How many players have a different place in `after` than in `before` (warning when settings change mid-tournament). */
  function placesChanged(before, after) {
    if (!before.rounds.length) return 0;
    var a = {}, n = 0;
    standings(before).forEach(function (r) { a[r.id] = r.place; });
    standings(after).forEach(function (r) { if (r.id in a && a[r.id] !== r.place) n++; });
    return n;
  }

  MM.scoring = { initial2: initial2, outcome: outcome, scores: scores, tiebreaks: tiebreaks, standings: standings, placesChanged: placesChanged };
})();
