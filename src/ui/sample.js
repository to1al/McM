// ui/sample.js: a made-up sample tournament (fictional players) to try the app safely. Exports: MM.sample.{players, meta, create()}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  // Fictional names; clubs/countries chosen so club and colour warnings show up.
  var players = [
    ['Novak', 'Adam', '4d', 'Brno', 'CZ'], ['Weber', 'Lena', '3d', 'Wien', 'AT'], ['Horvat', 'Ivo', '2d', 'Brno', 'CZ'],
    ['Kowalska', 'Ewa', '1d', 'Krak', 'PL'], ['Svoboda', 'Petr', '1k', 'Praha', 'CZ'], ['Baum', 'Felix', '2k', 'Wien', 'AT'],
    ['Dvorak', 'Jana', '3k', 'Brno', 'CZ'], ['Lis', 'Marek', '4k', 'Krak', 'PL'], ['Kral', 'Tomas', '5k', 'Praha', 'CZ'],
    ['Fischer', 'Anna', '6k', '', 'DE'], ['Benes', 'Ondrej', '8k', 'Brno', 'CZ'], ['Nowak', 'Piotr', '10k', 'Krak', 'PL'],
    ['Cerna', 'Eva', '12k', 'Praha', 'CZ']
  ];
  var meta = { name: 'Sample Cup', place: 'Brno', rounds: 4 };

  /** Creates the sample tournament (no folder; backups stay in the browser). */
  function create() {
    return MM.load.create(meta.name, { noFolder: true, sample: true }).then(function (out) {
      MM.app.do('setMeta', { field: 'place', value: meta.place });
      MM.app.do('applyPreset', { name: 'standard' });
      MM.app.do('setMeta', { field: 'rounds', value: meta.rounds });
      players.forEach(function (p) { MM.app.do('addPlayer', { last: p[0], first: p[1], rank: p[2], club: p[3], country: p[4] }); });
      MM.app.go('players');
      return out;
    });
  }

  MM.sample = { players: players, meta: meta, create: create };
})();
