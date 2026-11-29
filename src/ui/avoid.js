// ui/avoid.js: Players screen card "players who must not play each other" (family, same household): list, add, remove. Exports: MM.avoidCard.render(state).
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };

  var label = function (p) { return esc((p.last + ' ' + p.first).trim() + (p.rank ? ' ' + p.rank : '')); };

  function render(s) {
    if (s.players.length < 2) return '';
    var byId = {}; s.players.forEach(function (p) { byId[p.id] = p; });
    var sorted = s.players.slice().sort(function (a, b) { return (a.last + a.first).localeCompare(b.last + b.first); });
    var sel = function (id) {
      return '<select id="' + id + '"><option value="">' + t('avoidChoose') + '</option>' +
        sorted.map(function (p) { return '<option value="' + p.id + '">' + label(p) + '</option>'; }).join('') + '</select>';
    };
    var list = s.settings.avoid.map(function (x) {
      return '<li>' + label(byId[x[0]]) + ' ↔ ' + label(byId[x[1]]) + ' <button class="link" data-action="avoid-remove" data-a="' + x[0] + '" data-b="' + x[1] + '">' + t('remove') + '</button></li>';
    }).join('');
    return '<details class="card no-print"' + (s.settings.avoid.length ? ' open' : '') + '><summary>' + t('avoidTitle', { n: s.settings.avoid.length }) + '</summary>' +
      '<p class="muted">' + t('avoidHelp') + '</p>' + (list ? '<ul>' + list + '</ul>' : '') +
      '<p>' + sel('avoid-a') + ' ↔ ' + sel('avoid-b') + ' <button data-action="avoid-add">' + t('avoidAdd') + '</button></p></details>';
  }

  MM.app.on('avoid-add', function () {
    var a = document.getElementById('avoid-a').value, b = document.getElementById('avoid-b').value;
    if (!a || !b) { MM.app.notify(t('avoidChooseTwo'), 'warn'); return; }
    MM.app.do('setAvoid', { a: a, b: b, on: true });
  });
  MM.app.on('avoid-remove', function (el) { MM.app.do('setAvoid', { a: el.dataset.a, b: el.dataset.b, on: false }); });

  MM.avoidCard = { render: render };
})();
