// core/rank.js: Go ranks (40k..1k, 1d..9d, 1p..9p) ↔ numbers (the EGD list goes down to 38k). Exports: MM.rank.{parse, format, valid, all, strength}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  // Value: 1k = -1 … 40k = -40; 1d = 0 … 9d = 8; 1p = 6 (≈ 7d, EGD convention) … 9p = 14.
  // So initial MMS (MacMahon 3.10 convention, checked on T261031D: 1k = 20, 1d = 21) = value + 21.
  function parse(s) {
    var m = String(s || '').trim().toLowerCase().match(/^(\d{1,2})\s*([kdp])$/);
    if (!m) return null;
    var n = +m[1];
    if (m[2] === 'k') return n >= 1 && n <= 40 ? -n : null;
    if (m[2] === 'd') return n >= 1 && n <= 9 ? n - 1 : null;
    return n >= 1 && n <= 9 ? n + 5 : null;
  }
  function format(v) { return v < 0 ? -v + 'k' : v + 1 + 'd'; }
  function valid(s) { return parse(s) !== null; }
  /** Amateur ranks 9d..30k, strongest first (for selects; weaker ranks can still be typed). */
  function all() { var a = []; for (var v = 8; v >= -30; v--) a.push(format(v)); return a; }

  /** Playing strength for ordering players: EGD rating (GoR) if known, else estimated from the rank (1d ≈ 2100, ±100 per rank). */
  function strength(p) {
    if (typeof p.rating === 'number' && isFinite(p.rating)) return p.rating;
    var v = parse(p.rank);
    return v === null ? -9999 : 2100 + 100 * v;
  }

  MM.rank = { parse: parse, format: format, valid: valid, all: all, strength: strength };
})();
