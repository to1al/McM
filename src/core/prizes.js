// core/prizes.js: prize categories (settings.prizes) → who gets which prize, from the standings. Non-cumulative prizes: a player keeps only the biggest; the other passes to the next eligible player. Tied players: shared or full prizes. Exports: MM.prizes.{WHO, newCategory, eligible, award, ties}.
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
   * @returns {{awards: {cat:number, pos:number, id:string, amount:number, tie:number}[], total: Object<string, number>}}
   *   pos = place inside the category (0-based); for 'wins' = index into c.wins. tie = size of the tied group (0 = no tie).
   * Cumulative categories are paid regardless of other prizes. Non-cumulative ones are handed out biggest amount
   * first (then category order, then position); a player who already has one is skipped and the next one gets it.
   * Tied players (same place: equal on every criterion) take as many prizes of the category as there are of them;
   * settings.prizes.ties 'shared' = those amounts added up and split equally, 'full' = each gets the best one.
   * Non-cumulative order: each step pays the slot whose players would receive the most (a shared prize counts
   * at its share), so a player tied on a small share still gets a bigger special prize.
   */
  function award(state, rows) {
    rows = rows || MM.scoring.standings(state);
    var pz = state.settings.prizes, awards = [], held = {}, queue = [];
    var give = function (ci, pos, id, amount, tie) { awards.push({ cat: ci, pos: pos, id: id, amount: amount, tie: tie || 0 }); };

    // What slot `sl` would pay now: {ids, each, take} or null. useHeld: skip players who already have a prize.
    function preview(sl, useHeld) {
      var k = sl.k, ok = function (x) { return !(useHeld && held[x.id]) && !k.taken[x.id]; };
      if (sl.wins !== null) {
        var ids = k.el.filter(function (r) { return r.t.NBW === sl.wins && ok(r); }).map(function (r) { return r.id; });
        return ids.length ? { ids: ids, each: sl.amount, take: [sl], tie: 0 } : null;
      }
      if (k.used[sl.i]) return null;
      var r = k.el.find(ok);
      if (!r) return null;
      var group = k.el.filter(function (x) { return ok(x) && x.place === r.place; });
      var take = k.slots.filter(function (x) { return !k.used[x.i] && x.i >= sl.i; }).slice(0, group.length);
      var sum = take.reduce(function (a, x) { return a + x.amount; }, 0);
      var each = group.length === 1 || pz.ties === 'full' ? sl.amount : Math.round(sum / group.length * 100) / 100;
      return { ids: group.map(function (x) { return x.id; }), each: each, take: take, tie: group.length > 1 ? group.length : 0 };
    }
    function pay(sl, pv, useHeld) {
      pv.take.forEach(function (x) { sl.k.used[x.i] = true; });
      pv.ids.forEach(function (id) { sl.k.taken[id] = true; if (useHeld) held[id] = true; give(sl.ci, sl.i, id, pv.each, pv.tie); });
    }

    pz.list.forEach(function (c, ci) {
      var k = { el: eligible(c, rows), taken: {}, used: {}, slots: [] };
      c.amounts.forEach(function (amount, i) {
        if (amount > 0) k.slots.push({ ci: ci, i: i, amount: amount, k: k, wins: c.who === 'wins' ? c.wins[i] : null });
      });
      if (c.cumulative) k.slots.forEach(function (sl) { var pv = preview(sl, false); if (pv) pay(sl, pv, false); });
      else queue = queue.concat(k.slots);
    });
    for (;;) {
      var best = null;
      queue.forEach(function (sl) {
        if (sl.done) return;
        var pv = preview(sl, true);
        if (!pv) return;
        if (!best || pv.each > best.pv.each || (pv.each === best.pv.each && (sl.ci < best.sl.ci || (sl.ci === best.sl.ci && sl.i < best.sl.i)))) best = { sl: sl, pv: pv };
      });
      if (!best) break;
      pay(best.sl, best.pv, true);
      if (best.sl.wins !== null) best.sl.done = true;
    }

    awards.sort(function (a, b) { return a.cat - b.cat || a.pos - b.pos || b.amount - a.amount; });
    var total = {};
    awards.forEach(function (a) { total[a.id] = Math.round(((total[a.id] || 0) + a.amount) * 100) / 100; });
    return { awards: awards, total: total };
  }

  /** Players whose place is shared (equal on every criterion): id → number of players on that place. */
  function ties(rows) {
    var n = {}, out = {};
    rows.forEach(function (r) { n[r.place] = (n[r.place] || 0) + 1; });
    rows.forEach(function (r) { if (n[r.place] > 1) out[r.id] = n[r.place]; });
    return out;
  }

  MM.prizes = { WHO: WHO, newCategory: newCategory, eligible: eligible, award: award, ties: ties };
})();
