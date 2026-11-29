// core/egd-list.js: the EGD player list (allworld_lp.html): parse, index, type-ahead search, match by PIN or name. Exports: MM.egdList.{parse, index, search, findPin, matchName, norm, toPlayer}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  // " 29125479  Kubes Matyas      CZ  APmG    8k   --   1317    38  T261121G": PIN, Surname, Firstname
  // ('_' = space inside a part), country, club, grade, P&D, GoR, number of tournaments, last tournament (may be empty).
  var ROW = /^\s*(\d{8})\s+(\S+)\s+(\S+)\s+([A-Za-z]{2})\s+(\S+)\s+(\d{1,2}[kdp])\s+(\S+)\s+(-?\d+)\s+(\d+)(?:\s+(\S+))?\s*$/;

  /** Lower case, no accents, single spaces: for comparing names. */
  function norm(s) {
    return String(s || '').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /** @returns {{date:string, players:Object[], skipped:number}} players: {pin,last,first,country,club,rank,gor,tournaments,lastT} */
  function parse(text) {
    var dm = String(text).match(/\((\d{1,2} \w{3} \d{4})\)/), players = [], skipped = 0;
    String(text).split(/\r?\n/).forEach(function (line) {
      if (!/^\s*\d{8}\s/.test(line)) return;
      var m = line.match(ROW);
      if (!m || m[2] === '-') { skipped++; return; } // placeholder rows like "- -"
      var rank = m[6].toLowerCase();
      players.push({
        pin: m[1], last: m[2].replace(/_/g, ' '), first: m[3].replace(/_/g, ' '),
        country: m[4].toUpperCase(), club: m[5], rank: MM.rank.valid(rank) ? rank : '',
        gor: +m[8], tournaments: +m[9], lastT: m[10] || ''
      });
    });
    if (!players.length) throw new Error('no EGD players found: is this the EGD player list (allworld_lp)?');
    return { date: dm ? dm[1] : '', players: players, skipped: skipped };
  }

  /** Precompute search keys. Returns {date, players, byPin}. */
  function index(list) {
    var byPin = new Map();
    list.players.forEach(function (p) {
      p.k = { last: norm(p.last), first: norm(p.first) };
      p.k.words = (p.k.last + ' ' + p.k.first).split(' ');
      byPin.set(p.pin, p);
    });
    return { date: list.date, players: list.players, byPin: byPin };
  }

  function findPin(ix, pin) { return ix.byPin.get(String(pin || '').trim()) || null; }

  /**
   * Type-ahead: every typed word must start a word of the name (any order); digits search PINs.
   * Best first: surname starts with the first word, then active players (higher GoR).
   */
  function search(ix, query, limit) {
    limit = limit || 8;
    var q = norm(query);
    if (!q) return [];
    if (/^\d{3,8}$/.test(q)) return ix.players.filter(function (p) { return p.pin.indexOf(q) === 0; }).slice(0, limit);
    var toks = q.split(' ').filter(function (t) { return !/^\d{1,2}[kdp]$/.test(t); }); // ignore a typed rank
    if (!toks.length) return [];
    var hits = [];
    for (var i = 0; i < ix.players.length; i++) {
      var p = ix.players[i], w = p.k.words, ok = true;
      for (var t = 0; t < toks.length && ok; t++) {
        ok = false;
        for (var j = 0; j < w.length; j++) if (w[j].indexOf(toks[t]) === 0) { ok = true; break; }
      }
      if (ok) hits.push(p);
    }
    var first = toks[0];
    hits.sort(function (a, b) {
      var sa = a.k.last.indexOf(first) === 0 ? 0 : 1, sb = b.k.last.indexOf(first) === 0 ? 0 : 1;
      return sa - sb || b.gor - a.gor;
    });
    return hits.slice(0, limit);
  }

  /**
   * Candidates for a name whose order may be either way round.
   * exact: same surname + first name (accents ignored); possible: same surname and the first names
   * share a starting word ("Kristian Alexander" ~ "Kristian").
   */
  function matchName(ix, a, b) {
    var A = norm(a), B = norm(b), exact = [], possible = [];
    if (!A && !B) return { exact: exact, possible: possible };
    var firstWord = function (s) { return s.split(' ')[0]; };
    ix.players.forEach(function (p) {
      var k = p.k;
      if ((k.last === A && k.first === B) || (k.last === B && k.first === A)) exact.push(p);
      else if ((k.last === A && B && firstWord(k.first) === firstWord(B)) || (k.last === B && A && firstWord(k.first) === firstWord(A))) possible.push(p);
    });
    return { exact: exact, possible: possible };
  }

  /** EGD row → fields for MM.app.do('addPlayer', …). */
  function toPlayer(p) {
    return { last: p.last, first: p.first, rank: p.rank, club: p.club, country: p.country, egd: p.pin, rating: p.gor };
  }

  MM.egdList = { parse: parse, index: index, search: search, findPin: findPin, matchName: matchName, norm: norm, toPlayer: toPlayer };
})();
