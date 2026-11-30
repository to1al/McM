// core/top-group.js: who is in the MacMahon top group (rank at/above settings.topBar unless unticked, organiser's ticks, filled up to settings.topGroupSize by rank then GoR). Exports: MM.topGroup.{members, autoValue, freeze}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  /*
   * Rules (all derived from stored inputs):
   * - player.topGroup: true = in, false = out, null = automatic.
   * - Automatic players ranked at the top bar or stronger are in. Unticked ones start one point below the
   *   group (core/scoring.js); ticked weaker ones start at the top bar.
   * - Before round 1 is paired, automatic players below the bar fill the group up to settings.topGroupSize,
   *   strongest first: rank, then EGD rating (none = last), then registration order.
   * - Once rounds exist the fill stops, so a late entry or a rating fix never changes a played round:
   *   pairing round 1 freezes the filled players as ticks (freeze()).
   */
  function rankOf(p) { var v = MM.rank.parse(p.rank); return v === null ? -99 : v; }

  /** @returns {Object<string, 'bar'|'tick'|'auto'>} the members and why each is in. Empty when there is no top bar. */
  function members(state) {
    var st = state.settings, out = {};
    if (st.system !== 'macmahon' || !st.topBar) return out;
    var top = MM.rank.parse(st.topBar), n = 0, auto = [];
    state.players.forEach(function (p, i) {
      if (p.topGroup === true) { out[p.id] = 'tick'; n++; }
      else if (p.topGroup === false) return;
      else if (rankOf(p) >= top) { out[p.id] = 'bar'; n++; }
      else auto.push({ p: p, i: i });
    });
    if (state.rounds.length || !(st.topGroupSize > n)) return out;
    auto.sort(function (a, b) {
      return rankOf(b.p) - rankOf(a.p) || (b.p.rating == null ? -1e9 : b.p.rating) - (a.p.rating == null ? -1e9 : a.p.rating) || a.i - b.i;
    });
    auto.slice(0, st.topGroupSize - n).forEach(function (x) { out[x.p.id] = 'auto'; });
    return out;
  }

  /** Would the automatic rule put this player in (ignoring the player's own tick)? */
  function autoValue(state, id) {
    var s = Object.assign({}, state, { players: state.players.map(function (p) { return p.id === id ? Object.assign({}, p, { topGroup: null }) : p; }) });
    return !!members(s)[id];
  }

  /** Mutates s (a copy inside an action): before round 1 is added, the filled players become ticks. */
  function freeze(s) {
    if (s.rounds.length) return;
    var m = members(s);
    s.players.forEach(function (p) { if (m[p.id] === 'auto') p.topGroup = true; });
  }

  MM.topGroup = { members: members, autoValue: autoValue, freeze: freeze };
})();
