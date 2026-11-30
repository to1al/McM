// ui/standings.js: Results & EGD screen: live standings (columns from settings.tiebreak, explanations on hover), round-by-round results, prize column + prize list (ui/prizes.js), EGD export card (checklist, preview, download after a backup). Exports: MM.screens.final(state), MM.screens.standingsTable(state).
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };
  MM.screens = MM.screens || {};

  // One cell per round: "<opponent's row #><+|-|=>" like the EGD file (row numbers are unique; places can be shared); bye / absent marked.
  function cells(s, id, numOf, nameOf) {
    return s.rounds.map(function (r) {
      var g = r.pairs.find(function (x) { return x.black === id || x.white === id; });
      if (!g) return r.byes.indexOf(id) >= 0 ? t('byeShort') : r.noShow.indexOf(id) >= 0 ? '<span title="' + esc(t('noShowOnHelp')) + '">✗</span>' : '–';
      var black = g.black === id, opp = black ? g.white : g.black, o = MM.scoring.outcome(g, id);
      var res = o === null ? '?' : o === 'draw' ? '=' : o === 'win' ? '+' : '-';
      return '<span title="' + esc(nameOf[opp]) + '">' + numOf[opp] + res + (g.result && g.result.length === 2 ? '!' : '') + '<small>/' + (black ? 'b' : 'w') + '</small></span>';
    });
  }

  // Half points shown as "24½".
  function num(v) { return Math.floor(v) === v ? String(v) : Math.floor(v) + '½'; }

  // Hover text: how a tie-breaker value is made up (the numbers come from MM.scoring.tiebreaks).
  function explain(c, r, tb, numOf) {
    var parts = r.t.parts, R = function (i) { return 'R' + (i + 1) + ' '; };
    var opp = function (x, i, v) { return R(i) + (x.opp ? '#' + numOf[x.opp] : t('tb_' + x.why)) + ': ' + num(v); };
    if (c === 'MMS') return t('mmsHelp') + (r.s.absent ? ' ' + t('tbMmsAbsent') : '');
    if (c === 'NBW') return t('tbNbwHelp');
    var list = parts.map(function (x, i) {
      if (c === 'SOS') return opp(x, i, x.value);
      if (c === 'SOSOS') return opp(x, i, x.opp ? tb[x.opp].SOS : x.value * parts.length);
      return x.outcome === 'win' ? opp(x, i, x.value) : x.outcome === 'draw' ? opp(x, i, x.value / 2) : null;
    }).filter(Boolean);
    return t('tbHelp_' + c) + '\n' + list.join('\n') + '\n= ' + num(r.t[c]);
  }

  // EGD export card: checklist (problems from MM.egdExport.build), preview, download. Missing results block the download.
  function exportCard(s) {
    var out = MM.egdExport.build(s), blocked = out.problems.some(function (p) { return p.code === 'missingResults'; });
    var items = out.problems.length ? out.problems.map(function (p) {
      return '<li class="warn">⚠ ' + esc(t('ex_' + p.code, p)) + (p.names ? ' <small class="muted">' + esc(p.names) + '</small>' : '') + '</li>';
    }) : ['<li class="ok">✓ ' + t('exReady', { n: out.players }) + '</li>'];
    return '<div class="card no-print"><h3>' + t('egdExport') + '</h3><ul class="checklist">' + items.join('') + '</ul>' +
      '<p><button class="primary" data-action="egd-download"' + (blocked ? ' disabled' : '') + '>' + t('egdDownload') + '</button> <span class="muted">' +
      esc(MM.egdExport.filename(s)) + ' · ' + t('exHow') + '</span></p>' +
      '<details><summary>' + t('exPreview') + '</summary><pre class="egd-preview">' + esc(out.text) + '</pre></details></div>';
  }

  /** The standings table (screen and print): place, name, criteria with hover explanations, round cells. */
  function table(s) {
    var rows = MM.scoring.standings(s), numOf = {}, nameOf = {}, tb = {}, crit = s.settings.tiebreak;
    rows.forEach(function (r, i) { numOf[r.id] = i + 1; nameOf[r.id] = (r.player.last + ' ' + r.player.first).trim(); tb[r.id] = r.t; });
    var cols = crit.indexOf('NBW') >= 0 ? crit : crit.concat(['NBW']), prize = s.settings.prizes.list.length ? MM.prizes.award(s, rows).total : null, tie = MM.prizes.ties(rows);
    return '<div class="table-wrap"><table class="grid standings"><thead><tr><th>#</th><th>' + t('placeCol') + '</th><th>' + t('name') + '</th><th>' + t('rank') + '</th><th>' + t('club') + '</th>' +
      cols.map(function (c) { return '<th title="' + esc(t('tbHelp_' + c)) + '">' + t('tb_' + c) + '</th>'; }).join('') +
      s.rounds.map(function (r, i) { return '<th>R' + (i + 1) + '</th>'; }).join('') + (prize ? '<th>' + t('prizeAmount') + '</th>' : '') + '</tr></thead><tbody>' +
      rows.map(function (r, i) {
        var p = r.player;
        return '<tr><td class="muted">' + (i + 1) + '</td><td' + (tie[r.id] ? ' class="tied" title="' + esc(t('placeTied', { n: tie[r.id] })) + '"' : '') + '>' + r.place + (tie[r.id] ? '=' : '') + '</td><td>' + esc((p.last + ' ' + p.first).trim()) + '</td><td>' + esc(p.rank) + '</td><td>' + esc(p.club) + '</td>' +
          cols.map(function (c) { return '<td class="tb" title="' + esc(explain(c, r, tb, numOf)) + '">' + num(r.t[c]) + '</td>'; }).join('') +
          cells(s, r.id, numOf, nameOf).map(function (c) { return '<td class="rc">' + c + '</td>'; }).join('') +
          (prize ? '<td class="num">' + (prize[r.id] ? MM.prizesUi.money(prize[r.id], s) : '') + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  MM.screens.standingsTable = table;

  MM.screens.final = function (s) {
    var crit = s.settings.tiebreak;
    var h = '<h2>' + t('stepFinal') + '</h2>';
    h += '<div class="toolbar no-print"><span class="muted">' + t('standingsLive') + '</span><span class="spacer"></span><button data-action="print-doc" data-kind="standings">🖨 ' + t('printStandings') + '</button> <button data-action="xlsx" data-kind="standings" title="' + esc(t('xlStandingsHelp')) + '">' + t('xlButton') + '</button></div>';
    h += table(s) + '<p class="muted no-print">' + t('tbOrder', { list: crit.map(function (c) { return t('tb_' + c); }).join(' → ') }) + '</p>';
    return h + MM.prizesUi.results(s) + exportCard(s);
  };

  // Backup checkpoint first (docs/saving.md: before EGD export), then the file as ISO-8859-1 bytes (core gives ASCII).
  MM.app.on('egd-download', function () {
    var s = MM.app.state, text = MM.egdExport.build(s).text, bytes = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff;
    return MM.save.checkpointNow('before-egd-export').then(function () {
      MM.files.download(MM.egdExport.filename(s), bytes, 'text/plain;charset=iso-8859-1');
      MM.app.notify(t('exDone'), 'info');
    });
  });
})();
