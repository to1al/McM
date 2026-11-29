// ui/reg-import.js: import a go-tournaments.eu registration page: pick the saved .html, review every row (matches + problems), add the chosen ones in one step. Exports: MM.regImport.{render(state), active()}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };
  var rows = null, fileName = ''; // review in progress (not tournament data until "Add")

  function active() { return !!rows; }


  function render() {
    if (!rows) return '';
    var n = rows.filter(function (r) { return r.take; }).length, flagged = rows.filter(function (r) { return r.problems.length; }).length;
    var h = '<div class="card review"><h3>' + t('regReviewTitle', { file: esc(fileName) }) + '</h3>' +
      '<p>' + t('regReviewSummary', { total: rows.length, flagged: flagged }) + (MM.egd.index() ? '' : ' <b>' + t('regNoEgd') + '</b>') + '</p>' +
      '<div class="table-wrap"><table class="grid"><thead><tr><th>' + t('regTake') + '</th><th>#</th><th>' + t('lastName') + '</th><th>' + t('firstName') + '</th><th>' + t('rank') + '</th><th>' + t('club') + '</th><th>' + t('country') + '</th><th>' + t('egdPin') + '</th><th>' + t('regCheck') + '</th></tr></thead><tbody>';
    rows.forEach(function (r, i) {
      var f = r.fields;
      h += '<tr class="' + (r.problems.length ? 'has-warn' : '') + '"><td><input type="checkbox" data-action="reg-take" data-i="' + i + '"' + (r.take ? ' checked' : '') + '></td>' +
        '<td>' + r.nr + '</td><td>' + esc(f.last) + '</td><td>' + esc(f.first) + '</td><td>' + esc(f.rank) + '</td><td>' + esc(f.club) + '</td><td>' + esc(f.country) + '</td><td>' + esc(f.egd) + '</td><td>' +
        (r.match ? '<span class="chip ' + (r.match === 'possible' ? 'warn' : 'ok') + '">' + t('regMatch_' + r.match) + '</span> ' : '') +
        r.problems.filter(function (c) { return c !== 'possible'; }).map(function (c) { return '<span class="chip warn" title="' + esc(t('regHelp_' + c)) + '">' + t('reg_' + c) + '</span>'; }).join(' ') +
        (r.candidates ? ' <small class="muted">' + r.candidates.slice(0, 3).map(function (c) { return esc(c.last + ' ' + c.first + ' ' + c.rank + ' ' + c.club); }).join('; ') + '</small>' : '') +
        '</td></tr>';
    });
    return h + '</tbody></table></div><p class="muted">' + t('regReviewHelp') + '</p>' +
      '<p><button class="primary" data-action="reg-add"' + (n ? '' : ' disabled') + '>' + t('regAdd', { n: n }) + '</button> ' +
      '<button data-action="reg-cancel">' + t('cancel') + '</button></p></div>';
  }

  var on = function (n, f) { MM.app.on(n, f); };
  on('reg-import', async function () {
    var f = await MM.egd.pickFile('.html,.htm', 'mm-reg-input');
    if (!f) return;
    var text = await f.text(), parsed;
    try { parsed = MM.importReg.parse(text); } catch (e) { MM.app.notify(f.name + ': ' + e.message, 'error'); return; }
    await MM.egd.ready().catch(function () { return null; });
    rows = MM.importReg.resolve(parsed, MM.egd.index(), MM.app.state);
    fileName = f.name;
    MM.app.render();
  });
  on('reg-take', function (el) { rows[+el.dataset.i].take = el.checked; MM.app.render(); });
  on('reg-cancel', function () { rows = null; MM.app.render(); });
  on('reg-add', function () {
    var list = rows.filter(function (r) { return r.take; }).map(function (r) { return r.fields; });
    if (MM.app.do('addPlayers', { players: list }).ok) {
      rows = null;
      MM.app.notify(t('regAdded', { n: list.length }), 'info');
    }
  });

  MM.regImport = { render: render, active: active };
})();
