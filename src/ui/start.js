// ui/start.js: start screen: continue a tournament (one click), new, open file, restore (versions, checkpoints, backup folder), copy conflicts, remove old tournaments (backup downloaded first). Exports: MM.start.{render, refresh}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var t = function (k, p) { return MM.i18n.t(k, p); };
  var esc = function (s) { return MM.app.esc(s); };
  var when = function (iso) { return iso ? new Date(iso).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : ''; };
  // view: home | conflict | versions | backups. items = restorable texts shown in the current view.
  var v = { view: 'home', list: [], items: [], conflict: null, title: '' };
  var start = MM.start = {};

  start.refresh = function () {
    v.view = 'home';
    return MM.idb.list().then(function (l) {
      v.list = l.sort(function (a, b) { return a.savedAt < b.savedAt ? 1 : -1; });
    }, function (e) { v.list = []; MM.app.notify(t('browserStoreFailed', { why: e.message }), 'error'); })
      .then(MM.app.render);
  };

  function home() {
    var h = '<h2>' + t('startTitle') + '</h2>';
    if (v.list.length) {
      h += '<ul class="t-list">' + v.list.map(function (e, i) {
        return '<li><button class="primary" data-action="resume" data-id="' + esc(e.id) + '">' + t('continueT', { name: esc(e.name || t('unnamed')) }) + '</button>' +
          ' <span class="muted">' + t('tSummary', { round: e.round, time: when(e.savedAt), rev: e.rev }) + '</span>' +
          ' <button class="link" data-action="versions" data-i="' + i + '">' + t('versions') + '</button>' +
          (v.confirmRemove === e.id
            ? '<div class="note warn">' + t('removeAsk', { name: esc(e.name || t('unnamed')) }) + ' <button class="danger" data-action="remove-t" data-i="' + i + '">' + t('removeDo') + '</button> <button data-action="remove-cancel">' + t('cancel') + '</button></div>'
            : ' <button class="link" data-action="remove-ask" data-i="' + i + '">' + t('removeT') + '</button>') + '</li>';
      }).join('') + '</ul>';
    } else h += '<p class="muted">' + t('noTournaments') + '</p>';
    h += '<div class="card"><h3>' + t('newTournament') + '</h3>' +
      '<input id="new-name" placeholder="' + t('tournamentName') + '"> <button data-action="create">' + t('createT') + '</button>' +
      '<p class="muted">' + t('createHelp') + '</p></div>' +
      '<div class="card"><button data-action="open-file">' + t('openFile') + '</button> ' +
      '<button data-action="backup-folder">' + t('restoreBackup') + '</button></div>' +
      '<div class="card"><button data-action="sample">' + t('trySample') + '</button> <span class="muted">' + t('trySampleHelp') + '</span></div>' +
      MM.about.render();
    return h;
  }

  function itemList(empty) {
    if (!v.items.length) return '<p class="muted">' + empty + '</p>';
    return '<ul class="v-list">' + v.items.map(function (it, i) {
      return '<li>' + (it.ok === false ? '<span class="bad">✗ ' + esc(it.label) + ': ' + esc(it.error) + '</span>' :
        '<button data-action="restore" data-i="' + i + '">' + t('restoreThis') + '</button> ' + esc(it.label)) + '</li>';
    }).join('') + '</ul>';
  }

  function conflict() {
    var c = v.conflict, src = function (x) { return t('src_' + x.source); };
    var info = function (x) { return t('copyInfo', { src: src(x), rev: x.record.rev, time: when(x.record.savedAt), players: x.record.state.players.length, round: x.record.state.rounds.length }); };
    return '<h2>' + t('conflictTitle') + '</h2><p>' + t('conflictText', { newer: src(c.newer), older: src(c.older), a: c.newer.record.rev, b: c.older.record.rev }) + '</p>' +
      '<p><button class="primary" data-action="choose" data-which="newer">' + t('useCopy', { info: info(c.newer) }) + '</button></p>' +
      '<p><button data-action="choose" data-which="older">' + t('useCopy', { info: info(c.older) }) + '</button></p>' +
      '<p class="muted">' + t('conflictHelp') + '</p><button data-action="home">' + t('back') + '</button>';
  }

  start.render = function () {
    if (v.view === 'conflict') return conflict();
    if (v.view === 'versions' || v.view === 'backups')
      return '<h2>' + esc(v.title) + '</h2>' + (v.why ? '<p class="bad">' + esc(v.why) + '</p>' : '') +
        itemList(t('nothingToRestore')) + '<button data-action="home">' + t('back') + '</button>';
    return home();
  };

  function handle(out) {
    if (!out || out.kind === 'cancelled') return MM.app.render();
    if (out.kind === 'error') return MM.app.notify(out.error, 'error');
    if (out.kind === 'conflict') { v.view = 'conflict'; v.conflict = out; return MM.app.render(); }
    if (out.kind === 'broken') {
      return showVersions(out.id, t('brokenTitle'), out.all.map(function (c) { return t('src_' + c.source) + ': ' + c.error; }).join('; '));
    }
    v.view = 'home';
    var notes = out.notes.map(function (n) {
      var parts = n.split(':'), key = 'note_' + parts[0];
      return t(key, { why: parts.slice(1).join(':') });
    });
    if (notes.length) MM.app.notify(notes.join(' '), 'info'); // read-only has its own banner
  }

  function showVersions(id, title, why) {
    return Promise.all([MM.idb.history(id), MM.idb.checkpoints(id)]).then(function (r) {
      v.items = r[0].map(function (e) { return { text: e.text, label: t('versionLabel', { rev: e.rev, time: when(e.savedAt) }) }; })
        .concat(r[1].map(function (c) { return { text: c.text, label: t('checkpointLabel', { name: c.name, time: when(c.savedAt) }) }; }));
      v.view = 'versions'; v.title = title; v.why = why || '';
      MM.app.render();
    });
  }

  var on = function (n, f) { MM.app.on(n, f); };
  on('home', function () { return start.refresh(); });
  on('resume', function (el) { return MM.load.resume(el.dataset.id).then(handle); });
  on('create', function () {
    var name = (document.getElementById('new-name').value || '').trim();
    if (!name) { MM.app.notify(t('nameNeeded'), 'warn'); return; }
    return MM.load.create(name).then(handle);
  });
  // Remove a tournament from this browser (old data): its full copy is downloaded first, so nothing is lost
  // (docs/saving.md); a tournament file in a folder is never touched.
  on('remove-ask', function (el) { v.confirmRemove = v.list[+el.dataset.i].id; MM.app.render(); });
  on('remove-cancel', function () { v.confirmRemove = null; MM.app.render(); });
  on('remove-t', function (el) {
    var e = v.list[+el.dataset.i];
    return MM.idb.getCurrent(e.id).then(function (cur) {
      if (!cur || !cur.text) throw new Error(t('removeNoCopy'));
      var rec = JSON.parse(cur.text), name = MM.persist.checkpointName(rec.state, rec.rev, 'removed', Date.now());
      MM.files.download(name, cur.text, 'application/json');
      return MM.idb.remove(e.id).then(function () {
        v.confirmRemove = null;
        MM.app.notify(t('removedT', { name: e.name || t('unnamed'), file: name }), 'info');
        return start.refresh();
      });
    });
  });
  on('open-file', function () { return MM.load.openFile().then(handle); });
  on('sample', function () { return MM.sample.create().then(handle); });
  on('choose', function (el) {
    var c = v.conflict;
    return MM.load.finish(c[el.dataset.which], c.ctx).then(handle);
  });
  on('versions', function (el) {
    var e = v.list[+el.dataset.i];
    return showVersions(e.id, t('versionsOf', { name: e.name }));
  });
  on('restore', function (el) { return MM.load.restore(v.items[+el.dataset.i].text).then(handle); });
  on('backup-folder', function () {
    return MM.load.backupFolder().then(function (files) {
      if (!files) return MM.app.render();
      v.items = files.map(function (f) { return { text: f.text, ok: f.ok, error: f.error, label: f.name + (f.ok ? ' (' + f.record.state.meta.name + ', rev ' + f.record.rev + ')' : '') }; });
      v.view = 'backups'; v.title = t('restoreBackup'); v.why = '';
      MM.app.render();
    });
  });
})();
