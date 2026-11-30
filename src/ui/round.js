// ui/round.js: Round screen: "Make pairing", boards with handicap, warnings and "why this pairing?", results by click / keyboard ("12b", "12w!") incl. forfeits, drag-and-drop swap, "did not come" replacement, not-playing list (absent / penalised), lock & re-pair, progress, print, remove pairing. Exports: MM.screens.round(state, k).
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };
  MM.screens = MM.screens || {};
  var confirmRemove = null; // round number awaiting the second click
  var locks = { round: 0, boards: [] }; // lock & re-pair: ticked boards of the last round (not stored)

  var nameOf = function (p) { return esc((p.last + ' ' + p.first).trim()); };
  var SPECIAL = ['B!', 'W!', 'L', 'V']; // forfeits, both lose, both win: chosen from the small menu

  function unpaired(s, k) {
    var cur = MM.round.current(s), plays = MM.round.participants(s, k), out = s.players.filter(function (p) { return p.skip.indexOf(k) >= 0; });
    var h = '<h2>' + t('stepRound', { n: k }) + '</h2>';
    if (k > cur.round + 1 || (k > 1 && !cur.complete)) return h + '<p class="muted">' + t('roundNotYet', { n: k - 1 }) + '</p>';
    h += '<div class="card"><p>' + t('roundWhoPlays', { n: plays.length }) + (plays.length % 2 ? ' ' + t('roundOddBye') : '') + '</p>' +
      (out.length ? '<p class="muted">' + t('roundNotPlaying') + ': ' + out.map(nameOf).join(', ') + '</p>' : '') +
      '<p><button class="primary big" data-action="make-pairing"' + (plays.length < 2 ? ' disabled' : '') + '>' + t('makePairing', { n: k }) + '</button></p>' +
      '<p class="muted">' + t('makePairingHelp') + '</p></div>';
    return h;
  }

  function resultCell(g, k) {
    var draw = '<button class="res' + (g.result === 'D' ? ' on' : '') + '" data-action="result" data-round="' + k + '" data-board="' + g.board + '" data-r="D" title="' + t('res_D') + '">=</button>';
    var more = '<select class="res-more' + (SPECIAL.indexOf(g.result) >= 0 ? ' on' : '') + '" data-action="result-more" data-round="' + k + '" data-board="' + g.board + '" title="' + t('resMoreHelp') + '">' +
      [''].concat(SPECIAL).map(function (r) { return '<option value="' + r + '"' + (g.result === r || (!r && SPECIAL.indexOf(g.result) < 0) ? ' selected' : '') + '>' + t(r ? 'res_' + r.replace('!', 'f') : 'resMore') + '</option>'; }).join('') + '</select>';
    var sc = MM.round.score(g);
    var score = '<span class="score' + (sc ? '' : ' muted') + '"' + (sc && sc.forfeit ? ' title="' + esc(t('forfeitHelp')) + '"' : '') + '>' +
      (sc ? sc.b + ' : ' + sc.w + (sc.forfeit ? ' <small>' + t('forfeitShort') + '</small>' : '') : '– : –') + '</span>';
    return score + ' ' + draw + more;
  }

  // A player on a board: click = winner; draggable onto another player (or the bye) to swap, when editable.
  function player(g, k, side, editable) {
    var p = side === 'B' ? g.black : g.white, mms = side === 'B' ? g.mmsB : g.mmsW;
    var won = g.result === side || g.result === side + '!' || g.result === 'V', lost = g.result && !won && g.result !== 'D';
    var dnd = editable && g.result === null ? ' draggable="true" data-drag="' + p.id + '" data-drop="swap" data-id="' + p.id + '"' : '';
    return '<button class="who' + (won ? ' won' : '') + (lost ? ' lost' : '') + (dnd ? ' movable' : '') + '" data-action="result" data-round="' + k + '" data-board="' + g.board + '" data-r="' + side + '" title="' + t(dnd ? 'clickWinnerDrag' : 'clickWinner') + '"' + dnd + '>' +
      '<span class="stone ' + (side === 'B' ? 'black' : 'white') + '"></span> ' + nameOf(p) + ' <small>' + esc(p.rank) + ' · ' + mms + '</small>' +
      (won ? ' <b>✓</b>' : '') + (won && g.result.length === 2 ? ' <small>' + t('forfeitShort') + '</small>' : '') + '</button>';
  }

  // "Why this pairing?": the pairing's cost parts in plain words.
  function why(g) {
    var keys = Object.keys(g.why);
    if (!keys.length) return t('why_ideal');
    return t('whyTitle') + '\n' + keys.map(function (c) { return '• ' + t('why_' + c, { diff: Math.abs(g.mmsB - g.mmsW) }); }).join('\n');
  }

  // Players not in round k: absent (absentScore2) or "did not come" (0 points); a click switches.
  function notPlaying(s, k, r, byId) {
    var inRound = {};
    r.pairs.forEach(function (g) { inRound[g.black] = inRound[g.white] = true; }); r.byes.forEach(function (id) { inRound[id] = true; });
    var out = s.players.filter(function (p) { return !inRound[p.id]; });
    if (!out.length) return '';
    return '<p>' + t('notPlaying') + ' ' + out.map(function (p) {
      var ns = r.noShow.indexOf(p.id) >= 0;
      return '<button class="chip' + (ns ? ' warn' : '') + '" data-action="no-show" data-round="' + k + '" data-id="' + p.id + '" title="' + esc(t(ns ? 'noShowOnHelp' : 'noShowOffHelp')) + '">' +
        nameOf(p) + ' · ' + (ns ? t('noShowOn') : t('noShowOff', { pts: ['0', '½', '1'][s.settings.absentScore2] || s.settings.absentScore2 / 2 })) + '</button>';
    }).join(' ') + '</p>';
  }

  // No-show: replace a player on a board without a result by the bye player or a player not in this round.
  function replaceSelect(s, k, g, r) {
    var inRound = {};
    r.pairs.forEach(function (x) { inRound[x.black] = inRound[x.white] = true; });
    var cand = s.players.filter(function (p) { return !inRound[p.id]; }).sort(function (a, b) {
      return (r.byes.indexOf(b.id) >= 0) - (r.byes.indexOf(a.id) >= 0) || nameOf(a).localeCompare(nameOf(b));
    });
    var byId = {}; s.players.forEach(function (p) { byId[p.id] = p; });
    var others = r.pairs.filter(function (x) { return x.board !== g.board && x.result === null; }); // r.pairs hold ids; g is a display board
    if (!cand.length && !others.length) return '';
    var met = {}; // pairs that already played: a new board between them would be a rematch
    s.rounds.slice(0, k - 1).forEach(function (rr) { rr.pairs.forEach(function (x) { met[x.black + '|' + x.white] = met[x.white + '|' + x.black] = true; }); });
    var mark = function (a, b) { return met[a + '|' + b] ? ' ⚠ ' + t('bw_rematch') : ''; };
    var opt = function (value, label, warn) { return { html: '<option value="' + value + '">' + label + warn + '</option>', warn: !!warn }; };
    var group = function (label, list) { // options that would be a rematch go last
      if (!list.length) return '';
      return '<optgroup label="' + esc(label) + '">' + list.filter(function (o) { return !o.warn; }).concat(list.filter(function (o) { return o.warn; })).map(function (o) { return o.html; }).join('') + '</optgroup>';
    };
    var opts = function (out) {
      var stay = out.id === g.black.id ? g.white.id : g.black.id; // the opponent who came
      return group(t('replaceWho', { name: nameOf(out) }), cand.map(function (p) {
        return opt(out.id + '|' + p.id, nameOf(p) + ' ' + esc(p.rank) + (r.byes.indexOf(p.id) >= 0 ? ' (' + t('bye') + ')' : ''), mark(stay, p.id));
      })) + group(t('replaceBoth', { name: nameOf(out) }), [].concat.apply([], others.map(function (x) {
        return [[x.black, x.white], [x.white, x.black]].map(function (q) {
          return opt(out.id + '|pair|' + q[0], t('board') + ' ' + x.board + ': ' + nameOf(byId[q[0]]) + ' → ' + nameOf(byId[stay]) + ' – ' + nameOf(byId[q[1]]), mark(stay, q[1]));
        });
      })));
    };
    return ' <select class="no-print replace" data-action="replace-player" data-round="' + k + '" title="' + esc(t('replaceHelp')) + '"><option value="">' + t('replace') + '</option>' +
      opts(g.black) + opts(g.white) + '</select>';
  }

  function info(s, g) {
    var h = '';
    if (g.handicap) h += '<span class="chip" title="' + esc(t('hcChipHelp', { n: g.handicap, komi: MM.handicap.komi(s.settings, g.handicap) })) + '">H' + g.handicap + '</span> ';
    return h + g.warnings.map(function (w) { return '<span class="chip warn">' + t('bw_' + w.code, w) + '</span>'; }).join(' ');
  }

  MM.screens.round = function (s, k) {
    if (k > s.rounds.length) return unpaired(s, k);
    var boards = MM.round.boards(s, k), pr = MM.round.progress(s, k), r = s.rounds[k - 1], last = k === s.rounds.length;
    var byId = {}; s.players.forEach(function (p) { byId[p.id] = p; });
    if (locks.round !== k || !last) locks = { round: k, boards: [] };
    var locked = function (g) { return g.result !== null || locks.boards.indexOf(g.board) >= 0; };
    var h = '<h2>' + t('stepRound', { n: k }) + ' <span class="muted">' + t('resultsProgress', { done: pr.done, total: pr.total }) + '</span></h2>' +
      '<div class="progress"><div style="width:' + (pr.total ? 100 * pr.done / pr.total : 0) + '%"></div></div>';
    h += '<div class="toolbar no-print"><label>' + t('quickEntry') + ' <input id="quick" size="6" placeholder="12b" data-enter="quick-result" autocomplete="off"></label>' +
      '<span class="muted">' + t('quickHelp') + '</span></div>';
    // Print and share: a row of its own, so it is easy to find at any window width.
    h += '<div class="toolbar share no-print"><span class="lbl">🖨 ' + t('printLabel') + '</span>' + ['byBoard', 'byName', 'sheet'].map(function (kind) {
        return '<button data-action="print-doc" data-kind="' + kind + '" data-round="' + k + '" title="' + t('printHelp_' + kind) + '">' + t('print_' + kind) + '</button>';
      }).join('') + '<span class="lbl">⬇ ' + t('xlShare') + '</span><button data-action="xlsx" data-kind="pairing" data-round="' + k + '" title="' + esc(t('xlPairingHelp')) + '">' + t('xlButton') + '</button></div>';
    h += '<div class="table-wrap"><table class="grid boards"><thead><tr>' + (last ? '<th class="no-print" title="' + t('lockHelp') + '">🔒</th>' : '') +
      '<th>' + t('board') + '</th><th>' + t('black') + '</th><th></th><th>' + t('white') + '</th><th></th></tr></thead><tbody>' +
      boards.map(function (g) {
        var lock = last ? '<td class="no-print"><input type="checkbox" data-action="lock" data-board="' + g.board + '"' + (locked(g) ? ' checked' : '') + (g.result !== null ? ' disabled title="' + t('lockedResult') + '"' : ' title="' + t('lockHelp') + '"') + '></td>' : '';
        return '<tr class="' + (g.result ? 'done' : 'missing') + '">' + lock + '<td class="bd" title="' + esc(why(g)) + '">' + g.board + '</td><td>' + player(g, k, 'B', last) + '</td><td class="no-print">' + resultCell(g, k) + '</td><td>' + player(g, k, 'W', last) + '</td><td>' + info(s, g) + (last && g.result === null ? replaceSelect(s, k, g, r) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    if (r.byes.length) h += '<p>' + t('bye') + ': ' + r.byes.map(function (id) {
      return last ? '<span class="chip movable" draggable="true" data-drag="' + id + '" data-drop="swap" data-id="' + id + '">' + nameOf(byId[id]) + '</span>' : nameOf(byId[id]);
    }).join(', ') + '</p>';
    h += notPlaying(s, k, r, byId);
    if (last) {
      var free = boards.filter(function (g) { return !locked(g); }).length;
      h += '<p class="muted no-print">' + t('swapHelp') + '</p><p class="no-print"><button data-action="repair"' + (free < 2 && !r.byes.length ? ' disabled' : '') + '>' + t('repairButton', { n: free }) + '</button> <span class="muted">' + t('repairHelp') + '</span></p>';
      h += '<p class="no-print">' + (confirmRemove === k
        ? '<button class="danger" data-action="remove-pairing">' + t('removePairingConfirm', { n: pr.done }) + '</button> <button data-action="cancel-remove">' + t('cancel') + '</button>'
        : '<button data-action="remove-pairing">' + t('removePairing') + '</button>') + '</p>';
    }
    return h;
  };

  var on = function (n, f) { MM.app.on(n, f); };
  var round = function () { return +MM.app.step.slice(1); };
  on('make-pairing', function () {
    var payload;
    try { payload = MM.round.make(MM.app.state); } catch (e) { MM.app.notify(e.message, 'warn'); return; }
    MM.app.do('addRound', payload);
  });
  on('result', function (el) {
    var k = +el.dataset.round, b = +el.dataset.board, cur = MM.app.state.rounds[k - 1].pairs[b - 1].result;
    MM.app.do('setResult', { round: k, board: b, result: cur === el.dataset.r ? null : el.dataset.r }); // click again = clear
  });
  on('result-more', function (el) {
    var k = +el.dataset.round, b = +el.dataset.board, cur = MM.app.state.rounds[k - 1].pairs[b - 1].result;
    if (!el.value && SPECIAL.indexOf(cur) < 0) return;
    MM.app.do('setResult', { round: k, board: b, result: el.value || null });
  });
  on('quick-result', function (el) {
    var m = el.value.trim().toLowerCase().match(/^(\d+)\s*([bw=x-])(!?)$/);
    if (!m || (m[3] && 'bw'.indexOf(m[2]) < 0)) { MM.app.notify(t('quickBad'), 'warn'); return; }
    var map = { b: 'B', w: 'W', '=': 'D', x: null, '-': null }, res = map[m[2]];
    if (res && m[3]) res += '!';
    var ok = MM.app.do('setResult', { round: round(), board: +m[1], result: res });
    if (ok.ok) { el.value = ''; document.getElementById('quick').focus(); }
  });
  on('swap', function (el, id) {
    if (id !== el.dataset.id) MM.app.do('swapPlayers', { round: round(), a: id, b: el.dataset.id });
  });
  on('lock', function (el) {
    var b = +el.dataset.board;
    locks.boards = locks.boards.filter(function (x) { return x !== b; });
    if (el.checked) locks.boards.push(b);
    MM.app.render();
  });
  on('repair', function () {
    var s = MM.app.state, keep = s.rounds[s.rounds.length - 1].pairs.filter(function (g) { return g.result !== null || locks.boards.indexOf(g.board) >= 0; }).map(function (g) { return g.board; });
    var payload;
    try { payload = MM.round.remake(s, keep); } catch (e) { MM.app.notify(e.message, 'warn'); return; }
    locks = { round: 0, boards: [] }; // boards are renumbered
    if (MM.app.do('replaceRound', payload).ok) MM.app.notify(t('repaired', { n: keep.length }), 'info');
  });
  on('remove-pairing', function () {
    var k = MM.app.state.rounds.length;
    if (confirmRemove !== k) { confirmRemove = k; MM.app.render(); return; }
    confirmRemove = null;
    MM.app.do('removeLastRound'); // a checkpoint of the old state is written first (core/actions.js)
  });
  on('cancel-remove', function () { confirmRemove = null; MM.app.render(); });
  MM.app.on('replace-player', function (el) {
    if (!el.value) return;
    var v = el.value.split('|'), s = MM.app.state, name = function (id) { var p = s.players.find(function (x) { return x.id === id; }); return (p.last + ' ' + p.first).trim(); };
    if (v[1] === 'pair') {
      if (MM.app.do('pairNoShows', { round: +el.dataset.round, a: v[0], b: v[2] }).ok) MM.app.notify(t('pairedNoShows', { a: name(v[0]), b: name(v[2]) }), 'info');
      return;
    }
    if (MM.app.do('replacePlayer', { round: +el.dataset.round, out: v[0], 'in': v[1] }).ok)
      MM.app.notify(t('replaced', { out: name(v[0]), 'in': name(v[1]), n: el.dataset.round }), 'info');
  });
  MM.app.on('no-show', function (el) {
    var r = MM.app.state.rounds[+el.dataset.round - 1];
    MM.app.do('setNoShow', { round: +el.dataset.round, id: el.dataset.id, on: r.noShow.indexOf(el.dataset.id) < 0 });
  });
})();
