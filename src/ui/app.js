// ui/app.js: state holder, MM.app.do(action) with undo/redo, delegated events, header + save status, screen routing. Exports: MM.app.{do, undo, redo, open, close, go, on, render, notify, state, readOnly, step}, MM.debug.forceState.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var UNDO_MAX = 200;
  var app = MM.app = { state: null, readOnly: false, screen: 'start', step: 'setup' };
  var undoStack = [], redoStack = [], handlers = {}, message = null, renderTimer = null;

  app.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };

  /** The only way to change the tournament. Returns {ok, error}. */
  app.do = function (name, payload) {
    if (!app.state) return { ok: false, error: 'no tournament open' };
    if (app.readOnly) { app.notify(t('readOnlyRefused'), 'warn'); return { ok: false, error: 'read-only' }; }
    var next;
    try { next = MM.actions.apply(app.state, name, payload); }
    catch (e) { app.notify(e.message, 'warn'); return { ok: false, error: e.message }; }
    var errs = MM.model.validate(next);
    if (errs.length) { app.notify(t('changeRefused', { why: errs[0] }), 'error'); return { ok: false, error: errs[0] }; }
    var moved = MOVES_STANDINGS.indexOf(name) >= 0 ? MM.scoring.placesChanged(app.state, next) : 0;
    commit(next, MM.actions.checkpoint(name, app.state, next));
    redoStack = [];
    if (moved) app.notify(t('standingsMoved', { n: moved }), 'warn');
    return { ok: true };
  };
  // Changes that may reorder rounds already played (settings, ranks): the user is told how many players moved.
  var MOVES_STANDINGS = ['setSetting', 'applyPreset', 'editPlayer'];
  function commit(next, cp) {
    undoStack.push(app.state);
    if (undoStack.length > UNDO_MAX) undoStack.shift();
    app.state = next;
    MM.save.changed(next, cp);
    app.render();
  }
  // Undo/redo are changes too: they get a new revision and are saved like any other change.
  app.undo = function () {
    if (app.readOnly || !undoStack.length) return;
    redoStack.push(app.state);
    app.state = undoStack.pop();
    MM.save.changed(app.state, null);
    app.render();
  };
  app.redo = function () {
    if (app.readOnly || !redoStack.length) return;
    undoStack.push(app.state);
    app.state = redoStack.pop();
    MM.save.changed(app.state, null);
    app.render();
  };

  app.open = function (state, readOnly) {
    app.state = state; app.readOnly = !!readOnly; app.screen = 'work';
    app.step = MM.steps.next(state).key; // open where the work is
    undoStack = []; redoStack = [];
    app.render();
  };
  /** Show a step: 'setup' | 'players' | 'r<k>' | 'final'. */
  app.go = function (step) { app.step = step; message = null; app.render(); window.scrollTo(0, 0); };
  app.close = function () {
    MM.save.flush();
    if (!app.readOnly) MM.save.unlock();
    app.state = null; app.readOnly = false; app.screen = 'start';
    MM.start.refresh();
    MM.egd.ready().then(function (i) { if (i) app.render(); }).catch(function () { /* no list yet */ });
  };

  /** Register a handler for data-action="name" (click, or change for inputs/selects). */
  app.on = function (name, fn) { handlers[name] = fn; };
  app.notify = function (text, kind) { message = { text: MM.i18n.error(text), kind: kind || 'info' }; app.render(); };

  function statusHtml() {
    var s = MM.save.status, sess = MM.save.session();
    if (!sess || !app.state) return '';
    var time = function (ms) { return ms ? new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''; };
    var cls = 'ok', key, act = '';
    if (s.error) { cls = 'error'; key = 'statusError'; }
    else if (s.file === 'needs-permission') { cls = 'warn'; key = 'statusReconnect'; act = 'reconnect'; }
    else if (s.file === 'error') { cls = 'warn'; key = 'statusFileError'; act = 'reconnect'; }
    else if (s.file === 'none') { cls = 'warn'; key = 'statusBrowserOnly'; act = 'connect-folder'; }
    else if (s.writing || sess.fileRev !== sess.rev) { cls = 'busy'; key = 'statusSaving'; }
    else key = 'statusSaved';
    var label = t(key, { time: time(s.fileAt || s.browser) });
    if (!s.error && s.file === 'ok' && s.backup !== 'ok') label += ' · ' + t('statusNoBackup');
    var a = act || (s.backup !== 'ok' && s.file === 'ok' ? 'connect-folder' : '');
    return '<button class="save-status ' + cls + '"' + (a ? ' data-action="' + a + '"' : ' disabled') + ' title="rev ' + sess.rev + '">' + app.esc(label) + '</button>';
  }

  function screenHtml() {
    if (app.screen === 'start') return MM.start.render();
    var s = app.state, st = app.step, body;
    if (st === 'setup') body = MM.screens.setup(s);
    else if (st === 'players') body = MM.screens.players(s);
    else if (st === 'final') body = MM.screens.final(s);
    else {
      var k = +st.slice(1);
      if (!(k >= 1 && k <= s.meta.rounds)) { app.step = MM.steps.next(s).key; return screenHtml(); }
      body = MM.screens.round(s, k);
    }
    return MM.steps.render(s, app.step) + body;
  }

  /**
   * Rendering is batched and runs after the current event: when a field's change re-renders, the
   * focus has already moved (Tab) to the next field, which then gets its focus back.
   */
  app.render = function () { if (!renderTimer) renderTimer = setTimeout(renderNow, 0); };
  function renderNow() {
    renderTimer = null;
    var root = document.getElementById('app');
    var focus = document.activeElement && document.activeElement.id;
    var screen = screenHtml();
    var s = MM.save.status;
    root.innerHTML =
      '<header class="app-header"><h1>' + t('appTitle') + '</h1>' +
      (app.state ? '<span class="t-name">' + app.esc(app.state.meta.name) + '</span>' : '') +
      '<span class="spacer"></span><span id="save-status">' + statusHtml() + '</span>' +
      (app.state ? '<button data-action="undo" title="Ctrl+Z"' + (undoStack.length && !app.readOnly ? '' : ' disabled') + '>↶ ' + t('undo') + '</button>' +
        '<button data-action="redo" title="Ctrl+Y"' + (redoStack.length && !app.readOnly ? '' : ' disabled') + '>↷ ' + t('redo') + '</button>' +
        '<button data-action="close">' + t('closeTournament') + '</button>' : '') + '</header>' +
      (app.readOnly ? '<div class="banner warn">' + t('readOnlyBanner') + '</div>' : '') +
      (s.error && app.state ? '<div class="banner error">' + t('saveErrorBanner', { why: app.esc(s.error) }) + '</div>' : '') +
      (message ? '<div class="banner ' + message.kind + '">' + app.esc(message.text) + ' <button data-action="dismiss">×</button></div>' : '') +
      '<main class="app-main">' + screen + '</main>';
    if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
  }

  function dispatch(ev) {
    var el = ev.target.closest('[data-action]');
    if (!el) return;
    var isField = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.type !== 'button' && el.type !== 'submit';
    if ((ev.type === 'click') === isField) return; // fields act on change, buttons on click
    var fn = handlers[el.dataset.action];
    if (fn) { ev.preventDefault(); Promise.resolve(fn(el, ev)).catch(function (e) { app.notify(e.message || String(e), 'error'); }); }
  }

  /**
   * Drag-and-drop, delegated like clicks: an element with data-drag="<value>" can be dropped on one with
   * data-drop="<action>"; the handler gets (dropTarget, draggedValue).
   */
  function dragAndDrop() {
    var over = null, setOver = function (el) { if (over) over.classList.remove('drop-over'); over = el; if (el) el.classList.add('drop-over'); };
    document.addEventListener('dragstart', function (e) {
      var el = e.target.closest && e.target.closest('[data-drag]');
      if (el) { e.dataTransfer.setData('text/plain', el.dataset.drag); e.dataTransfer.effectAllowed = 'move'; }
    });
    document.addEventListener('dragover', function (e) {
      var el = e.target.closest && e.target.closest('[data-drop]');
      if (el) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }
      setOver(el || null);
    });
    document.addEventListener('dragend', function () { setOver(null); });
    document.addEventListener('drop', function (e) {
      var el = e.target.closest && e.target.closest('[data-drop]'), v = e.dataTransfer.getData('text/plain');
      setOver(null);
      if (!el || !v || !handlers[el.dataset.drop]) return;
      e.preventDefault();
      Promise.resolve(handlers[el.dataset.drop](el, v)).catch(function (x) { app.notify(x.message || String(x), 'error'); });
    });
  }

  app.on('dismiss', function () { message = null; app.render(); });
  app.on('close', function () { app.close(); });
  app.on('undo', app.undo);
  app.on('redo', app.redo);
  app.on('reconnect', function () { return MM.save.reconnect(); });
  app.on('connect-folder', function () { return MM.save.connectFolder(); });
  app.on('go', function (el) { app.go(el.dataset.step); });

  app.start = function () {
    MM.i18n.setLang((navigator.language || 'en').slice(0, 2));
    document.documentElement.lang = MM.i18n.lang;
    MM.save.onStatus = function () { var el = document.getElementById('save-status'); if (el) el.innerHTML = statusHtml(); };
    MM.save.init();
    ['click', 'change'].forEach(function (type) { document.addEventListener(type, dispatch); });
    dragAndDrop();
    document.addEventListener('keydown', function (e) {
      // Enter in a field with data-enter="<action>" runs that action (quick add, quick result).
      if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) {
        var fn = handlers[e.target.dataset.enter];
        if (fn) { e.preventDefault(); Promise.resolve(fn(e.target, e)).catch(function (x) { app.notify(x.message || String(x), 'error'); }); }
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'z') { e.preventDefault(); app.undo(); }
      if (e.key === 'y') { e.preventDefault(); app.redo(); }
    });
    MM.start.refresh();
    MM.egd.ready().then(function (i) { if (i) app.render(); }).catch(function () { /* no list yet */ });
  };

  // Test hook (docs/saving.md checklist #7): put an invalid state in, bypassing validation in do().
  MM.debug = { forceState: function (s) { app.state = s; return MM.save.changed(s, null).then(app.render); } };

  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', app.start);
})();
