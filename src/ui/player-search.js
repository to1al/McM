// ui/player-search.js: one search box over the EGD list (type-ahead, ↑↓, Enter adds) that also adds players who are not in the list. Exports: MM.playerSearch.{render(state), parseManual(text)}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };
  var hits = [], sel = 0; // current suggestions (last item = "add as new player")

  /** "Novák Jan 3k Brno" → {last, first, rank, club}: first word = surname, a rank word is the rank, words after it = club. */
  function parseManual(text) {
    var w = String(text).trim().split(/\s+/).filter(Boolean), f = { last: '', first: '', rank: '', club: '' };
    var ri = w.findIndex(function (x, i) { return i > 0 && MM.rank.valid(x); });
    if (ri > 0) { f.rank = w[ri].toLowerCase(); f.club = w.slice(ri + 1).join(' '); w = w.slice(0, ri); }
    f.last = w[0] || ''; f.first = w.slice(1).join(' ');
    return f;
  }

  function render(s) {
    var i = MM.egd.info();
    var listInfo = i ? t('egdListInfo', { count: i.count.toLocaleString(), date: esc(i.date) }) + ' <button class="link" data-action="egd-load">' + t('egdUpdate') + '</button> <a href="https://www.europeangodatabase.eu/EGD/EGD_2_0/downloads/allworld_lp.zip" target="_blank" rel="noopener">' + t('egdDownloadLatest') + '</a>'
      : '<span class="warn-text">' + t('egdNoList') + '</span> <button data-action="egd-load">' + t('egdLoad') + '</button> <span class="muted">' + t('egdWhere') + '</span>';
    return '<div class="card add-player"><label class="lbl" for="egd-search">' + t('addPlayerTitle') + '</label>' +
      '<div class="search-wrap"><input id="egd-search" autocomplete="off" placeholder="' + t(i ? 'searchPlaceholder' : 'searchPlaceholderNoList') + '">' +
      '<div id="egd-hits" class="hits" hidden></div></div>' +
      '<p class="muted">' + listInfo + '</p>' +
      '<p class="muted">' + t('searchHelp') + ' <button class="link" data-action="reg-import">' + t('regImport') + '</button><br>' + t('regImportHow') + '</p></div>';
  }

  function update() {
    var box = document.getElementById('egd-search'), out = document.getElementById('egd-hits');
    if (!box || !out) return;
    var q = box.value.trim(), ix = MM.egd.index();
    hits = q ? (ix ? MM.egdList.search(ix, q, 8) : []) : [];
    if (q) hits = hits.concat([{ manual: parseManual(q) }]);
    sel = Math.min(sel, Math.max(0, hits.length - 1));
    if (!hits.length) { out.hidden = true; out.innerHTML = ''; return; }
    var have = {};
    MM.app.state.players.forEach(function (p) { if (p.egd) have[p.egd] = true; });
    out.innerHTML = hits.map(function (h, i) {
      var cls = 'hit' + (i === sel ? ' sel' : '');
      if (h.manual) {
        var m = h.manual;
        return '<div class="' + cls + ' manual" data-i="' + i + '">+ ' + t('addAsNew') + ': <b>' + esc(m.last) + '</b> ' + esc(m.first) + (m.rank ? ' · ' + esc(m.rank) : '') + (m.club ? ' · ' + esc(m.club) : '') + '</div>';
      }
      return '<div class="' + cls + (have[h.pin] ? ' have' : '') + '" data-i="' + i + '"><b>' + esc(h.last) + '</b> ' + esc(h.first) +
        ' <span class="r">' + esc(h.rank) + '</span> <small>' + esc(h.country) + ' · ' + esc(h.club) + ' · GoR ' + h.gor + ' · ' + h.pin +
        (have[h.pin] ? ' · ' + t('alreadyIn') : '') + '</small></div>';
    }).join('');
    out.hidden = false;
  }

  function choose(i) {
    var h = hits[i], box = document.getElementById('egd-search');
    if (!h) return;
    var f;
    if (h.manual) {
      f = h.manual;
      if (!f.last) { MM.app.notify(t('nameNeededPlayer'), 'warn'); return; }
    } else {
      if (MM.app.state.players.some(function (p) { return p.egd === h.pin; })) { MM.app.notify(t('pinAlreadyIn', { name: h.last + ' ' + h.first }), 'warn'); return; }
      f = MM.egdList.toPlayer(h);
    }
    if (MM.app.do('addPlayer', f).ok) { box.value = ''; hits = []; sel = 0; update(); box.focus(); }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('input', function (e) { if (e.target.id === 'egd-search') { sel = 0; update(); } });
    document.addEventListener('keydown', function (e) {
      if (e.target.id !== 'egd-search') return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (hits.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; update(); }
      } else if (e.key === 'Enter') { e.preventDefault(); update(); choose(sel); }
      else if (e.key === 'Escape') { e.target.value = ''; update(); }
    });
    // mousedown (not click): fires before the box loses focus.
    document.addEventListener('mousedown', function (e) {
      var h = e.target.closest && e.target.closest('#egd-hits .hit');
      if (h) { e.preventDefault(); choose(+h.dataset.i); }
    });
  }

  MM.app && MM.app.on('egd-load', function () {
    return MM.egd.pickAndLoad().then(function (info) {
      if (info) MM.app.notify(t('egdLoaded', { count: info.count.toLocaleString(), date: info.date }), 'info');
    });
  });

  MM.playerSearch = { render: render, parseManual: parseManual };
})();
