// core/handicap.js: handicap stones and komi for one game from settings.handicap. Exports: MM.handicap.{stones, komi, game}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  var rankOf = function (p) { var v = MM.rank.parse(p.rank); return v === null ? -30 : v; };

  /**
   * Stones for a game between a and b. a, b: players; mmsA2, mmsB2: MMS before the round (half points).
   * difference (MMS rounded down, or rank) − reduction, at most `limit`; 0 when handicap is off or the
   * stronger player is at least as strong as `below`. 1 stone = black without komi (EGD convention).
   */
  function stones(h, a, b, mmsA2, mmsB2) {
    if (!h || !h.on) return 0;
    var ra = rankOf(a), rb = rankOf(b);
    if (h.below && Math.max(ra, rb) >= MM.rank.parse(h.below)) return 0;
    var d = h.by === 'rank' ? Math.abs(ra - rb) : Math.abs(Math.floor(mmsA2 / 2) - Math.floor(mmsB2 / 2));
    return Math.max(0, Math.min(h.limit, d - h.reduction));
  }

  /** Komi for a game: the tournament komi for even games, ½ with handicap (EGD convention; no jigo). */
  function komi(settings, stonesN) { return stonesN > 0 ? 0.5 : settings.komi; }

  /**
   * One board: {black, white, handicap}. With handicap the weaker player (lower MMS, or rank when 'by rank') takes black;
   * otherwise the given colours are kept.
   */
  function game(settings, a, b, mmsA2, mmsB2) {
    var n = stones(settings.handicap, a, b, mmsA2, mmsB2);
    if (!n) return { black: a.id, white: b.id, handicap: 0 };
    var aWeaker = settings.handicap.by === 'rank' ? rankOf(a) < rankOf(b) : mmsA2 < mmsB2;
    return aWeaker ? { black: a.id, white: b.id, handicap: n } : { black: b.id, white: a.id, handicap: n };
  }

  MM.handicap = { stones: stones, komi: komi, game: game };
})();
