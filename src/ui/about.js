// ui/about.js: "About McM" card on the start screen: version, author, licence, AI assistance, credits (see NOTICE). Exports: MM.about.render().
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var a = function (url, text) { return '<a href="' + url + '" target="_blank" rel="noopener">' + text + '</a>'; };

  // Names and links are not translated; the sentences around them are (ui/lang).
  var CREDITS = [
    ['Pairgoth', 'https://github.com/ffrgo/pairgoth', 'Apache-2.0', 'creditPairgoth'],
    ['EdmondsBlossom (Matt Krick), mwmatching (Joris van Rantwijk)', 'https://github.com/mattkrick/EdmondsBlossom', 'MIT', 'creditMatching'],
    ['European Go Database', 'https://www.europeangodatabase.eu', '', 'creditEgd'],
    ['go-tournaments.eu', 'https://www.go-tournaments.eu', '', 'creditGoTournaments'],
    ['MacMahon 3.10 (Christoph Gerlach)', '', '', 'creditMacMahon']
  ];

  function render() {
    return '<details class="card about"><summary>' + t('aboutTitle') + '</summary>' +
      '<p><b>McM ' + MM.version + '</b>: ' + t('aboutWhat') + '</p>' +
      '<p>© 2026 Jaroslav Kotowski · ' + t('aboutLicence', { mit: a('https://opensource.org/license/mit', 'MIT') }) + '</p>' +
      '<p>' + t('aboutAi', { claude: a('https://www.anthropic.com/claude', 'Claude (Anthropic)') }) + '</p>' +
      '<p>' + t('aboutCredits') + '</p><ul>' + CREDITS.map(function (c) {
        return '<li>' + (c[1] ? a(c[1], c[0]) : c[0]) + (c[2] ? ' <small class="muted">(' + c[2] + ')</small>' : '') + ': ' + t(c[3]) + '</li>';
      }).join('') + '</ul><p class="muted">' + t('aboutNotice') + '</p></details>';
  }

  MM.about = { render: render };
})();
