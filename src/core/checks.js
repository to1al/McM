// core/checks.js: problems to show inline (not errors: the data stays valid). Exports: MM.checks.{players(state) → {id: [codes]}, summary(state)}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); };

  /** Codes: noName, noRank, badRank, duplicate, noPin, noRating (pairing then uses MM.rank.strength's estimate). */
  function players(state) {
    var out = {}, seen = {};
    state.players.forEach(function (p) {
      var w = out[p.id] = [];
      if (!p.first && !p.last) w.push('noName');
      if (!p.rank) w.push('noRank'); else if (!MM.rank.valid(p.rank)) w.push('badRank');
      if (!p.egd) w.push('noPin');
      if (p.rating === null) w.push('noRating');
      var key = norm(p.last) + '|' + norm(p.first);
      if (key !== '|') (seen[key] = seen[key] || []).push(p.id);
    });
    Object.keys(seen).forEach(function (k) { if (seen[k].length > 1) seen[k].forEach(function (id) { out[id].push('duplicate'); }); });
    return out;
  }

  /** Counts per code, for headers and the pre-export checklist. */
  function summary(state) {
    var c = {}, w = players(state);
    Object.keys(w).forEach(function (id) { w[id].forEach(function (code) { c[code] = (c[code] || 0) + 1; }); });
    return c;
  }

  MM.checks = { players: players, summary: summary };
})();
