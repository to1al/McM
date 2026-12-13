// core/persist.js: save records (see docs/saving.md): hash, make, parse+verify+migrate, pick newest copy, checkpoint names. Exports: MM.persist.{hash, makeRecord, toText, parse, pickNewest, checkpointName, slug, MIGRATIONS}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  /** FNV-1a, 32-bit, over UTF-16 code units → 8 hex chars. */
  function hash(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }

  /** Throws if the state is invalid: an invalid state is never saved. */
  function makeRecord(state, rev, now) {
    var errs = MM.model.validate(state);
    if (errs.length) { var e = new Error('invalid state: ' + errs.slice(0, 3).join('; ')); e.invalid = errs; throw e; }
    return { app: 'McM', schema: state.schema, id: state.id, rev: rev, savedAt: new Date(now).toISOString(), hash: hash(JSON.stringify(state)), state: state };
  }

  // Pretty enough to read in a text editor; the hash covers the compact JSON of `state` only.
  function toText(record) { return JSON.stringify(record, null, 1); }

  // MIGRATIONS[n](state) turns schema n into schema n+1. Schema 0 is a pre-release format
  // (meta.title instead of meta.name), kept so the migration path is tested from day one.
  var MIGRATIONS = {
    0: function (s) { s.meta.name = s.meta.title || ''; delete s.meta.title; s.schema = 1; return s; },
    // 1 → 2: settings (defaults) and per-player skipped rounds.
    1: function (s) {
      s.settings = JSON.parse(JSON.stringify(MM.model.SETTINGS));
      s.players.forEach(function (p) { p.skip = []; });
      s.schema = 2; return s;
    },
    // 2 → 3: handicap becomes parameters, tie-breaker order, player rating / preliminary / mmsAdjust.
    2: function (s) {
      var red = { full: 0, minus1: 1, minus2: 2 }[s.settings.handicap];
      s.settings.handicap = { on: red !== undefined, reduction: red || 0, limit: 9, below: '', by: 'mms' };
      s.settings.tiebreak = s.settings.system === 'swiss' ? ['NBW', 'SOS', 'SOSOS'] : ['MMS', 'SOS', 'SOSOS'];
      s.players.forEach(function (p) { p.rating = null; p.preliminary = false; p.mmsAdjust = 0; });
      s.rounds.forEach(function (r) { r.pairs.forEach(function (g) { g.handicap = 0; }); });
      s.schema = 3; return s;
    },
    // 3 → 4: unwanted pairings.
    3: function (s) { s.settings.avoid = []; s.schema = 4; return s; },
    // 4 → 5: host country for the EGD file.
    4: function (s) { s.meta.country = ''; s.schema = 5; return s; },
    // 5 → 6: top group size and per-player top-group ticks.
    5: function (s) { s.settings.topGroupSize = 0; s.players.forEach(function (p) { p.topGroup = null; }); s.schema = 6; return s; },
    // 6 → 7: prize categories.
    6: function (s) { s.settings.prizes = { currency: 'EUR', list: [] }; s.schema = 7; return s; },
    // 7 → 8: how tied players are paid.
    7: function (s) { s.settings.prizes.ties = 'shared'; s.schema = 8; return s; },
    // 8 → 9: per-round list of players who did not come (penalised).
    8: function (s) { s.rounds.forEach(function (r) { r.noShow = []; }); s.schema = 9; return s; },
    // 9 → 10: SOS ½ rounding; how strongly to avoid same club / country (old behaviour kept).
    9: function (s) { s.settings.sosHalf = 'down'; s.settings.avoidClub = s.settings.avoidCountry = 'normal'; s.schema = 10; return s; },
    // 10 → 11: placement MMS with or without absence points (old behaviour: without).
    10: function (s) { s.settings.placeAbsent = 'without'; s.schema = 11; return s; }
  };

  /**
   * Parse and verify one copy. Never throws.
   * @returns {{ok:boolean, error?:string, record?:Object, migratedFrom?:number}}
   */
  function parse(text) {
    var r;
    try { r = JSON.parse(text); } catch (e) { return { ok: false, error: 'not valid JSON (file damaged or not a McM file)' }; }
    if (!r || r.app !== 'McM' || !r.state || typeof r.state !== 'object') return { ok: false, error: 'not a McM tournament file' };
    if (!Number.isInteger(r.rev) || !Number.isInteger(r.schema)) return { ok: false, error: 'record header damaged' };
    if (hash(JSON.stringify(r.state)) !== r.hash) return { ok: false, error: 'check sum mismatch (file was changed or damaged)' };
    var from = r.schema;
    if (from > MM.model.SCHEMA) return { ok: false, error: 'made by a newer McM version (format ' + from + ')' };
    var state = r.state;
    try {
      for (var n = from; n < MM.model.SCHEMA; n++) state = MIGRATIONS[n](JSON.parse(JSON.stringify(state)));
    } catch (e) { return { ok: false, error: 'upgrade from format ' + from + ' failed: ' + e.message }; }
    var errs = MM.model.validate(state);
    if (errs.length) return { ok: false, error: 'invalid content: ' + errs.slice(0, 3).join('; ') };
    var out = { ok: true, record: Object.assign({}, r, { schema: state.schema, state: state }) };
    if (from !== state.schema) { out.migratedFrom = from; out.record.hash = hash(JSON.stringify(state)); }
    return out;
  }

  /**
   * Choose which copy to use.
   * @param {{source:string, text:string}[]} copies  same tournament, from different places
   * @param {Object<number,string>} [lineage]  rev → hash of versions this browser saved (IndexedDB history)
   * @returns {{best:?Object, all:Object[], conflict:?{newer:Object, older:Object}}}
   *   each item: {source, text, ok, error?, record?, migratedFrom?}. conflict = valid copies disagree and
   *   are not both versions from this browser's own history, so the user must choose.
   */
  function pickNewest(copies, lineage) {
    lineage = lineage || {};
    var all = copies.map(function (c) { return Object.assign({ source: c.source, text: c.text }, parse(c.text)); });
    var ok = all.filter(function (c) { return c.ok; });
    if (!ok.length) return { best: null, all: all, conflict: null };
    ok.sort(function (a, b) { return b.record.rev - a.record.rev || (b.record.savedAt > a.record.savedAt ? 1 : -1); });
    var best = ok[0], conflict = null;
    for (var i = 1; i < ok.length && !conflict; i++) {
      var o = ok[i].record;
      if (o.hash === best.record.hash && o.rev === best.record.rev) continue;
      // Both versions were saved by this browser → one linear history, the newer one simply wins.
      // (Only the older being known proves nothing: a newer file may come from another PC.)
      var known = lineage[o.rev] === o.hash && lineage[best.record.rev] === best.record.hash && best.record.rev > o.rev;
      if (!known) conflict = { newer: best, older: ok[i] };
    }
    return { best: best, all: all, conflict: conflict };
  }

  function slug(name) {
    var s = String(name || 'tournament').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return s || 'tournament';
  }

  /** e.g. "club-cup-20261128-1432-r57-pairing-r2.mcm.json": sorts by time. */
  function checkpointName(state, rev, reason, now) {
    var d = new Date(now), p = function (n) { return (n < 10 ? '0' : '') + n; };
    var stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    return slug(state.meta.name) + '-' + stamp + '-r' + rev + '-' + reason + '.mcm.json';
  }

  MM.persist = { hash: hash, makeRecord: makeRecord, toText: toText, parse: parse, pickNewest: pickNewest, checkpointName: checkpointName, slug: slug, MIGRATIONS: MIGRATIONS };
})();
