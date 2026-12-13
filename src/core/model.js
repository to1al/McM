// core/model.js: tournament data shapes (JSDoc typedefs), factory and validation. Exports: MM.model.{SCHEMA, RESULTS, TIEBREAKS, SETTINGS, PRESETS, newTournament, newPlayer, validate, nextPlayerId}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  /**
   * Only INPUTS are stored here. Scores, standings, handicaps are derived by other core modules.
   * @typedef {Object} Tournament
   * @property {number} schema   data format version (bump + add a migration in persist.js when changing shapes)
   * @property {string} id       stable random id, generated once by the UI
   * @property {Meta} meta
   * @property {Settings} settings
   * @property {Player[]} players
   * @property {Round[]} rounds  rounds[0] = round 1; only rounds that have been paired exist
   *
   * @typedef {Object} Meta
   * @property {string} name
   * @property {string} place
   * @property {string} country  2-letter code of the host country ('' = not set), for the EGD file
   * @property {string} dateFrom  'YYYY-MM-DD' or ''
   * @property {string} dateTo
   * @property {number} rounds    planned number of rounds (1..30)
   *
   * @typedef {Object} Settings  (defaults: SETTINGS; presets: PRESETS)
   * @property {string} system     'macmahon' | 'swiss'
   * @property {string} topBar     rank; players this strong or stronger form the top group and start at this rank's MMS. '' = no bar
   * @property {number} topGroupSize  fill the top group up to this many players before round 1 (core/top-group.js); 0 = rank only
   * @property {string} bottomBar  rank; weaker players start at this rank's MMS. '' = no bar
   * @property {Handicap} handicap
   * @property {string[]} tiebreak  placement order, from TIEBREAKS (first = main score), e.g. ['MMS','SOS','SOSOS']
   * @property {number} komi
   * @property {{basic:number, overtime:string, periods:number, seconds:number, stones:number}} time
   *           basic minutes; overtime 'japanese' | 'canadian' | 'fischer' | 'absolute' (EGD class, M8)
   * @property {number} absentScore2  MMS for a round not played, in half points (1 = ½)
   * @property {number} byeScore2     MMS for a bye, in half points
   * @property {{currency:string, ties:string, list:PrizeCategory[]}} prizes  prize categories (core/prizes.js); ties 'shared' | 'full'
   * @property {string[][]} avoid     unwanted pairings [[idA, idB], …] (family, same household); the pairing avoids them like rematches
   *
   * @typedef {Object} PrizeCategory  (all fields always present; core/prizes.js newCategory)
   * @property {string} name
   * @property {string} who      'all' | 'ranks' | 'countries' | 'players' | 'wins'
   * @property {number[]} amounts  per position (1st, 2nd, …), or per entry of `wins`
   * @property {boolean} cumulative  paid on top of other prizes; false = a player keeps only the biggest
   * @property {string} from     ranks: band limits ('' = open)
   * @property {string} to
   * @property {string[]} countries  countries: 2-letter codes; exclude = "not from these"
   * @property {boolean} exclude
   * @property {string[]} players  players: ids of the eligible players
   * @property {number[]} wins     wins: points (NBW) that win amounts[i]
   *
   * @typedef {Object} Handicap
   * @property {boolean} on
   * @property {number} reduction  stones = difference − reduction (0 = full handicap)
   * @property {number} limit      at most this many stones (0..9)
   * @property {string} below      only when the stronger player is weaker than this rank; '' = always
   * @property {string} by         'mms' (difference in MMS, MacMahon default) | 'rank'
   *
   * @typedef {Object} Player
   * @property {string} id       'p1', 'p2', … unique; = 'p' + (max + 1), so ids that have games are never reused
   * @property {string} first
   * @property {string} last
   * @property {string} rank     e.g. '3k', '1d', '2p' (parsed by core/rank.js, M5)
   * @property {string} club
   * @property {string} country  2-letter code or ''
   * @property {string} egd      EGD PIN or ''
   * @property {number[]} skip   rounds (1-based) the player will not play
   * @property {?number} rating   EGD GoR, or null
   * @property {boolean} preliminary  registered but not confirmed yet
   * @property {number} mmsAdjust  added to the starting MMS (MacMahon 3.x "super bar" import = +1)
   * @property {?boolean} topGroup  organiser's tick: true = in the top group, false = out, null = automatic
   *
   * @typedef {Object} Round
   * @property {Pair[]} pairs
   * @property {string[]} byes   player ids with a bye this round
   * @property {string[]} noShow  players not in this round because they did not come (penalised: 0 points, not absentScore2)
   *
   * @typedef {Object} Pair
   * @property {number} board    1-based
   * @property {string} black    player id
   * @property {string} white    player id
   * @property {?string} result  one of RESULTS
   * @property {number} handicap  stones (0 = even game; komi then from settings)
   */
  var SCHEMA = 11;
  // null = not played yet; B / W = winner; D = draw (jigo); B! / W! = win by forfeit; L = both lose; V = both win.
  var RESULTS = [null, 'B', 'W', 'D', 'B!', 'W!', 'L', 'V'];
  // MMS = MacMahon score, NBW = number of wins, SOS/SOSOS/SODOS = tie-breakers (core/scoring.js, M6).
  var TIEBREAKS = ['MMS', 'NBW', 'SOS', 'SOSOS', 'SODOS'];
  var HC_OFF = { on: false, reduction: 0, limit: 9, below: '', by: 'mms' };

  var SETTINGS = {
    system: 'macmahon', topBar: '', topGroupSize: 0, bottomBar: '20k', handicap: HC_OFF, tiebreak: ['MMS', 'SOS', 'SOSOS'], komi: 6.5,
    time: { basic: 60, overtime: 'japanese', periods: 5, seconds: 30, stones: 25 },
    absentScore2: 1, byeScore2: 1, // ½ point each: as MacMahon 3.10 did in T261031D
    sosHalf: 'down',                // SOS: each opponent's MMS rounded 'down' to a whole point (T261031D) or ½ 'keep' (T261017A)
    placeAbsent: 'without',         // placement MMS 'without' absence points (MacMahon 3.10, T261031D) or 'with' them, rounded down (OpenGotha, Congress 2015/2025)
    avoidClub: 'normal', avoidCountry: 'normal', // pairing: 'strong' accepts up to a 2-point MMS gap to avoid (core/pairing.js)
    prizes: { currency: 'EUR', ties: 'shared', list: [] },
    avoid: []
  };
  // Setup presets: only the fields they change.
  var PRESETS = {
    standard: { rounds: 5, settings: { system: 'macmahon', handicap: HC_OFF, tiebreak: ['MMS', 'SOS', 'SOSOS'], komi: 6.5 } },
    swiss: { rounds: 5, settings: { system: 'swiss', topBar: '', bottomBar: '', handicap: HC_OFF, tiebreak: ['NBW', 'SOS', 'SOSOS'], komi: 6.5 } },
    club: { rounds: 4, settings: { system: 'macmahon', handicap: { on: true, reduction: 1, limit: 9, below: '', by: 'mms' }, komi: 0.5, time: { basic: 30, overtime: 'canadian', periods: 1, seconds: 300, stones: 25 } } }
  };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };

  /** @returns {Tournament} */
  function newTournament(id, meta) {
    meta = meta || {};
    return {
      schema: SCHEMA, id: id,
      meta: { name: meta.name || '', place: meta.place || '', country: meta.country || '', dateFrom: meta.dateFrom || '', dateTo: meta.dateTo || '', rounds: meta.rounds || 5 },
      settings: clone(SETTINGS),
      players: [], rounds: []
    };
  }

  /** A player with every field present (text fields '' unless given). */
  function newPlayer(id, f) {
    f = f || {};
    var p = { id: id };
    ['first', 'last', 'rank', 'club', 'country', 'egd'].forEach(function (k) { p[k] = f[k] == null ? '' : String(f[k]).trim(); });
    p.skip = (f.skip || []).slice();
    p.rating = f.rating == null || f.rating === '' ? null : +f.rating;
    p.preliminary = !!f.preliminary;
    p.mmsAdjust = f.mmsAdjust || 0;
    p.topGroup = typeof f.topGroup === 'boolean' ? f.topGroup : null;
    return p;
  }

  function nextPlayerId(state) {
    var max = 0;
    state.players.forEach(function (p) { var n = +p.id.slice(1); if (n > max) max = n; });
    return 'p' + (max + 1);
  }

  var isStr = function (v) { return typeof v === 'string'; };

  /** @returns {string[]} list of problems; empty = valid. */
  function validate(s) {
    var e = [];
    if (!s || typeof s !== 'object') return ['state is not an object'];
    if (s.schema !== SCHEMA) e.push('schema must be ' + SCHEMA);
    if (!isStr(s.id) || !s.id) e.push('id missing');
    var m = s.meta;
    if (!m || typeof m !== 'object') e.push('meta missing');
    else {
      ['name', 'place', 'country', 'dateFrom', 'dateTo'].forEach(function (k) { if (!isStr(m[k])) e.push('meta.' + k + ' must be text'); });
      if (!Number.isInteger(m.rounds) || m.rounds < 1 || m.rounds > 30) e.push('meta.rounds must be 1..30');
    }
    validateSettings(s.settings, e);
    if (!Array.isArray(s.players)) return e.concat('players must be a list');
    var ids = {};
    s.players.forEach(function (p, i) {
      if (!p || !isStr(p.id) || !/^p\d+$/.test(p.id)) { e.push('player ' + i + ': bad id'); return; }
      if (ids[p.id]) e.push('player id ' + p.id + ' used twice');
      ids[p.id] = true;
      ['first', 'last', 'rank', 'club', 'country', 'egd'].forEach(function (k) { if (!isStr(p[k])) e.push(p.id + '.' + k + ' must be text'); });
      if (!Array.isArray(p.skip) || !p.skip.every(function (r) { return Number.isInteger(r) && r >= 1 && r <= 30; })) e.push(p.id + '.skip must be a list of round numbers');
      if (p.rating !== null && !num(p.rating, -2000, 4000)) e.push(p.id + '.rating must be a number or empty');
      if (typeof p.preliminary !== 'boolean') e.push(p.id + '.preliminary must be true/false');
      if (!Number.isInteger(p.mmsAdjust) || Math.abs(p.mmsAdjust) > 30) e.push(p.id + '.mmsAdjust must be a whole number');
      if (p.topGroup !== null && typeof p.topGroup !== 'boolean') e.push(p.id + '.topGroup must be true/false/empty');
    });
    validatePrizes(s.settings && s.settings.prizes, ids, e);
    var av = s.settings && s.settings.avoid;
    if (!Array.isArray(av) || !av.every(function (x) { return Array.isArray(x) && x.length === 2 && x[0] !== x[1] && ids[x[0]] && ids[x[1]]; }))
      e.push('settings.avoid must list pairs of two different players');
    if (!Array.isArray(s.rounds)) return e.concat('rounds must be a list');
    if (m && s.rounds.length > m.rounds) e.push('more rounds paired than planned');
    s.rounds.forEach(function (r, ri) {
      var tag = 'round ' + (ri + 1), seen = {};
      if (!r || !Array.isArray(r.pairs) || !Array.isArray(r.byes)) { e.push(tag + ': bad shape'); return; }
      var use = function (id) {
        if (!ids[id]) e.push(tag + ': unknown player ' + id);
        else if (seen[id]) e.push(tag + ': player ' + id + ' appears twice');
        seen[id] = true;
      };
      r.pairs.forEach(function (p, pi) {
        if (!p || p.board !== pi + 1) e.push(tag + ': boards must be numbered 1..n');
        if (!p) return;
        use(p.black); use(p.white);
        if (RESULTS.indexOf(p.result) < 0) e.push(tag + ' board ' + p.board + ': bad result');
        if (!Number.isInteger(p.handicap) || p.handicap < 0 || p.handicap > 9) e.push(tag + ' board ' + p.board + ': handicap must be 0..9');
      });
      r.byes.forEach(use);
      if (!Array.isArray(r.noShow) || !r.noShow.every(function (id) { return ids[id] && !seen[id]; })) e.push(tag + ': no-show list must name players not in the round');
    });
    return e;
  }

  function validatePrizes(pz, ids, e) {
    if (!pz || !isStr(pz.currency) || !oneOf(pz.ties, ['shared', 'full']) || !Array.isArray(pz.list)) { e.push('settings.prizes invalid'); return; }
    var nums = function (a) { return Array.isArray(a) && a.every(function (x) { return num(x, 0, 1e9); }); };
    pz.list.forEach(function (c, i) {
      var tag = 'prize ' + (i + 1) + ': ';
      if (!c || !isStr(c.name) || !oneOf(c.who, ['all', 'ranks', 'countries', 'players', 'wins'])) { e.push(tag + 'bad shape'); return; }
      if (!nums(c.amounts)) e.push(tag + 'amounts must be numbers');
      if (typeof c.cumulative !== 'boolean' || typeof c.exclude !== 'boolean') e.push(tag + 'cumulative/exclude must be true/false');
      if (![c.from, c.to].every(function (r) { return isStr(r) && (!r || !MM.rank || MM.rank.valid(r)); })) e.push(tag + 'rank band invalid');
      if (!Array.isArray(c.countries) || !c.countries.every(isStr)) e.push(tag + 'countries must be codes');
      if (!Array.isArray(c.players) || !c.players.every(function (id) { return ids[id]; })) e.push(tag + 'unknown player');
      if (!nums(c.wins)) e.push(tag + 'points must be numbers');
    });
  }
  var oneOf = function (v, list) { return list.indexOf(v) >= 0; };
  var num = function (v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; };
  function validateSettings(st, e) {
    if (!st || typeof st !== 'object') { e.push('settings missing'); return; }
    if (!oneOf(st.system, ['macmahon', 'swiss'])) e.push('settings.system unknown');
    var h = st.handicap;
    if (!h || typeof h.on !== 'boolean' || !Number.isInteger(h.reduction) || h.reduction < 0 || h.reduction > 9 ||
      !Number.isInteger(h.limit) || h.limit < 0 || h.limit > 9 || !oneOf(h.by, ['mms', 'rank']) ||
      !isStr(h.below) || (h.below && MM.rank && !MM.rank.valid(h.below))) e.push('settings.handicap invalid');
    if (!Array.isArray(st.tiebreak) || !st.tiebreak.length || !st.tiebreak.every(function (c) { return oneOf(c, TIEBREAKS); }) ||
      new Set(st.tiebreak).size !== st.tiebreak.length) e.push('settings.tiebreak must list known criteria once each');
    ['topBar', 'bottomBar'].forEach(function (k) {
      if (!isStr(st[k]) || (st[k] && MM.rank && !MM.rank.valid(st[k]))) e.push('settings.' + k + ' must be a rank or empty');
    });
    if (!Number.isInteger(st.topGroupSize) || st.topGroupSize < 0 || st.topGroupSize > 9999) e.push('settings.topGroupSize must be a whole number ≥ 0');
    if (!num(st.komi, -50, 50)) e.push('settings.komi must be a number');
    var t = st.time;
    if (!t || !num(t.basic, 0, 600) || !oneOf(t.overtime, ['japanese', 'canadian', 'fischer', 'absolute']) ||
      !num(t.periods, 0, 100) || !num(t.seconds, 0, 3600) || !num(t.stones, 0, 200)) e.push('settings.time invalid');
    if (!Number.isInteger(st.absentScore2) || !Number.isInteger(st.byeScore2)) e.push('settings: absent/bye scores must be whole half-points');
    if (!oneOf(st.sosHalf, ['down', 'keep'])) e.push('settings.sosHalf must be down or keep');
    if (!oneOf(st.placeAbsent, ['without', 'with'])) e.push('settings.placeAbsent must be without or with');
    if (!oneOf(st.avoidClub, ['normal', 'strong']) || !oneOf(st.avoidCountry, ['normal', 'strong'])) e.push('settings.avoidClub/avoidCountry must be normal or strong');
  }

  MM.model = { SCHEMA: SCHEMA, RESULTS: RESULTS, TIEBREAKS: TIEBREAKS, SETTINGS: SETTINGS, PRESETS: PRESETS, newPlayer: newPlayer, newTournament: newTournament, validate: validate, nextPlayerId: nextPlayerId };
})();
