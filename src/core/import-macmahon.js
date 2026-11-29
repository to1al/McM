// core/import-macmahon.js: import a MacMahon 3.x tournament (XML save file) into our model. Exports: MM.importMacMahon.{isFormat(text), parse(text, id) → {state, warnings}, RESULT_MAP}.
/*
 * Element names follow Pairgoth's MacMahon 3.9 importer (ext/MacMahon39.kt, Apache-2.0, see NOTICE),
 * written anew here for our model. UNVERIFIED against a real MacMahon 3.10 file so far:
 * the meaning of "1-0" / "0-1" (RESULT_MAP) and the handicap adjustment sign. Confirm with a real
 * 3.10 save + its EGD export (the EGD file states the winner explicitly) and fix RESULT_MAP if needed.
 */
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var X = function () { return MM.xml; };

  // Result text → our result. Pairgoth reads "1-0" as BLACK wins ("black-first"). UNVERIFIED.
  var RESULT_MAP = { '1-0': 'B', '0-1': 'W', '½-½': 'D', '0-0': 'L', '1-1': 'V' };
  var BREAKERS = { Score: 'MMS', ScoreX: 'MMS', Points: 'NBW', SOS: 'SOS', SOSOS: 'SOSOS', SODOS: 'SODOS' };

  function isFormat(text) {
    return /<TournamentData[\s>]/.test(text) && /<Tournament[\s>]/.test(text);
  }

  var yes = function (el, tag, def) { return String(X().text(el, tag, def ? 'true' : 'false')).toLowerCase() === 'true'; };

  /** MacMahon allows 35k..8d and 1p..10p; we support 40k..9d, 1p..9p: clamp the rest, with a warning. */
  function rank(s, who, warn) {
    var t = String(s || '').trim().toLowerCase();
    if (!t) return '';
    if (MM.rank.valid(t)) return t;
    var m = t.match(/^(\d+)([kdp])$/);
    if (m && m[2] === 'k' && +m[1] > 40) { warn.push(who + ': rank ' + s + ' → 40k'); return '40k'; }
    if (m && m[2] === 'p' && +m[1] > 9) { warn.push(who + ': rank ' + s + ' → 9p'); return '9p'; }
    warn.push(who + ': unknown rank "' + s + '" left empty');
    return '';
  }

  /**
   * @param {string} text  the XML file content
   * @param {string} id    tournament id for the new state
   * @returns {{state: Object, warnings: string[]}}  throws if the file is not MacMahon XML or the result is invalid
   */
  function parse(text, id) {
    var root = X().parse(text), warn = [];
    var tEl = root.name === 'TournamentData' ? X().child(root, 'Tournament') : null;
    if (!tEl) throw new Error('not a MacMahon tournament file (no <TournamentData><Tournament>)');
    var s = MM.model.newTournament(id, { name: X().text(tEl, 'Name', 'Imported tournament') });
    var rounds = parseInt(X().text(tEl, 'NumberOfRounds', '5'), 10) || 5;
    var st = s.settings;
    st.topBar = yes(tEl, 'UpperMacMahonBar', true) ? rank(X().text(tEl, 'UpperMacMahonBarLevel', ''), 'top bar', warn) : '';
    st.bottomBar = yes(tEl, 'LowerMacMahonBar', true) ? rank(X().text(tEl, 'LowerMacMahonBarLevel', ''), 'bottom bar', warn) : '';
    var red = parseInt(X().text(tEl, 'HandicapAdjustmentValue', '0'), 10) || 0;
    if (red < 0) { warn.push('handicap adjustment ' + red + ' read as a reduction of ' + -red); red = -red; }
    st.handicap = {
      on: yes(tEl, 'HandicapUsed', false),
      reduction: yes(tEl, 'HandicapAdjustment', true) ? Math.min(red, 9) : 0,
      limit: yes(tEl, 'HandicapLimit', true) ? Math.max(0, Math.min(9, parseInt(X().text(tEl, 'HandicapLimitValue', '9'), 10) || 0)) : 9,
      below: yes(tEl, 'HandicapBelow', false) ? rank(X().text(tEl, 'HandicapBelowLevel', ''), 'handicap level', warn) : '',
      by: yes(tEl, 'HandicapByLevel', false) ? 'rank' : 'mms'
    };
    if (st.handicap.below === '30k') st.handicap.below = ''; // "below 30k" = no limit in practice
    var tb = [];
    X().all(X().child(root, 'Walllist'), 'Criterion').forEach(function (c) {
      var n = X().text(c, 'ShortName', ''), k = BREAKERS[n];
      if (k && tb.indexOf(k) < 0) tb.push(k); else if (!k) warn.push('tie-breaker "' + n + '" not supported yet: skipped');
    });
    if (tb.length) st.tiebreak = tb;

    // Players: MacMahon ids → p1, p2, … in file order.
    var idMap = {};
    X().all(X().child(root, 'Playerlist'), 'Player').forEach(function (pEl) {
      var g = X().child(pEl, 'GoPlayer') || pEl, pid = 'p' + (s.players.length + 1);
      var who = (X().text(g, 'Surname', '') + ' ' + X().text(g, 'FirstName', '')).trim() || pid;
      idMap[X().text(pEl, 'Id', String(s.players.length + 1))] = pid;
      var pin = X().text(g, 'EgdPin', '').trim(), rating = X().text(g, 'Rating', '');
      var p = MM.model.newPlayer(pid, {
        last: X().text(g, 'Surname', ''), first: X().text(g, 'FirstName', ''), club: X().text(g, 'Club', ''),
        country: X().text(g, 'Country', '').toUpperCase(), rank: rank(X().text(g, 'GoLevel', ''), who, warn),
        egd: /^\d{8}$/.test(pin) ? pin : '',
        rating: rating !== '' && isFinite(+rating) && +rating > -900 ? Math.round(+rating) : null,
        preliminary: yes(pEl, 'PreliminaryRegistration', false),
        mmsAdjust: yes(pEl, 'SuperBarMember', false) ? 1 : 0
      });
      if (pin && !p.egd) warn.push(who + ': EGD PIN "' + pin + '" is not 8 digits: left empty');
      X().all(pEl, 'NotPlayingInRound').forEach(function (r) { var n = parseInt(r.text, 10); if (n >= 1 && n <= 30 && p.skip.indexOf(n) < 0) p.skip.push(n); });
      p.skip.sort(function (a, b) { return a - b; });
      s.players.push(p);
    });

    // Rounds: pairings and byes per RoundNumber; boards renumbered 1..n in board order.
    var byRound = {};
    X().all(X().child(root, 'Roundlist'), 'Round').forEach(function (rEl) {
      var k = parseInt(X().text(rEl, 'RoundNumber', '0'), 10);
      if (!(k >= 1)) { warn.push('round without a number: skipped'); return; }
      var r = byRound[k] = byRound[k] || { games: [], byes: [] };
      X().all(rEl, 'Pairing').forEach(function (g) {
        var w = idMap[X().text(g, 'White', '')], b = idMap[X().text(g, 'Black', '')];
        if (yes(g, 'PairingWithBye', false)) { if (w || b) r.byes.push(w || b); return; }
        if (!w || !b) { warn.push('round ' + k + ': game with an unknown player skipped'); return; }
        var res = X().text(g, 'Result', '').trim(), forfeit = /!$/.test(res) || yes(g, 'ResultByReferee', false);
        var out = RESULT_MAP[res.replace(/!$/, '')];
        if (out === undefined) { if (res && !/\?/.test(res)) warn.push('round ' + k + ': result "' + res + '" not understood: left open'); out = null; }
        if (forfeit && (out === 'B' || out === 'W')) out += '!';
        var hc = parseInt(X().text(g, 'Handicap', '0'), 10) || 0;
        r.games.push({ n: parseInt(X().text(g, 'BoardNumber', '0'), 10) || 0, black: b, white: w, result: out, handicap: Math.max(0, Math.min(9, hc)) });
      });
    });
    var last = Math.max.apply(null, [0].concat(Object.keys(byRound).map(Number).filter(function (k) { return byRound[k].games.length || byRound[k].byes.length; })));
    for (var k = 1; k <= last; k++) {
      var r = byRound[k] || { games: [], byes: [] };
      r.games.sort(function (a, b) { return a.n - b.n; });
      s.rounds.push({ pairs: r.games.map(function (g, i) { return { board: i + 1, black: g.black, white: g.white, result: g.result, handicap: g.handicap }; }), byes: r.byes });
    }
    s.meta.rounds = Math.max(rounds, last, 1);
    var errs = MM.model.validate(s);
    if (errs.length) throw new Error('imported data is not valid: ' + errs.slice(0, 3).join('; '));
    return { state: s, warnings: warn };
  }

  MM.importMacMahon = { isFormat: isFormat, parse: parse, RESULT_MAP: RESULT_MAP };
})();
