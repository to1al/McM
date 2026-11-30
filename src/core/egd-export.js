// core/egd-export.js: build the EGD results file (h9 format) from the tournament: header, one line per player sorted by place, round tokens, |PIN; problems list for the pre-export checklist. Exports: MM.egdExport.{build, timeClass, adjustedMinutes, ascii, filename}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  /** Adjusted time in minutes (EGD): Japanese basic + 45 moves of byo-yomi, Canadian + 60 moves, Fischer + 120 increments. */
  function adjustedMinutes(tm) {
    var perMove = tm.overtime === 'japanese' ? tm.seconds : tm.overtime === 'canadian' ? (tm.stones ? tm.seconds / tm.stones : 0) : tm.overtime === 'fischer' ? tm.seconds : 0;
    var moves = { japanese: 45, canadian: 60, fischer: 120 }[tm.overtime] || 0;
    return tm.basic + moves * perMove / 60;
  }

  /** EGD class A/B/C from basic and adjusted time (docs/reference.md); 'X' = too short to be rated. */
  function timeClass(tm) {
    var adj = adjustedMinutes(tm), fischer = tm.overtime === 'fischer';
    var rows = [['A', 75, 60, 45], ['B', 50, 40, 30], ['C', 30, 25, 20]];
    for (var i = 0; i < rows.length; i++) if (adj >= rows[i][1] && tm.basic >= (fischer ? rows[i][3] : rows[i][2])) return rows[i][0];
    return 'X';
  }

  // Letters that don't decompose into ASCII by NFD.
  var EXTRA = { 'ł': 'l', 'Ł': 'L', 'ø': 'o', 'Ø': 'O', 'ß': 'ss', 'æ': 'ae', 'Æ': 'AE', 'œ': 'oe', 'Œ': 'OE', 'đ': 'd', 'Đ': 'D', 'ð': 'd', 'þ': 'th', 'ı': 'i' };
  /** Plain ASCII (the file is ISO-8859-1; EGD matches players by PIN, so accents are dropped safely). */
  function ascii(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x00-\x7f]/g, function (c) { return EXTRA[c] || '?'; });
  }
  var word = function (s) { return ascii(s).trim().replace(/\s+/g, '_') || '-'; };
  var pad = function (s, n) { s = String(s); return s.length >= n ? s : s + Array(n - s.length + 1).join(' '); };
  var lpad = function (s, n) { s = String(s); return s.length >= n ? s : Array(n - s.length + 1).join(' ') + s; };
  var half = function (v) { return Math.floor(v) === v ? String(v) : v.toFixed(1); };
  // A round without a game: '0+' / '0=' / '0-' by the points it gave (EGD does not rate these).
  var zero = function (score2) { return score2 >= 2 ? '0+' : score2 === 1 ? '0=' : '0-'; };

  /** File name: tournament name + '.h9' (even games) or '.h<reduction>' (handicap), as Pairgoth does. */
  function filename(state) {
    var h = state.settings.handicap;
    return (word(state.meta.name).replace(/[^\w.-]/g, '') || 'tournament') + '.' + (h.on ? 'h' + h.reduction : 'h9');
  }

  /**
   * @returns {{text:string, problems:Array<{code:string, n?:number, names?:string}>, players:number}}
   * Players who never played a game are left out (EGD would create records for them). Lines are numbered
   * 1..n in standings order; opponents are referred to by that number. Forfeits and the special results
   * "both lose" / "both win" are written as rounds without a game (0+ / 0-), so EGD never rates a game that
   * was not played. (UNVERIFIED: EGD's own forfeit token; see docs/reference.md.)
   */
  function build(state) {
    var st = state.settings, m = state.meta, problems = [];
    var played = {};
    state.rounds.forEach(function (r) { r.pairs.forEach(function (g) { if (g.result && g.result.length === 1 && 'BWD'.indexOf(g.result) >= 0) played[g.black] = played[g.white] = true; }); });
    var rows = MM.scoring.standings(state).filter(function (r) { return played[r.id]; }), num = {};
    rows.forEach(function (r, i) { num[r.id] = i + 1; });
    var missing = 0;
    state.rounds.forEach(function (r) { r.pairs.forEach(function (g) { if (g.result === null) missing++; }); });
    if (missing) problems.push({ code: 'missingResults', n: missing });
    if (state.rounds.length < m.rounds) problems.push({ code: 'roundsNotPlayed', n: m.rounds - state.rounds.length });
    var noPin = rows.filter(function (r) { return !/^\d{8}$/.test(r.player.egd); });
    if (noPin.length) problems.push({ code: 'noPin', n: noPin.length, names: noPin.map(function (r) { return (r.player.last + ' ' + r.player.first).trim(); }).join(', ') });
    if (rows.some(function (r) { return !MM.rank.valid(r.player.rank); })) problems.push({ code: 'badRank' });
    if (rows.some(function (r) { return !/^[A-Za-z]{2}$/.test(r.player.country); })) problems.push({ code: 'noCountry' });
    if (!m.dateFrom || !m.place || !/^[A-Za-z]{2}$/.test(m.country)) problems.push({ code: 'meta' });
    var cls = timeClass(st.time);
    if (cls === 'X') problems.push({ code: 'tooShort' });

    var tm = st.time, crit = st.tiebreak;
    var otText = tm.overtime === 'japanese' ? ', ' + tm.periods + ' periods of ' + tm.seconds + ' seconds' :
      tm.overtime === 'canadian' ? ', Canadian ' + tm.stones + ' stones in ' + tm.seconds + ' seconds' :
      tm.overtime === 'fischer' ? ' + ' + tm.seconds + ' seconds per move (Fischer)' : ' (sudden death)';
    var head = [
      '; CL[' + cls + ']',
      '; EV[' + ascii(m.name) + ']',
      '; PC[' + ascii(m.country).toUpperCase() + ',' + ascii(m.place) + ']',
      '; DT[' + m.dateFrom + ',' + (m.dateTo || m.dateFrom) + ']',
      '; HA[' + (st.handicap.on ? 'h' + st.handicap.reduction : 'h9') + ']',
      '; KM[' + st.komi + ']',
      '; TM[' + Math.round(adjustedMinutes(tm)) + ']',
      '; CM[' + tm.basic + ' minutes' + otText + '. Made with McM]',
      ';',
      ';  Pl ' + pad('Name', 30) + ' ' + lpad('Rk', 3) + ' Co Club ' + crit.map(function (c) { return lpad(c, 6); }).join('') + '  ' + state.rounds.map(function (r, i) { return lpad('R' + (i + 1), 8); }).join('')
    ];
    var lines = rows.map(function (r) {
      var p = r.player, id = r.id;
      var toks = state.rounds.map(function (rd) {
        var g = rd.pairs.find(function (x) { return x.black === id || x.white === id; });
        if (!g) return rd.byes.indexOf(id) >= 0 ? zero(st.byeScore2) : rd.noShow.indexOf(id) >= 0 ? '0-' : zero(st.absentScore2);
        var o = MM.scoring.outcome(g, id);
        if (o === null) return '0=';
        if (!played[g.black] || !played[g.white] || g.result.length === 2 || g.result === 'L' || g.result === 'V') return o === 'win' ? '0+' : '0-';
        var black = g.black === id, opp = black ? g.white : g.black;
        return num[opp] + (o === 'win' ? '+' : o === 'draw' ? '=' : '-') + '/' + (black ? 'b' : 'w') + (g.handicap ? g.handicap : '');
      });
      return lpad(num[id], 4) + ' ' + pad(word(p.last) + ' ' + word(p.first), 30).slice(0, 30) + ' ' + lpad(p.rank.toLowerCase(), 3) + ' ' +
        pad(ascii(p.country).toUpperCase() || 'XX', 2) + ' ' + pad(word(p.club).replace(/^-$/, 'XXXX').slice(0, 4), 4) + ' ' +
        crit.map(function (c) { return lpad(half(r.t[c]), 6); }).join('') + '  ' + toks.map(function (x) { return lpad(x, 8); }).join('') +
        (/^\d{8}$/.test(p.egd) ? ' |' + p.egd : '');
    });
    return { text: head.concat(lines).join('\r\n') + '\r\n', problems: problems, players: rows.length };
  }

  MM.egdExport = { build: build, timeClass: timeClass, adjustedMinutes: adjustedMinutes, ascii: ascii, filename: filename };
})();
