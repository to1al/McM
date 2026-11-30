// ui/prizes.js: prize categories editor (Setup card) and the prize list (Results screen); the allocation is core/prizes.js. Exports: MM.prizesUi.{editor(state), results(state), money(n, state)}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };

  var openPick = -1; // the chosen-players list stays open while ticking (the screen is redrawn after each change)
  var list = function (a) { return a.join(', '); };
  var nums = function (v) { return String(v).split(/[,;\s]+/).filter(Boolean).map(Number); };
  function money(n, s) { return n.toLocaleString() + ' ' + esc(s.settings.prizes.currency); }

  function f(i, field, value, attrs) {
    return '<input data-action="prize-set" data-i="' + i + '" data-field="' + field + '" value="' + esc(value) + '"' + (attrs || '') + '>';
  }
  function rankSel(i, field, v) {
    return '<select data-action="prize-set" data-i="' + i + '" data-field="' + field + '"><option value="">' + t('prizeAnyRank') + '</option>' +
      MM.rank.all().map(function (r) { return '<option' + (r === v ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select>';
  }

  // The condition that makes a player eligible, depending on `who`.
  function condition(s, c, i) {
    if (c.who === 'ranks') return rankSel(i, 'from', c.from) + ' – ' + rankSel(i, 'to', c.to);
    if (c.who === 'countries') return '<select data-action="prize-set" data-i="' + i + '" data-field="exclude"><option value="">' + t('prizeFrom') + '</option><option value="1"' + (c.exclude ? ' selected' : '') + '>' + t('prizeNotFrom') + '</option></select> ' +
      f(i, 'countries', list(c.countries), ' size="14" placeholder="CN JP KR"');
    if (c.who === 'wins') return f(i, 'wins', list(c.wins), ' size="8" placeholder="6, 5, 4" title="' + esc(t('prizeWinsHelp')) + '"') + ' ' + t('prizePoints');
    if (c.who === 'players') {
      return '<details class="pick"' + (openPick === i ? ' open' : '') + '><summary>' + t('prizeChosen', { n: c.players.length }) + '</summary><div class="pick-list">' + s.players.map(function (p) {
        return '<label><input type="checkbox" data-action="prize-player" data-i="' + i + '" data-id="' + p.id + '"' + (c.players.indexOf(p.id) >= 0 ? ' checked' : '') + '> ' +
          esc((p.last + ' ' + p.first).trim()) + ' <small class="muted">' + esc(p.rank) + '</small></label>';
      }).join('') + '</div></details>';
    }
    return '';
  }

  function editor(s) {
    var pz = s.settings.prizes;
    var h = '<details class="card"' + (pz.list.length ? ' open' : '') + '><summary>' + t('prizes') + (pz.list.length ? ' (' + pz.list.length + ')' : '') + '</summary>' +
      '<p class="muted">' + t('prizesHelp') + '</p>';
    if (pz.list.length) {
      h += '<div class="table-wrap"><table class="grid prizes-edit"><thead><tr><th>' + t('prizeName') + '</th><th>' + t('prizeWho') + '</th><th>' + t('prizeCondition') + '</th><th>' +
        t('prizeAmounts') + '</th><th title="' + esc(t('prizeCumulativeHelp')) + '">' + t('prizeCumulative') + '</th><th></th></tr></thead><tbody>' +
        pz.list.map(function (c, i) {
          return '<tr><td>' + f(i, 'name', c.name, ' size="14" placeholder="' + esc(t('prizeWho_' + c.who)) + '"') + '</td><td><select data-action="prize-set" data-i="' + i + '" data-field="who">' +
            MM.prizes.WHO.map(function (w) { return '<option value="' + w + '"' + (w === c.who ? ' selected' : '') + '>' + t('prizeWho_' + w) + '</option>'; }).join('') + '</select></td>' +
            '<td>' + condition(s, c, i) + '</td><td>' + f(i, 'amounts', list(c.amounts), ' size="20" placeholder="700, 550, 450" title="' + esc(t('prizeAmountsHelp')) + '"') + '</td>' +
            '<td class="rnd"><input type="checkbox" data-action="prize-set" data-i="' + i + '" data-field="cumulative"' + (c.cumulative ? ' checked' : '') + '></td>' +
            '<td><button class="link" data-action="prize-remove" data-i="' + i + '">' + t('remove') + '</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    return h + '<p><button data-action="prize-add">' + t('prizeAdd') + '</button> <label class="muted">' + t('prizeCurrency') + ' ' +
      '<input class="small" data-action="prize-currency" value="' + esc(pz.currency) + '" maxlength="5"></label> <label class="muted">' + t('prizeTies') + ' ' +
      '<select data-action="prize-ties">' + ['shared', 'full'].map(function (x) { return '<option value="' + x + '"' + (pz.ties === x ? ' selected' : '') + '>' + t('prizeTies_' + x) + '</option>'; }).join('') +
      '</select></label></p>' +
      '<p class="muted">' + t('prizeRule') + '</p></details>';
  }

  /** Results screen card: every category with its winners, and each player's total. */
  function results(s) {
    var pz = s.settings.prizes;
    if (!pz.list.length) return '';
    var res = MM.prizes.award(s), byId = {};
    s.players.forEach(function (p) { byId[p.id] = p; });
    var h = '<div class="card"><h3>' + t('prizes') + '</h3>' + (s.rounds.length < s.meta.rounds ? '<p class="note warn">' + t('prizesProvisional') + '</p>' : '') +
      '<table class="grid"><thead><tr><th>' + t('prizeName') + '</th><th></th><th>' + t('name') + '</th><th>' + t('prizeAmount') + '</th></tr></thead><tbody>';
    res.awards.forEach(function (a) {
      var c = pz.list[a.cat], p = byId[a.id];
      h += '<tr><td>' + esc(c.name || t('prizeWho_' + c.who)) + (c.cumulative ? ' <small class="muted">+</small>' : '') + '</td><td class="muted">' +
        (c.who === 'wins' ? t('prizeWinsN', { n: c.wins[a.pos] }) : (a.pos + 1) + '.') + '</td><td>' + esc((p.last + ' ' + p.first).trim()) +
        (a.tie ? ' <span class="chip warn" title="' + esc(t('prizeTieHelp_' + pz.ties)) + '">' + t('prizeTie', { n: a.tie }) + '</span>' : '') + '</td><td class="num">' + money(a.amount, s) + '</td></tr>';
    });
    var sum = Object.keys(res.total).reduce(function (x, k) { return x + res.total[k]; }, 0);
    return h + '</tbody></table><p class="muted">' + t('prizesTotal', { sum: money(sum, s) }) + '</p></div>';
  }

  // Edits: a copy of settings.prizes is changed and stored with one action (one undo step).
  var on = function (n, fn) { MM.app.on(n, fn); };
  function change(fn) {
    var pz = JSON.parse(JSON.stringify(MM.app.state.settings.prizes));
    if (fn(pz) === false) { MM.app.render(); return; }
    MM.app.do('setPrizes', { value: pz });
  }
  on('prize-add', function () { change(function (pz) { pz.list.push(MM.prizes.newCategory('all')); }); });
  on('prize-remove', function (el) { change(function (pz) { pz.list.splice(+el.dataset.i, 1); }); });
  on('prize-ties', function (el) { change(function (pz) { pz.ties = el.value; }); });
  on('prize-currency', function (el) { change(function (pz) { pz.currency = el.value.trim(); }); });
  on('prize-player', function (el) {
    openPick = +el.dataset.i;
    change(function (pz) {
      var c = pz.list[+el.dataset.i];
      c.players = c.players.filter(function (id) { return id !== el.dataset.id; });
      if (el.checked) c.players.push(el.dataset.id);
    });
  });
  on('prize-set', function (el) {
    change(function (pz) {
      var c = pz.list[+el.dataset.i], k = el.dataset.field, v = el.value;
      if (k === 'cumulative') c.cumulative = el.checked;
      else if (k === 'exclude') c.exclude = v === '1';
      else if (k === 'countries') c.countries = v.toUpperCase().split(/[,;\s]+/).filter(Boolean);
      else if (k === 'amounts' || k === 'wins') {
        var a = nums(v);
        if (a.some(function (x) { return !isFinite(x) || x < 0; })) { MM.app.notify(t('numberNeeded'), 'warn'); return false; }
        c[k] = a;
      } else c[k] = v;
    });
  });

  MM.prizesUi = { editor: editor, results: results, money: money };
})();
