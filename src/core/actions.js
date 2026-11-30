// core/actions.js: pure state changes behind MM.app.do(name, payload). Exports: MM.actions.{apply(state, name, payload) → newState, checkpoint(name, prev, next) → ?{when, reason}, names}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  var clone = function (s) { return JSON.parse(JSON.stringify(s)); };
  var fail = function (msg) { var e = new Error(msg); e.userError = true; throw e; };
  var PLAYER_FIELDS = ['first', 'last', 'rank', 'club', 'country', 'egd'];
  var OTHER_FIELDS = ['rating', 'preliminary', 'mmsAdjust'];
  var META_FIELDS = ['name', 'place', 'country', 'dateFrom', 'dateTo', 'rounds'];

  function inAnyRound(s, id) {
    return s.rounds.some(function (r) {
      return r.byes.indexOf(id) >= 0 || r.pairs.some(function (p) { return p.black === id || p.white === id; });
    });
  }
  function roundDone(r) { return r.pairs.length > 0 && r.pairs.every(function (p) { return p.result !== null; }); }

  // Each handler mutates its own clone `s`; the caller's state is never touched.
  var H = {
    setMeta: function (s, a) {
      if (META_FIELDS.indexOf(a.field) < 0) fail('unknown field ' + a.field);
      s.meta[a.field] = a.value;
    },
    addPlayer: function (s, a) {
      s.players.push(MM.model.newPlayer(MM.model.nextPlayerId(s), a));
    },
    editPlayer: function (s, a) {
      var p = s.players.find(function (x) { return x.id === a.id; });
      if (!p) fail('no player ' + a.id);
      if (PLAYER_FIELDS.indexOf(a.field) >= 0) p[a.field] = String(a.value).trim();
      else if (OTHER_FIELDS.indexOf(a.field) >= 0) p[a.field] = a.value; // types checked by MM.model.validate
      else fail('unknown field ' + a.field);
    },
    /** Players without a rating get the estimate from their rank (MM.rank.strength): one undo step. */
    fillRatings: function (s) {
      var n = 0;
      s.players.forEach(function (p) { if (p.rating === null && MM.rank.valid(p.rank)) { p.rating = MM.rank.strength(p); n++; } });
      if (!n) fail('no player without a rating has a rank');
    },
    /** Several players at once (registration import): one action, one undo step. */
    addPlayers: function (s, a) {
      (a.players || []).forEach(function (f) { s.players.push(MM.model.newPlayer(MM.model.nextPlayerId(s), f)); });
    },
    /** Withdrawal: the player skips every round not paired yet (their games so far stay). */
    withdraw: function (s, a) {
      var p = s.players.find(function (x) { return x.id === a.id; });
      if (!p) fail('no player ' + a.id);
      for (var k = s.rounds.length + 1; k <= s.meta.rounds; k++) if (p.skip.indexOf(k) < 0) p.skip.push(k);
      p.skip.sort(function (x, y) { return x - y; });
    },
    /** Rounds a player will not play. Rounds already paired can't change here (edit the pairing). */
    setSkip: function (s, a) {
      var p = s.players.find(function (x) { return x.id === a.id; });
      if (!p) fail('no player ' + a.id);
      if (a.round <= s.rounds.length) fail('round ' + a.round + ' is already paired');
      p.skip = p.skip.filter(function (r) { return r !== a.round; });
      if (a.skip) p.skip.push(a.round);
      p.skip.sort(function (x, y) { return x - y; });
    },
    /** field: a key of settings, or 'time.<key>'. */
    setSetting: function (s, a) {
      var path = String(a.field).split('.'), o = s.settings;
      if (path.length > 2 || !(path[0] in o) || (path.length === 2 && !(o[path[0]] && path[1] in o[path[0]]))) fail('unknown setting ' + a.field);
      if (path.length === 2) o[path[0]][path[1]] = a.value; else o[path[0]] = a.value;
    },
    applyPreset: function (s, a) {
      var pr = MM.model.PRESETS[a.name];
      if (!pr) fail('unknown preset ' + a.name);
      if (s.rounds.length > pr.rounds) fail('more rounds already paired than the preset has');
      s.meta.rounds = pr.rounds;
      Object.keys(pr.settings).forEach(function (k) { s.settings[k] = JSON.parse(JSON.stringify(pr.settings[k])); });
    },
    // value true/false; when it equals the automatic choice the tick goes back to automatic (null).
    setTopGroup: function (s, a) {
      var p = s.players.find(function (x) { return x.id === a.id; });
      if (!p) fail('unknown player');
      p.topGroup = null;
      if (MM.topGroup.autoValue(s, a.id) !== !!a.value) p.topGroup = !!a.value;
    },
    /** Replace the prize categories (ui/prizes.js edits a copy): one undo step per change. */
    setPrizes: function (s, a) { s.settings.prizes = JSON.parse(JSON.stringify(a.value)); },
    removePlayer: function (s, a) {
      if (inAnyRound(s, a.id)) fail('player has games; withdraw instead');
      s.players = s.players.filter(function (x) { return x.id !== a.id; });
      s.settings.avoid = s.settings.avoid.filter(function (x) { return x.indexOf(a.id) < 0; });
      s.settings.prizes.list.forEach(function (c) { c.players = c.players.filter(function (id) { return id !== a.id; }); });
    },
    // pairs: [[blackId, whiteId, handicap?], …]; the pairing (core/round.js) produces them.
    addRound: function (s, a) {
      MM.topGroup.freeze(s); // before round 1: the players filled in by size become ticks (core/top-group.js)
      s.rounds.push({
        pairs: (a.pairs || []).map(function (p, i) { return { board: i + 1, black: p[0], white: p[1], result: null, handicap: p[2] || 0 }; }),
        byes: (a.byes || []).slice(), noShow: []
      });
    },
    /** Lock & re-pair (payload from MM.round.remake): pairs [[black, white, handicap, result]] replace the last round. */
    replaceRound: function (s, a) {
      if (a.round !== s.rounds.length) fail('only the last round can be re-paired');
      var old = s.rounds[a.round - 1], r = s.rounds[a.round - 1] = {
        pairs: a.pairs.map(function (p, i) { return { board: i + 1, black: p[0], white: p[1], result: p[3] == null ? null : p[3], handicap: p[2] || 0 }; }),
        byes: (a.byes || []).slice(), noShow: []
      };
      var playing = {};
      r.pairs.forEach(function (g) { playing[g.black] = playing[g.white] = true; }); r.byes.forEach(function (id) { playing[id] = true; });
      r.noShow = old.noShow.filter(function (id) { return !playing[id]; });
    },
    /**
     * Swap two players {round, a, b} (ids): between boards, with the bye, or black ↔ white on one board.
     * Boards with a result are refused. Handicap (and colours, with handicap) of changed boards are recomputed.
     */
    swapPlayers: function (s, a) {
      var r = s.rounds[a.round - 1];
      if (!r) fail('no round ' + a.round);
      if (a.a === a.b) return;
      var where = function (id) {
        for (var i = 0; i < r.pairs.length; i++) {
          if (r.pairs[i].black === id) return { g: r.pairs[i], side: 'black' };
          if (r.pairs[i].white === id) return { g: r.pairs[i], side: 'white' };
        }
        var b = r.byes.indexOf(id);
        if (b < 0) fail('player ' + id + ' is not in round ' + a.round);
        return { bye: b };
      };
      var x = where(a.a), y = where(a.b);
      if ((x.g && x.g.result !== null) || (y.g && y.g.result !== null)) fail('clear the result before moving a player');
      var put = function (pos, id) { if (pos.g) pos.g[pos.side] = id; else r.byes[pos.bye] = id; };
      put(x, a.b); put(y, a.a);
      if (x.g && x.g !== y.g) MM.round.fixBoard(s, a.round, x.g);
      if (y.g && y.g !== x.g) MM.round.fixBoard(s, a.round, y.g);
    },
    /**
     * No-show: {round, out, in}. `out` (on a board without a result) leaves the round and counts as not playing it;
     * `in` (the bye player, or a player not in this round, e.g. a late arrival) takes the seat. Other boards stay.
     */
    replacePlayer: function (s, a) {
      var k = a.round, r = s.rounds[k - 1];
      if (!r || k !== s.rounds.length) fail('only the last round can be changed');
      var g = r.pairs.find(function (x) { return x.black === a.out || x.white === a.out; });
      if (!g) fail('player ' + a.out + ' has no board in round ' + k);
      if (g.result !== null) fail('clear the result before replacing a player');
      var pin = s.players.find(function (p) { return p.id === a['in']; }), pout = s.players.find(function (p) { return p.id === a.out; });
      if (!pin) fail('unknown player');
      if (r.pairs.some(function (x) { return x.black === pin.id || x.white === pin.id; })) fail('this player already has a board in round ' + k);
      r.byes = r.byes.filter(function (id) { return id !== pin.id; });
      if (g.black === a.out) g.black = pin.id; else g.white = pin.id;
      pin.skip = pin.skip.filter(function (x) { return x !== k; });
      if (pout.skip.indexOf(k) < 0) { pout.skip.push(k); pout.skip.sort(function (x, y) { return x - y; }); }
      MM.round.fixBoard(s, k, g);
      r.noShow = r.noShow.filter(function (id) { return id !== pin.id; });
    },
    /**
     * Two no-shows {round, a, b} on different boards without results: their opponents play each other on a's board,
     * b's board is removed (boards renumbered); a and b leave the round (absent, see setNoShow to penalise).
     */
    pairNoShows: function (s, a) {
      var k = a.round, r = s.rounds[k - 1];
      if (!r || k !== s.rounds.length) fail('only the last round can be changed');
      var find = function (id) { return r.pairs.find(function (g) { return g.black === id || g.white === id; }); };
      var ga = find(a.a), gb = find(a.b);
      if (!ga || !gb || ga === gb) fail('choose two players on different boards');
      if (ga.result !== null || gb.result !== null) fail('clear the result before replacing a player');
      var oppB = gb.black === a.b ? gb.white : gb.black;
      if (ga.black === a.a) ga.black = oppB; else ga.white = oppB;
      r.pairs = r.pairs.filter(function (g) { return g !== gb; });
      r.pairs.forEach(function (g, i) { g.board = i + 1; });
      [a.a, a.b].forEach(function (id) {
        var p = s.players.find(function (x) { return x.id === id; });
        if (p.skip.indexOf(k) < 0) { p.skip.push(k); p.skip.sort(function (x, y) { return x - y; }); }
      });
      MM.round.fixBoard(s, k, ga);
    },
    /** {round, id, on}: a player not in that round did not come (on: 0 points) or is simply absent (off: absentScore2). */
    setNoShow: function (s, a) {
      var r = s.rounds[a.round - 1];
      if (!r) fail('no round ' + a.round);
      if (r.byes.indexOf(a.id) >= 0 || r.pairs.some(function (g) { return g.black === a.id || g.white === a.id; })) fail('this player is in round ' + a.round);
      r.noShow = r.noShow.filter(function (id) { return id !== a.id; });
      if (a.on) r.noShow.push(a.id);
    },
    /** Unwanted pairing {a, b, on} (family members, same household): the pairing avoids it like a rematch. */
    setAvoid: function (s, a) {
      if (a.a === a.b) fail('choose two different players');
      s.settings.avoid = s.settings.avoid.filter(function (x) { return !(x.indexOf(a.a) >= 0 && x.indexOf(a.b) >= 0); });
      if (a.on) s.settings.avoid.push([a.a, a.b]);
    },
    removeLastRound: function (s) {
      if (!s.rounds.length) fail('no round to remove');
      s.rounds.pop();
    },
    setResult: function (s, a) {
      var r = s.rounds[a.round - 1];
      var p = r && r.pairs[a.board - 1];
      if (!p) fail('no board ' + a.board + ' in round ' + a.round);
      p.result = a.result;
    }
  };

  function apply(state, name, payload) {
    if (!H[name]) fail('unknown action ' + name);
    var s = clone(state);
    H[name](s, payload || {});
    return s;
  }

  /** Which checkpoint (L3 backup) an action needs: 'before' = back up the old state first. */
  function checkpoint(name, prev, next) {
    if (name === 'addRound') return { when: 'after', reason: 'pairing-r' + next.rounds.length };
    if (name === 'removeLastRound') return { when: 'before', reason: 'before-remove-r' + prev.rounds.length };
    if (name === 'replaceRound') return { when: 'before', reason: 'before-repair-r' + prev.rounds.length };
    if (name === 'setResult') {
      var i = next.rounds.length - 1;
      for (; i >= 0; i--) if (roundDone(next.rounds[i]) && !roundDone(prev.rounds[i])) return { when: 'after', reason: 'complete-r' + (i + 1) };
    }
    return null;
  }

  MM.actions = { apply: apply, checkpoint: checkpoint, names: Object.keys(H) };
})();
