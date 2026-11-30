// ui/players.js: Players screen: EGD search box (ui/player-search.js), registration import review (ui/reg-import.js), inline-editable table, participation grid, withdrawal, warnings. Exports: MM.screens.players(state).
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };
  MM.screens = MM.screens || {};
  var FIELDS = [['last', 'lastName', 12], ['first', 'firstName', 10], ['rank', 'rank', 4], ['club', 'club', 6], ['country', 'country', 3], ['egd', 'egdPin', 8]];

  MM.screens.players = function (s) {
    var warn = MM.checks.players(s), paired = s.rounds.length, n = s.meta.rounds, k, games = {};
    s.rounds.forEach(function (r) { r.pairs.forEach(function (g) { games[g.black] = games[g.white] = true; }); r.byes.forEach(function (id) { games[id] = true; }); });
    var h = '<h2>' + t('stepPlayers') + ' <span class="muted">(' + s.players.length + ')</span></h2>';
    h += MM.regImport.render(s) + MM.playerSearch.render(s) +
      '<datalist id="rank-list">' + MM.rank.all().map(function (r) { return '<option value="' + r + '">'; }).join('') + '</datalist>';
    if (!s.players.length) return h + '<p class="muted">' + t('noPlayersYet') + '</p>';
    h += '<div class="toolbar share no-print"><span class="lbl">🖨 ' + t('printLabel') + '</span><button data-action="print-doc" data-kind="players">' + t('printPlayerList') + '</button>' +
      '<span class="lbl">⬇ ' + t('xlShare') + '</span><button data-action="xlsx" data-kind="players" title="' + esc(t('xlPlayersHelp')) + '">' + t('xlButton') + '</button></div>';

    var top = s.settings.system === 'macmahon' && s.settings.topBar ? MM.topGroup.members(s) : null, counts = [];
    for (k = 1; k <= n; k++) counts.push(MM.round.participants(s, k).length);
    h += '<div class="table-wrap"><table class="grid players"><thead><tr><th>#</th>' +
      FIELDS.map(function (f) { return '<th>' + t(f[1]) + '</th>'; }).join('') +
      range(n).map(function (k) { return '<th class="rnd" title="' + t('playsRound', { n: k }) + '">R' + k + '<small>' + counts[k - 1] + (counts[k - 1] % 2 ? ' ' + t('byeShort') : '') + '</small></th>'; }).join('') +
      (top ? '<th title="' + t('topGroupColHelp') + '">' + t('topGroupCol') + '</th>' : '') + '<th>GoR</th><th></th></tr></thead><tbody>';
    s.players.forEach(function (p, i) {
      var w = warn[p.id].filter(function (c) { return c !== 'noPin'; });
      h += '<tr' + (w.length ? ' class="has-warn"' : '') + '><td>' + (i + 1) + '</td>' + FIELDS.map(function (f) {
        var bad = (f[0] === 'rank' && w.some(function (c) { return c === 'noRank' || c === 'badRank'; })) || ((f[0] === 'last' || f[0] === 'first') && w.indexOf('duplicate') >= 0);
        return '<td><input id="e-' + p.id + '-' + f[0] + '" class="cell' + (bad ? ' bad-input' : '') + '" size="' + f[2] + '" value="' + esc(p[f[0]]) + '" data-action="edit-player" data-id="' + p.id + '" data-field="' + f[0] + '"' + (f[0] === 'rank' ? ' list="rank-list"' : '') + '></td>';
      }).join('') + range(n).map(function (k) {
        // Paired rounds show what happened; future rounds are tick boxes (ticked = plays).
        if (k <= paired) return '<td class="rnd played" title="' + t('roundPaired') + '">' + playedMark(s, p.id, k) + '</td>';
        return '<td class="rnd"><input type="checkbox" data-action="skip" data-id="' + p.id + '" data-round="' + k + '"' + (p.skip.indexOf(k) < 0 ? ' checked' : '') + '></td>';
      }).join('') + (top ? topCell(p, top[p.id]) : '') + ratingCell(p, w) + '<td>' + w.map(function (c) { return '<span class="chip warn">' + t('pw_' + c) + '</span>'; }).join(' ') +
        (games[p.id] ? (paired < n && !withdrawn(p, paired, n) ? ' <button class="link" data-action="withdraw" data-id="' + p.id + '">' + t('withdraw') + '</button>' : withdrawn(p, paired, n) && paired < n ? ' <span class="chip">' + t('withdrawn') + '</span>' : '')
          : ' <button class="link" data-action="remove-player" data-id="' + p.id + '">' + t('remove') + '</button>') + '</td></tr>';
    });
    h += '</tbody></table></div>' + MM.avoidCard.render(s);
    var sum = MM.checks.summary(s);
    if (sum.noPin) h += '<p class="muted">' + t('noPinNote', { n: sum.noPin }) + '</p>';
    if (sum.noRating) h += '<p class="note warn">' + t('noRatingNote', { n: sum.noRating }) + ' <button data-action="fill-ratings">' + t('fillRatings') + '</button></p>';
    return h;
  };

  // Top group tick: why = 'bar' | 'tick' | 'auto' | undefined (out). Unticking a player = out of the group.
  function topCell(p, why) {
    var tip = t(why ? 'topWhy_' + why : p.topGroup === false ? 'topWhy_out' : 'topWhy_no');
    return '<td class="rnd" title="' + esc(tip) + '"><input type="checkbox" data-action="top-group" data-id="' + p.id + '"' + (why ? ' checked' : '') + '>' +
      (p.topGroup !== null ? ' <small class="muted">' + t('topManual') + '</small>' : '') + '</td>';
  }

  // GoR: typed by the organiser or from the EGD list; empty shows the rank estimate used for seeding.
  function ratingCell(p, w) {
    var est = p.rating === null && MM.rank.valid(p.rank) ? '≈' + MM.rank.strength(p) : '';
    return '<td><input id="e-' + p.id + '-rating" class="cell num' + (w.indexOf('noRating') >= 0 ? ' bad-input' : '') + '" size="5" inputmode="numeric" value="' +
      (p.rating === null ? '' : p.rating) + '" placeholder="' + est + '" title="' + esc(t('ratingHelp')) + '" data-action="edit-rating" data-id="' + p.id + '"></td>';
  }

  // ✓ played, B bye, – not playing (absent / joined later).
  function playedMark(s, id, k) {
    var r = s.rounds[k - 1];
    if (r.byes.indexOf(id) >= 0) return t('byeShort');
    return r.pairs.some(function (g) { return g.black === id || g.white === id; }) ? '✓' : '–';
  }
  function withdrawn(p, paired, n) { for (var k = paired + 1; k <= n; k++) if (p.skip.indexOf(k) < 0) return false; return true; }

  function range(n) { var a = []; for (var i = 1; i <= n; i++) a.push(i); return a; }

  var on = function (n, f) { MM.app.on(n, f); };
  on('withdraw', function (el) {
    var p = MM.app.state.players.find(function (x) { return x.id === el.dataset.id; });
    if (MM.app.do('withdraw', { id: el.dataset.id }).ok) MM.app.notify(t('playerWithdrawn', { name: (p.first + ' ' + p.last).trim() }), 'info');
  });
  on('edit-player', function (el) {
    var v = el.dataset.field === 'country' ? el.value.trim().toUpperCase() : el.value;
    MM.app.do('editPlayer', { id: el.dataset.id, field: el.dataset.field, value: v });
  });
  on('edit-rating', function (el) {
    var v = el.value.trim();
    if (v && !/^-?\d+$/.test(v)) { MM.app.notify(t('numberNeeded'), 'warn'); MM.app.render(); return; }
    MM.app.do('editPlayer', { id: el.dataset.id, field: 'rating', value: v ? +v : null });
  });
  on('fill-ratings', function () { MM.app.do('fillRatings'); });
  on('top-group', function (el) { MM.app.do('setTopGroup', { id: el.dataset.id, value: el.checked }); });
  on('skip', function (el) { MM.app.do('setSkip', { id: el.dataset.id, round: +el.dataset.round, skip: !el.checked }); });
  on('remove-player', function (el) {
    var p = MM.app.state.players.find(function (x) { return x.id === el.dataset.id; });
    if (MM.app.do('removePlayer', { id: el.dataset.id }).ok) MM.app.notify(t('playerRemoved', { name: (p.first + ' ' + p.last).trim() }), 'info');
  });
})();
