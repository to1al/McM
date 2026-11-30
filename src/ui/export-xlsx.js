// ui/export-xlsx.js: Excel downloads: round pairings (sheets "by board" and "by name", results once entered) standings and the player list; the file format is core/xlsx.js. Exports: MM.exportXlsx.{pairing(state, k), standings(state), players(state)} → {name, bytes}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var B = function (v) { return { v: v, bold: true }; };
  var name = function (p) { return (p.last + ' ' + p.first).trim(); };
  var file = function (s, what) { return (MM.persist.slug(s.meta.name || 'tournament') || 'tournament') + '_' + what + '.xlsx'; };
  var head = function (s, sub) { return [[B(s.meta.name || t('tournamentName'))], [sub], []]; };

  function pairing(s, k) {
    var boards = MM.round.boards(s, k), r = s.rounds[k - 1], byId = {};
    s.players.forEach(function (p) { byId[p.id] = p; });
    var rows = head(s, t('roundN', { n: k })).concat([[t('board'), t('black'), t('rank'), t('club'), t('xlResult'), t('white'), t('rank'), t('club'), t('xlHandicap')].map(B)]);
    var list = [];
    boards.forEach(function (g) {
      var sc = MM.round.score(g), wb = sc && sc.b === '1', ww = sc && sc.w === '1';
      rows.push([g.board, wb ? B(name(g.black)) : name(g.black), g.black.rank, g.black.club,
        sc ? sc.b + ' : ' + sc.w + (sc.forfeit ? ' ' + t('forfeitShort') : '') : '', ww ? B(name(g.white)) : name(g.white), g.white.rank, g.white.club, g.handicap || '']);
      list.push([name(g.black), g.board, t('black'), name(g.white), sc ? sc.b + ' : ' + sc.w : '']);
      list.push([name(g.white), g.board, t('white'), name(g.black), sc ? sc.w + ' : ' + sc.b : '']);
    });
    if (r.byes.length) rows.push([], [t('bye'), r.byes.map(function (id) { return name(byId[id]); }).join(', ')]);
    r.byes.forEach(function (id) { list.push([name(byId[id]), '', t('bye'), '', '']); });
    list.sort(function (a, b) { return a[0].localeCompare(b[0]); });
    var sheets = [
      { name: t('xlByBoard'), rows: rows, widths: [7, 26, 6, 12, 10, 26, 6, 12, 10] },
      { name: t('xlByName'), rows: head(s, t('roundN', { n: k })).concat([[t('name'), t('board'), t('colour'), t('opponent'), t('xlResult')].map(B)], list), widths: [26, 7, 8, 26, 10] }
    ];
    return { name: file(s, 'R' + k), bytes: MM.xlsx.build(sheets) };
  }

  function standings(s) {
    var rows = MM.scoring.standings(s), crit = s.settings.tiebreak, cols = crit.indexOf('NBW') >= 0 ? crit : crit.concat(['NBW']);
    var prize = s.settings.prizes.list.length ? MM.prizes.award(s, rows).total : null, tie = MM.prizes.ties(rows), numOf = {};
    rows.forEach(function (r, i) { numOf[r.id] = i + 1; });
    var hdr = ['#', t('placeCol'), t('name'), t('rank'), t('club'), t('country')].concat(cols.map(function (c) { return t('tb_' + c); }),
      s.rounds.map(function (x, i) { return 'R' + (i + 1); }), prize ? [t('prizeAmount') + ' (' + s.settings.prizes.currency + ')'] : []).map(B);
    var out = head(s, t('xlStandings')).concat([hdr], rows.map(function (r, i) {
      var p = r.player;
      return [i + 1, r.place + (tie[r.id] ? '=' : ''), name(p), p.rank, p.club, p.country].concat(cols.map(function (c) { return r.t[c]; }),
        s.rounds.map(function (rd) { // like the EGD file: opponent's row number + / - / =
          var g = rd.pairs.find(function (x) { return x.black === r.id || x.white === r.id; });
          if (!g) return rd.byes.indexOf(r.id) >= 0 ? t('byeShort') : '–';
          var o = MM.scoring.outcome(g, r.id), opp = g.black === r.id ? g.white : g.black;
          return numOf[opp] + (o === null ? '?' : o === 'win' ? '+' : o === 'draw' ? '=' : '-');
        }), prize ? [prize[r.id] || ''] : []);
    }));
    return { name: file(s, 'standings'), bytes: MM.xlsx.build([{ name: t('xlStandings'), rows: out, widths: [5, 6, 26, 6, 12, 8] }]) };
  }

  function players(s) {
    var list = s.players.slice().sort(function (a, b) { return name(a).localeCompare(name(b)); }), rnd = [];
    for (var k = 1; k <= s.meta.rounds; k++) rnd.push(k);
    var rows = head(s, t('printPlayers', { n: s.players.length })).concat([['#', t('lastName'), t('firstName'), t('rank'), t('club'), t('country'), t('egdPin'), 'GoR'].concat(rnd.map(function (k) { return 'R' + k; })).map(B)],
      list.map(function (p, i) {
        return [i + 1, p.last, p.first, p.rank, p.club, p.country, p.egd, p.rating === null ? '' : p.rating].concat(rnd.map(function (k) { return p.skip.indexOf(k) >= 0 ? '–' : '✓'; }));
      }));
    return { name: file(s, 'players'), bytes: MM.xlsx.build([{ name: t('stepPlayers'), rows: rows, widths: [5, 18, 14, 6, 14, 8, 10, 7] }]) };
  }

  var XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  MM.app.on('xlsx', function (el) {
    var s = MM.app.state, f = el.dataset.kind === 'standings' ? standings(s) : el.dataset.kind === 'players' ? players(s) : pairing(s, +el.dataset.round);
    MM.files.download(f.name, f.bytes, XLSX);
    MM.app.notify(t('xlDone', { file: f.name }), 'info');
  });

  MM.exportXlsx = { pairing: pairing, standings: standings, players: players };
})();
