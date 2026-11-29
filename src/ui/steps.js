// ui/steps.js: workflow step bar (Setup → Players → Round 1…N → Results & EGD) and the one "next action". Exports: MM.steps.{list, next, render}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };

  /** status: done | current | open (can be visited) | locked */
  function list(s) {
    var cur = MM.round.current(s), out = [];
    out.push({ key: 'setup', label: t('stepSetup'), status: s.meta.name.trim() ? 'done' : 'current' });
    out.push({ key: 'players', label: t('stepPlayers'), status: s.players.length >= 2 ? 'done' : s.meta.name.trim() ? 'current' : 'open' });
    for (var k = 1; k <= s.meta.rounds; k++) {
      var st, detail = '';
      if (k <= cur.round) {
        var p = MM.round.progress(s, k);
        st = p.done === p.total ? 'done' : 'current';
        detail = st === 'done' ? '' : t('stepResults', { done: p.done, total: p.total });
      } else if (k === cur.round + 1 && (k === 1 || cur.complete) && s.players.length >= 2) { st = 'current'; detail = t('stepToPair'); }
      else st = 'locked';
      out.push({ key: 'r' + k, label: t('stepRound', { n: k }), status: st, detail: detail });
    }
    var all = cur.round === s.meta.rounds && cur.complete;
    out.push({ key: 'final', label: t('stepFinal'), status: all ? 'current' : 'open' });
    return out;
  }

  /** The single most useful thing to do now: {key, label}. */
  function next(s) {
    var cur = MM.round.current(s);
    if (!s.meta.name.trim()) return { key: 'setup', label: t('nextName') };
    if (s.players.length < 2) return { key: 'players', label: t('nextPlayers') };
    if (cur.round === 0) return { key: 'r1', label: t('nextPair', { n: 1 }) };
    if (!cur.complete) {
      var p = MM.round.progress(s, cur.round);
      return { key: 'r' + cur.round, label: t('nextResults', { n: cur.round, missing: p.total - p.done }) };
    }
    if (cur.round < s.meta.rounds) return { key: 'r' + (cur.round + 1), label: t('nextPair', { n: cur.round + 1 }) };
    return { key: 'final', label: t('nextFinal') };
  }

  var MARK = { done: '✓', current: '●', open: '○', locked: '○' };

  function render(s, active) {
    var nx = next(s);
    return '<nav class="steps">' + list(s).map(function (st) {
      var cls = 'step ' + st.status + (st.key === active ? ' active' : '');
      return '<button class="' + cls + '" data-action="go" data-step="' + st.key + '"' + (st.status === 'locked' ? ' disabled' : '') + '>' +
        '<span class="mark">' + MARK[st.status] + '</span> ' + st.label + (st.detail ? '<small>' + st.detail + '</small>' : '') + '</button>';
    }).join('<span class="sep">›</span>') + '</nav>' +
      (nx.key !== active ? '<div class="next-bar"><button class="primary" data-action="go" data-step="' + nx.key + '">' + t('nextLabel') + ' ' + nx.label + ' →</button></div>' : '');
  }

  MM.steps = { list: list, next: next, render: render };
})();
