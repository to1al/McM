// ui/print.js: printable documents in #print-area (the app itself is hidden when printing): wall pairings by board and by name, result sheet, standings, player list. Exports: MM.print.{render(state, kind, k) → HTML, open(kind, k)}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };

  var nameOf = function (p) { return esc((p.last + ' ' + p.first).trim()); };
  var who = function (p, won) { return (won ? '<b>' + nameOf(p) + '</b>' : nameOf(p)) + ' <small>' + esc(p.rank) + (p.club ? ' · ' + esc(p.club) : '') + '</small>'; };
  var stone = function (c) { return '<span class="st ' + c + '"></span> '; };
  var hc = function (s, g) { return g.handicap ? t('printHc', { n: g.handicap, komi: MM.handicap.komi(s.settings, g.handicap) }) : ''; };

  function title(s, sub) {
    var m = s.meta;
    return '<header class="p-head"><h1>' + esc(m.name) + '</h1><p>' + sub + (m.place ? ' · ' + esc(m.place) : '') + (m.dateFrom ? ' · ' + esc(m.dateFrom) : '') + '</p></header>';
  }
  function byes(s, k) {
    var r = s.rounds[k - 1], byId = {};
    s.players.forEach(function (p) { byId[p.id] = p; });
    return r.byes.length ? '<p class="p-bye">' + t('bye') + ': ' + r.byes.map(function (id) { return nameOf(byId[id]); }).join(', ') + '</p>' : '';
  }

  // "1 : 0" between the players once a result is in (winner in bold).
  function scoreCell(g) {
    var sc = MM.round.score(g);
    return '<td class="score">' + (sc ? sc.b + ' : ' + sc.w + (sc.forfeit ? ' <small>' + t('forfeitShort') + '</small>' : '') : '') + '</td>';
  }
  var won = function (g, side) { var sc = MM.round.score(g); return !!sc && sc[side] === '1'; };

  // Wall pairings, one row per board; with results once they are entered.
  function byBoard(s, k) {
    var rows = MM.round.boards(s, k).map(function (g) {
      return '<tr><td class="bd">' + g.board + '</td><td>' + stone('b') + who(g.black, won(g, 'b')) + '</td>' + scoreCell(g) + '<td>' + stone('w') + who(g.white, won(g, 'w')) + '</td><td class="hc">' + hc(s, g) + '</td></tr>';
    }).join('');
    return title(s, t('roundN', { n: k })) + '<table class="p-table"><thead><tr><th>' + t('board') + '</th><th>' + t('black') + '</th><th></th><th>' + t('white') + '</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' + byes(s, k);
  }

  // Wall pairings by name: every player once, alphabetically, with board, colour and opponent ("where do I sit?").
  function byName(s, k) {
    var list = [];
    MM.round.boards(s, k).forEach(function (g) {
      list.push({ p: g.black, board: g.board, colour: t('black'), opp: g.white, g: g });
      list.push({ p: g.white, board: g.board, colour: t('white'), opp: g.black, g: g });
    });
    var byId = {}; s.players.forEach(function (p) { byId[p.id] = p; });
    s.rounds[k - 1].byes.forEach(function (id) { list.push({ p: byId[id], board: null }); });
    list.sort(function (a, b) { return (a.p.last + ' ' + a.p.first).localeCompare(b.p.last + ' ' + b.p.first); });
    var rows = list.map(function (x) {
      var sc = x.board ? MM.round.score(x.g) : null, me = sc && (x.g.black === x.p ? sc.b : sc.w), them = sc && (x.g.black === x.p ? sc.w : sc.b);
      return '<tr><td>' + (me === '1' ? '<b>' + nameOf(x.p) + '</b>' : nameOf(x.p)) + (sc ? ' <small>' + me + ' : ' + them + '</small>' : '') + '</td><td class="bd">' + (x.board || '–') + '</td><td>' + (x.board ? x.colour : t('bye')) + '</td><td>' + (x.board ? who(x.opp) : '') + '</td><td class="hc">' + (x.board ? hc(s, x.g) : '') + '</td></tr>';
    }).join('');
    return title(s, t('roundN', { n: k }) + ' · ' + t('print_byName')) + '<table class="p-table"><thead><tr><th>' + t('name') + '</th><th>' + t('board') + '</th><th>' + t('colour') + '</th><th>' + t('opponent') + '</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  // Result sheet for the referee's table: tick the winner (or draw); results already entered are filled in.
  function sheet(s, k) {
    var box = function (on) { return '<span class="box">' + (on ? '✗' : '') + '</span>'; };
    var rows = MM.round.boards(s, k).map(function (g) {
      var r = g.result || '';
      return '<tr><td class="bd">' + g.board + '</td><td>' + box(r[0] === 'B' || r === 'V') + ' ' + stone('b') + who(g.black, won(g, 'b')) + '</td><td class="mid">' + box(r === 'D') + ' =</td><td>' + box(r[0] === 'W' || r === 'V') + ' ' + stone('w') + who(g.white, won(g, 'w')) + '</td><td class="hc">' + hc(s, g) + '</td></tr>';
    }).join('');
    return title(s, t('roundN', { n: k }) + ' · ' + t('print_sheet')) + '<p class="p-note">' + t('sheetHelp') + '</p>' +
      '<table class="p-table sheet"><thead><tr><th>' + t('board') + '</th><th>' + t('black') + '</th><th></th><th>' + t('white') + '</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' + byes(s, k);
  }

  // Printed standings count completed rounds only (the screen is live and includes a round in progress).
  function standings(s) {
    var cur = MM.round.current(s), done = cur.complete ? cur.round : cur.round - 1;
    var upTo = Object.assign({}, s, { rounds: s.rounds.slice(0, done) });
    return title(s, done >= s.meta.rounds ? t('printFinal') : t('printAfter', { n: done })) + MM.screens.standingsTable(upTo);
  }

  // Player list (registration desk, notice board): alphabetical, with the rounds each player plays.
  function players(s) {
    var list = s.players.slice().sort(function (a, b) { return (a.last + ' ' + a.first).localeCompare(b.last + ' ' + b.first); }), n = s.meta.rounds;
    var rnd = []; for (var k = 1; k <= n; k++) rnd.push(k);
    var rows = list.map(function (p, i) {
      return '<tr><td class="bd">' + (i + 1) + '</td><td>' + nameOf(p) + '</td><td>' + esc(p.rank) + '</td><td>' + esc(p.club) + '</td><td>' + esc(p.country) + '</td><td>' + (p.rating === null ? '' : p.rating) + '</td>' +
        rnd.map(function (k) { return '<td class="hc">' + (p.skip.indexOf(k) >= 0 ? '–' : '✓') + '</td>'; }).join('') + '</tr>';
    }).join('');
    return title(s, t('printPlayers', { n: s.players.length })) + '<table class="p-table"><thead><tr><th>#</th><th>' + t('name') + '</th><th>' + t('rank') + '</th><th>' + t('club') + '</th><th>' + t('country') + '</th><th>GoR</th>' +
      rnd.map(function (k) { return '<th>R' + k + '</th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function render(s, kind, k) {
    if (kind === 'standings') return standings(s);
    if (kind === 'players') return players(s);
    if (!s.rounds[k - 1]) return '';
    return kind === 'byName' ? byName(s, k) : kind === 'sheet' ? sheet(s, k) : byBoard(s, k);
  }

  /** Fill the print area and open the browser's print dialog; the area is emptied afterwards. */
  function open(kind, k) {
    var area = document.getElementById('print-area');
    area.innerHTML = render(MM.app.state, kind, k);
    document.body.classList.add('printing');
    var done = function () { document.body.classList.remove('printing'); area.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  MM.app.on('print-doc', function (el) { open(el.dataset.kind, +el.dataset.round || 0); });
  MM.print = { render: render, open: open };
})();
