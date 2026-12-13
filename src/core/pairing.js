// core/pairing.js: MacMahon round pairing: cost of every possible pair (rematch, unwanted, MMS gap, club, country, seeding, colour) → max-weight perfect matching (core/matching.js) → colours. Exports: MM.pairing.{DEFAULTS, STRONG, weights(settings), cost, explain, pairRound}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  /**
   * Penalties (bigger = avoided more). Integers. Data, not code: tuning = changing numbers.
   * MMS is given in HALF points (mms2), so a 1-point difference is d = 2.
   * Order of importance: rematch = unwanted ≫ MMS difference (quadratic) > same club > same country > seeding > colour.
   * Checked against a real MacMahon 3.10 tournament: `node tools/pairing-report.js`.
   */
  var DEFAULTS = {
    rematch: 500000000000,   // 5e11: larger than any possible sum of the other costs
    avoid: 500000000000,     // an unwanted pairing (settings.avoid) counts like a rematch
    mmsDiff2: 1000000,       // × d²: a 1-point gap costs 4e6; quadratic, so two 1-point gaps (8e6) beat one 2-point gap (16e6)
    mmsDiff1: 10000,         // × |d|: tie-breaker at equal d², prefers fewer unequal pairs
    sameClub: 2000000,       // < a 1-point MMS difference: avoided by reshuffling inside a group, not by crossing groups
    sameCountry: 500000,     // weaker than club (the real MacMahon 3.10 pairing of T261031D avoids it too)
    seeding: 400000,         // × distance from the ideal partner / group size (inside a group of equal MMS); < club, > a small colour issue
    seedFirst: 'fold',       // rounds 1..seedFirstRounds: split-and-fold (1st of the top half meets the last of the bottom half)
    seedFirstRounds: 2,
    seedLater: 'slip',       // later rounds: split-and-slip (1st meets the 1st of the bottom half)
    colour: 100000,          // both players are due the same colour to even out blacks and whites
    colourAlt: 50000         // one of them must repeat last game's colour (alternating is recommended); < colour
  };
  // settings.avoidClub / avoidCountry 'strong': more than a 2-point MMS gap (16e6), so the pairing accepts gaps up to
  // 2 points to keep clubmates / compatriots apart (as the real Velika Gorica 2025 pairing; tests/real-tournaments.test.js).
  var STRONG = 17000000;

  /** Weights for a tournament: DEFAULTS with the organiser's club / country choice. */
  function weights(settings) {
    var w = Object.assign({}, DEFAULTS);
    if (settings && settings.avoidClub === 'strong') w.sameClub = STRONG;
    if (settings && settings.avoidCountry === 'strong') w.sameCountry = STRONG;
    return w;
  }

  /**
   * One pair's cost with a breakdown (for "why this pairing?").
   * a, b: {id, mms2, club, country, colourBal (= blacks − whites so far), lastColour ('B'|'W'|null)}; pairRound adds pos/size (place in the group of equal MMS)
   * ctx: {played: Set of 'idA|idB' (both orders), avoid?: Set (same form), round?: number, w: weights}
   */
  function explain(a, b, ctx) {
    var w = ctx.w || DEFAULTS, d = a.mms2 - b.mms2, parts = {};
    if (ctx.played.has(a.id + '|' + b.id)) parts.rematch = w.rematch;
    if (ctx.avoid && ctx.avoid.has(a.id + '|' + b.id)) parts.avoid = w.avoid;
    if (d) parts.mmsDiff = w.mmsDiff2 * d * d + w.mmsDiff1 * Math.abs(d);
    if (a.club && a.club === b.club) parts.sameClub = w.sameClub;
    if (w.sameCountry && a.country && a.country === b.country) parts.sameCountry = w.sameCountry;
    var sd = seedDistance(a, b, (ctx.round || 1) <= w.seedFirstRounds ? w.seedFirst : w.seedLater);
    if (sd && w.seeding) parts.seeding = Math.round(w.seeding * sd / a.size);
    var da = due(a), db = due(b);
    if (da && da === db) parts.colour = a.colourBal && b.colourBal ? w.colour : (w.colourAlt || 0);
    var total = 0;
    for (var k in parts) total += parts[k];
    return { total: total, parts: parts };
  }
  function cost(a, b, ctx) { return explain(a, b, ctx).total; }

  // How far b is from a's ideal partner inside their group of equal MMS (0 = ideal). Different groups: 0.
  function seedDistance(a, b, mode) {
    if (a.mms2 !== b.mms2 || !(a.size > 1) || a.pos == null || b.pos == null) return 0;
    var hi = Math.min(a.pos, b.pos), lo = Math.max(a.pos, b.pos), half = Math.floor(a.size / 2);
    var ideal = mode === 'slip' ? hi + half : a.size - 1 - hi;
    if (hi >= half && mode === 'slip') ideal = hi - half; // both in the bottom half
    return Math.abs(lo - ideal);
  }

  /**
   * Pair an even list of players (byes are chosen before this, M7).
   * @param {Object[]} players  [{id, mms2, club, country, colourBal}], in seeding order (strongest first)
   * @param {{played:Set<string>, w?:Object, round?:number}} ctx
   * @returns {{pairs: string[][], cost: number}} pairs = [[blackId, whiteId], …], strongest board first
   */
  function pairRound(players, ctx) {
    var n = players.length;
    if (n % 2) throw new Error('pairRound needs an even number of players (choose the bye first)');
    var edges = [], maxCost = 0, i, j, c;
    players = withGroups(players);
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      c = cost(players[i], players[j], ctx);
      if (c > maxCost) maxCost = c;
      edges.push([i, j, -c]); // maximise −cost = minimise cost
    }
    // Weight precision (docs/reference.md): the matching sums doubled weights over many vertices.
    if (2 * maxCost * n >= Number.MAX_SAFE_INTEGER) throw new Error('pairing weights too large: integer precision would be lost (lower the weights)');
    var mate = MM.matching.maxWeightMatching(n, edges, true), pairs = [], total = 0;
    for (i = 0; i < n; i++) {
      j = mate[i];
      if (j < 0) throw new Error('no perfect matching');
      if (j < i) continue;
      total += cost(players[i], players[j], ctx);
      pairs.push(colours(players[i], players[j], ctx.round || 1));
    }
    var rank = {};
    players.forEach(function (p, k) { rank[p.id] = k; });
    pairs.sort(function (x, y) { return Math.min(rank[x[0]], rank[x[1]]) - Math.min(rank[y[0]], rank[y[1]]); });
    return { pairs: pairs, cost: total };
  }

  // Copies with pos/size: the place inside each run of equal MMS (players are in seeding order).
  function withGroups(players) {
    var out = players.map(function (p) { return Object.assign({}, p); }), i = 0;
    while (i < out.length) {
      var j = i;
      while (j < out.length && out[j].mms2 === out[i].mms2) j++;
      for (var k = i; k < j; k++) { out[k].pos = k - i; out[k].size = j - i; }
      i = j;
    }
    return out;
  }

  // The colour a player should get next: the one they had less often; when even, the other one than last game
  // (players alternate colours each round, as recommended). null = no preference (first game).
  function due(p) {
    if (p.colourBal) return p.colourBal > 0 ? 'W' : 'B';
    return p.lastColour === 'B' ? 'W' : p.lastColour === 'W' ? 'B' : null;
  }

  // Each player gets their due colour; when both are due the same one, evening out blacks and whites wins over
  // alternating (the bigger imbalance first); no preference left: alternate by round (deterministic).
  function colours(a, b, round) {
    var da = due(a), db = due(b);
    if (da && db && da !== db) return da === 'B' ? [a.id, b.id] : [b.id, a.id];
    if (da && !db) return da === 'B' ? [a.id, b.id] : [b.id, a.id];
    if (db && !da) return db === 'B' ? [b.id, a.id] : [a.id, b.id];
    if (a.colourBal !== b.colourBal) return a.colourBal < b.colourBal ? [a.id, b.id] : [b.id, a.id];
    return round % 2 ? [b.id, a.id] : [a.id, b.id];
  }

  MM.pairing = { DEFAULTS: DEFAULTS, STRONG: STRONG, weights: weights, cost: cost, explain: explain, pairRound: pairRound };
})();
