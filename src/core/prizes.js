// core/prizes.js: prize categories (settings.prizes) → who gets which prize, from the standings. Non-cumulative prizes: a player keeps only the biggest; the other prize passes to the next eligible player. Exports: MM.prizes.{WHO, newCategory, eligible, award}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  // all = overall places; ranks = rank band; countries = from (or not from) these countries; players = chosen players
  // (e.g. women, juniors); wins = every player with exactly this many points (NBW) gets the amount.
  var WHO = ['all', 'ranks', 'countries', 'players', 'wins'];

  function newCategory(who) {
    return { name: '', who: who || 'all', amounts: [], cumulative: false, from: '', to: '', countries: [], exclude: false, players: [], wins: [] };
  }

  function inBand(p, c) {
    var v = MM.rank.parse(p.rank), a = c.from ? MM.rank.parse(c.from) : null, b = c.to ? MM.rank.parse(c.to) : null;
    if (v === null) return false;
    var lo = a === null ? -99 : b === null ? a : Math.min(a, b), hi = b === null ? 99 : a === null ? b : Math.max(a, b);
    return v >= lo && v <= hi;
  }

  /** Standings rows (players with at least one game) that can win category c, best first. */
  function eligible(c, rows) {
    return rows.filter(function (r) {
      var p = r.player;
      if (!r.s.games) return false;
      if (c.who === 'ranks') return inBand(p, c);
      if (c.who === 'countries') return (c.countries.indexOf((p.country || '').toUpperCase()) >= 0) !== c.exclude;
      if (c.who === 'players') return c.players.indexOf(p.id) >= 0;
      return true;
    });
  }

  /**
   * @returns {{awards: {cat:number, pos:number, id:string, amount:number}[], total: Object<string, number>}}
   *   pos = place inside the category (0-based); for 'wins' = index into c.wins.
   * Cumulative categories are paid regardless of other prizes. Non-cumulative ones are handed out biggest amount
   * first (then category order, then position); a player who already has one is skipped and the next one gets it.
   */
  function award(state, rows) {
    rows = rows || MM.scoring.standings(state);
    var cats = state.settings.prizes.list, awards = [], held = {}, slots = [];
    var give = function (ci, pos, id, amount) { awards.push({ cat: ci, pos: pos, id: id, amount: amount }); };
    cats.forEach(function (c, ci) {
      var el = eligible(c, rows), taken = {};
      c.amounts.forEach(function (amount, i) {
        if (!(amount > 0)) return;
        var slot = { ci: ci, i: i, amount: amount, el: el, taken: taken, wins: c.who === 'wins' ? c.wins[i] : null };
        if (!c.cumulative) { slots.push(slot); return; }
        if (slot.wins !== null) el.forEach(function (r) { if (r.t.NBW === slot.wins) give(ci, i, r.id, amount); });
        else if (el[i]) give(ci, i, el[i].id, amount);
      });
    });
    slots.sort(function (a, b) { return b.amount - a.amount || a.ci - b.ci || a.i - b.i; });
    slots.forEach(function (sl) {
      if (sl.wins !== null) {
        sl.el.forEach(function (r) { if (r.t.NBW === sl.wins && !held[r.id]) { held[r.id] = true; give(sl.ci, sl.i, r.id, sl.amount); } });
        return;
      }
      var r = sl.el.find(function (x) { return !held[x.id] && !sl.taken[x.id]; });
      if (r) { held[r.id] = sl.taken[r.id] = true; give(sl.ci, sl.i, r.id, sl.amount); }
    });
    awards.sort(function (a, b) { return a.cat - b.cat || a.pos - b.pos || b.amount - a.amount; });
    var total = {};
    awards.forEach(function (a) { total[a.id] = (total[a.id] || 0) + a.amount; });
    return { awards: awards, total: total };
  }

  MM.prizes = { WHO: WHO, newCategory: newCategory, eligible: eligible, award: award };
})();
