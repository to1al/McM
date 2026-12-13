// ui/setup.js: Setup screen: presets, essentials (name, place, dates, rounds, time, top group), Advanced with plain-language help (incl. placement order, SOS ½, absence points in placement, club/country avoidance), prizes card (ui/prizes.js). Exports: MM.screens.setup(state).
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };
  MM.screens = MM.screens || {};

  // kind: meta | setting; type: str | int | num. Changing a field = one action (saved, undoable).
  function input(kind, field, value, type, attrs) {
    return '<input id="f-' + field.replace('.', '-') + '" data-action="set" data-kind="' + kind + '" data-field="' + field + '" data-type="' + type + '" value="' + esc(value) + '"' + (attrs || '') + '>';
  }
  function select(kind, field, value, options) {
    return '<select id="f-' + field.replace('.', '-') + '" data-action="set" data-kind="' + kind + '" data-field="' + field + '" data-type="str">' +
      options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === value ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
  }
  function row(label, control, help) {
    return '<label class="field"><span class="lbl">' + label + '</span><span class="ctl">' + control + '</span>' + (help ? '<span class="help">' + help + '</span>' : '') + '</label>';
  }
  // Top group: rank (the bar) + optional size, filled before round 1 (core/top-group.js); ticks are on the Players screen.
  function topGroupControl(s) {
    var st = s.settings, h = select('setting', 'topBar', st.topBar, rankOptions(t('noBar')));
    if (!st.topBar) return h;
    return h + ' ' + t('topGroupStronger') + ' ' + input('setting', 'topGroupSize', st.topGroupSize || '', 'int',
      ' type="number" min="0" class="small" placeholder="–"' + (s.rounds.length ? ' disabled title="' + t('topGroupSizeFixed') + '"' : '')) + ' ' + t('topGroupPlayers');
  }
  function topGroupNow(s) {
    if (!s.settings.topBar) return '';
    var m = MM.topGroup.members(s), ids = Object.keys(m), more = ids.filter(function (k) { return m[k] !== 'bar'; }).length;
    return '<br><b>' + t('topGroupNow', { n: ids.length, rank: s.settings.topBar, bar: ids.length - more, more: more }) + '</b>' +
      (s.rounds.length && s.settings.topGroupSize ? ' ' + t('topGroupSizeFixed') : '');
  }
  function rankOptions(noneLabel) { return [['', noneLabel]].concat(MM.rank.all().map(function (r) { return [r, r]; })); }

  MM.screens.setup = function (s) {
    var st = s.settings, m = s.meta, tm = st.time;
    var h = '<h2>' + t('stepSetup') + '</h2>';
    if (s.rounds.length) h += '<div class="note warn">' + t('setupMidWarning', { n: s.rounds.length }) + '</div>';
    h += '<div class="presets"><span class="lbl">' + t('presets') + '</span>' + ['standard', 'swiss', 'club'].map(function (p) {
      return '<button data-action="preset" data-name="' + p + '"><b>' + t('preset_' + p) + '</b><small>' + t('presetHelp_' + p) + '</small></button>';
    }).join('') + '</div>';
    h += '<div class="card form">' +
      row(t('tournamentName'), input('meta', 'name', m.name, 'str', ' required')) +
      row(t('place'), input('meta', 'place', m.place, 'str') + ' ' + input('meta', 'country', m.country, 'str', ' class="small" maxlength="2" placeholder="CZ" title="' + t('countryHelp') + '"')) +
      row(t('dates'), input('meta', 'dateFrom', m.dateFrom, 'str', ' type="date"') + ' – ' + input('meta', 'dateTo', m.dateTo, 'str', ' type="date"')) +
      row(t('roundsCount'), input('meta', 'rounds', m.rounds, 'int', ' type="number" min="' + Math.max(1, s.rounds.length) + '" max="30"')) +
      row(t('timeBasic'), input('setting', 'time.basic', tm.basic, 'int', ' type="number" min="0" max="600"') + ' ' + t('minutes')) +
      (st.system === 'macmahon' ? row(t('topBar'), topGroupControl(s), t('topBarHelp') + topGroupNow(s)) : '') +
      '</div>';
    h += '<details class="card"><summary>' + t('advanced') + '</summary><div class="form">' +
      row(t('system'), select('setting', 'system', st.system, [['macmahon', 'MacMahon'], ['swiss', t('swiss')]]), t('systemHelp')) +
      (st.system === 'macmahon' ? row(t('bottomBar'), select('setting', 'bottomBar', st.bottomBar, rankOptions(t('noBar'))), t('bottomBarHelp')) : '') +
      handicapRows(st.handicap) +
      row(t('komi'), input('setting', 'komi', st.komi, 'num', ' type="number" step="0.5"')) +
      row(t('overtime'), select('setting', 'time.overtime', tm.overtime, ['japanese', 'canadian', 'fischer', 'absolute'].map(function (x) { return [x, t('ot_' + x)]; })) + ' ' + overtimeFields(tm), t('overtimeHelp')) +
      row(t('absentScore'), select('setting', 'absentScore2', String(st.absentScore2), [['0', '0'], ['1', '½'], ['2', '1']]), t('absentHelp')) +
      row(t('byeScore'), select('setting', 'byeScore2', String(st.byeScore2), [['0', '0'], ['1', '½'], ['2', '1']]), t('byeHelp')) +
      row(t('tiebreak'), tiebreakSelects(st.tiebreak), t('tiebreakHelp')) +
      row(t('sosHalf'), select('setting', 'sosHalf', st.sosHalf, [['down', t('sosHalf_down')], ['keep', t('sosHalf_keep')]]), t('sosHalfHelp')) +
      row(t('placeAbsent'), select('setting', 'placeAbsent', st.placeAbsent, [['without', t('placeAbsent_without')], ['with', t('placeAbsent_with')]]), t('placeAbsentHelp')) +
      row(t('avoidClub'), select('setting', 'avoidClub', st.avoidClub, [['normal', t('avoid_normal')], ['strong', t('avoid_strong')]]), t('avoidClubHelp')) +
      row(t('avoidCountry'), select('setting', 'avoidCountry', st.avoidCountry, [['normal', t('avoid_normal')], ['strong', t('avoid_strong')]]), t('avoidCountryHelp')) +
      '</div></details>';
    h += MM.prizesUi.editor(s);
    h += '<p><button data-action="go" data-step="players">' + t('goTo', { step: t('stepPlayers') }) + ' →</button></p>';
    return h;
  };

  // Handicap: one select for on/off + reduction; limit, "only below" and "by" when on.
  function handicapRows(h) {
    var mode = !h.on ? 'none' : h.reduction === 0 ? 'full' : 'minus' + h.reduction;
    var sel = '<select id="f-hc-mode" data-action="set-hc" data-field="mode">' + ['none', 'full', 'minus1', 'minus2', 'minus3'].map(function (x) {
      return '<option value="' + x + '"' + (x === mode ? ' selected' : '') + '>' + t('hc_' + x) + '</option>';
    }).join('') + '</select>';
    var out = row(t('handicap'), sel, t('handicapHelp'));
    if (!h.on) return out;
    var lim = '<input id="f-hc-limit" class="small" type="number" min="0" max="9" value="' + h.limit + '" data-action="set-hc" data-field="limit"> ' + t('stones');
    var below = '<select id="f-hc-below" data-action="set-hc" data-field="below">' + rankOptions(t('hcAlways')).map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === h.below ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('') + '</select>';
    var by = '<select id="f-hc-by" data-action="set-hc" data-field="by">' + ['mms', 'rank'].map(function (x) {
      return '<option value="' + x + '"' + (x === h.by ? ' selected' : '') + '>' + t('hcBy_' + x) + '</option>';
    }).join('') + '</select>';
    return out + row(t('hcLimit'), lim) + row(t('hcBelow'), below, t('hcBelowHelp')) + row(t('hcBy'), by);
  }

  // Placement order: one select per position; the first can't be empty, '' ends the list.
  function tiebreakSelects(list) {
    var all = MM.model.TIEBREAKS, n = Math.min(list.length + 1, all.length);
    var out = [];
    for (var i = 0; i < n; i++) {
      var opts = (i ? [['', t('tbNone')]] : []).concat(all.map(function (c) { return [c, t('tb_' + c)]; }));
      out.push('<select id="f-tb-' + i + '" data-action="set-tb" data-pos="' + i + '">' + opts.map(function (o) {
        return '<option value="' + o[0] + '"' + (o[0] === (list[i] || '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select>');
    }
    return out.join(' → ');
  }

  function overtimeFields(tm) {
    var n = function (f, v, lbl) { return input('setting', 'time.' + f, v, 'int', ' type="number" min="0" class="small"') + ' ' + lbl; };
    if (tm.overtime === 'japanese') return n('periods', tm.periods, '×') + ' ' + n('seconds', tm.seconds, t('seconds'));
    if (tm.overtime === 'canadian') return n('stones', tm.stones, t('stonesIn')) + ' ' + n('seconds', tm.seconds, t('seconds'));
    if (tm.overtime === 'fischer') return '+ ' + n('seconds', tm.seconds, t('secondsPerMove'));
    return '';
  }

  var on = function (n, f) { MM.app.on(n, f); };
  on('set', function (el) {
    var v = el.value, type = el.dataset.type;
    if (el.dataset.field === 'topGroupSize' && !v.trim()) v = '0';
    if (type === 'int' || type === 'num' || el.dataset.field === 'absentScore2' || el.dataset.field === 'byeScore2') {
      v = type === 'num' ? parseFloat(v) : parseInt(v, 10);
      if (!isFinite(v)) { MM.app.notify(t('numberNeeded'), 'warn'); MM.app.render(); return; }
    }
    MM.app.do(el.dataset.kind === 'meta' ? 'setMeta' : 'setSetting', { field: el.dataset.field, value: v });
  });
  // Picking a criterion puts it at this position, cuts the list there if empty, and drops it from later positions.
  on('set-tb', function (el) {
    var pos = +el.dataset.pos, v = el.value, list = MM.app.state.settings.tiebreak.slice(0, pos);
    if (v) {
      list = list.filter(function (c) { return c !== v; }).concat([v]);
      MM.app.state.settings.tiebreak.slice(pos + 1).forEach(function (c) { if (list.indexOf(c) < 0) list.push(c); });
    }
    MM.app.do('setSetting', { field: 'tiebreak', value: list });
  });
  on('preset', function (el) { MM.app.do('applyPreset', { name: el.dataset.name }); });
  on('set-hc', function (el) {
    var h = JSON.parse(JSON.stringify(MM.app.state.settings.handicap)), f = el.dataset.field, v = el.value;
    if (f === 'mode') { h.on = v !== 'none'; h.reduction = v === 'full' || v === 'none' ? 0 : +v.slice(5); }
    else if (f === 'limit') { v = parseInt(v, 10); if (!isFinite(v)) { MM.app.notify(t('numberNeeded'), 'warn'); MM.app.render(); return; } h.limit = v; }
    else h[f] = v;
    MM.app.do('setSetting', { field: 'handicap', value: h });
  });
})();
