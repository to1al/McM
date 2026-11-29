// ui/save.js: saving orchestration (docs/saving.md): every change → browser copy now, file ≤1 s later, checkpoints; status; tab lock. Exports: MM.save.{init, begin, changed, flush, checkpointNow, checkpointText, connectFolder, connectFolderWith, reconnect, lock, unlock, status, session, onStatus}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var P = function () { return MM.persist; };
  var FILE_DELAY = 800;

  // session: what is open now. rev = last saved revision; text = that record as written.
  var session = null, chain = Promise.resolve(), fileTimer = null, releaseLock = null, heldId = null;
  var status = { browser: null, file: 'none', fileAt: null, backup: 'none', error: null, writing: 0 };
  var save = MM.save = { status: status, onStatus: function () {} };
  save.session = function () { return session; };

  function emit() { save.onStatus(status); }
  // Writes run one after another, in order, so an older save can never overwrite a newer one.
  function queue(fn) {
    status.writing++; emit();
    var p = chain.then(fn);
    chain = p.catch(function () {}).then(function () { status.writing--; emit(); });
    return p;
  }

  save.init = function () {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') save.flush(); });
    window.addEventListener('pagehide', function () { save.flush(); });
  };

  /**
   * Start a session for a loaded or new tournament. rec = parsed record; h = {dir?, file?} handles;
   * o.fileState = 'ok' | 'needs-permission'; o.fileRev = rev already in the file (null = file must be written).
   */
  save.begin = function (rec, h, o) {
    o = o || {};
    clearTimeout(fileTimer);
    session = { id: rec.id, rev: rec.rev, text: P().toText(rec), state: rec.state, dir: h.dir || null, file: h.file || null, fileRev: o.fileRev == null ? null : o.fileRev, sample: !!h.sample };
    status.file = session.file ? (o.fileState || 'ok') : 'none';
    status.backup = session.dir && status.file === 'ok' ? 'ok' : 'none';
    status.error = null; status.browser = Date.parse(rec.savedAt) || null;
    status.fileAt = session.fileRev === rec.rev ? status.browser : null;
    emit();
  };

  function entryOf(rec, text) {
    return { id: rec.id, rev: rec.rev, hash: rec.hash, savedAt: rec.savedAt, name: rec.state.meta.name, round: rec.state.rounds.length, text: text };
  }

  /** Called by MM.app.do after every change. cp = MM.actions.checkpoint(...) or null. Never throws. */
  save.changed = function (state, cp) {
    if (!session) return Promise.resolve();
    var prevText = session.text, prevRev = session.rev, rec;
    try { rec = P().makeRecord(state, session.rev + 1, Date.now()); }
    catch (e) { status.error = e.message; emit(); return Promise.resolve(); } // last good copy stays
    var text = P().toText(rec);
    session.rev = rec.rev; session.text = text; session.state = state; status.error = null;
    if (cp && cp.when === 'before') writeCheckpoint(prevText, prevRev, cp.reason, JSON.parse(prevText).state);
    var p = queue(function () {
      return MM.idb.putCurrent(entryOf(rec, text)).then(function () { status.browser = Date.now(); },
        function (e) { status.browser = null; status.error = 'Browser copy failed: ' + e.message; });
    });
    scheduleFile();
    if (cp && cp.when === 'after') writeCheckpoint(text, rec.rev, cp.reason, state);
    return p;
  };

  function scheduleFile() {
    clearTimeout(fileTimer);
    if (session.file && status.file !== 'needs-permission') fileTimer = setTimeout(save.flush, FILE_DELAY);
  }

  /** Write the tournament file now if it is behind. Returns a promise. */
  save.flush = function () {
    clearTimeout(fileTimer);
    if (!session || !session.file || session.fileRev === session.rev || status.file === 'needs-permission') return Promise.resolve();
    var s = session, rev = s.rev, text = s.text;
    return queue(function () {
      return MM.files.write(s.file, text).then(function () {
        if (s.fileRev == null || rev > s.fileRev) s.fileRev = rev;
        status.file = 'ok'; status.fileAt = Date.now();
      }, function (e) {
        status.file = e && e.name === 'NotAllowedError' ? 'needs-permission' : 'error';
        status.fileError = e && e.message;
      });
    });
  };

  /** L3: always kept in the browser; also a file in <folder>/backups, or a download if there is no folder. */
  function writeCheckpoint(text, rev, reason, state) {
    var s = session, name = P().checkpointName(state, rev, reason, Date.now());
    return queue(function () {
      var idb = MM.idb.putCheckpoint({ id: s.id, name: name, rev: rev, reason: reason, savedAt: new Date().toISOString(), text: text });
      var out;
      if (s.dir && status.backup === 'ok') {
        out = s.dir.getDirectoryHandle('backups', { create: true })
          .then(function (b) { return MM.files.writeInDir(b, name, text); })
          .then(function () { status.backupAt = Date.now(); }, function () { status.backup = 'error'; });
      } else { if (!s.sample) MM.files.download(name, text); out = Promise.resolve(); } // sample: browser copy only
      return Promise.all([idb, out]);
    });
  }
  /** Back up a given text (e.g. an old-format original before upgrading it). */
  save.checkpointText = function (text, rec, reason) { return writeCheckpoint(text, rec.rev, reason, rec.state); };
  save.checkpointNow = function (reason) {
    if (!session) return Promise.resolve();
    return writeCheckpoint(session.text, session.rev, reason, session.state);
  };

  /** User picks a folder: tournament file + backups/ go there. Needs a click. */
  save.connectFolder = function () { return MM.files.pickDir().then(save.connectFolderWith); };
  save.connectFolderWith = function (dir) {
    return Promise.resolve(dir).then(function (dir) {
      if (!dir) return false;
      var base = P().slug(session.state.meta.name);
      return freeName(dir, base, 0).then(function (file) {
        session.dir = dir; session.file = file; session.fileRev = null;
        status.file = 'ok'; status.backup = 'ok'; emit();
        return MM.idb.setHandles(session.id, { dir: dir, file: file }).then(save.flush).then(function () { return true; });
      });
    });
  };
  // Don't overwrite another tournament's file in the same folder.
  function freeName(dir, base, n) {
    var name = base + (n ? '-' + (n + 1) : '') + '.mcm.json';
    return dir.getFileHandle(name).then(function (fh) {
      return MM.files.read(fh).then(function (t) {
        var r = P().parse(t);
        return r.ok && r.record.id === session.id ? fh : freeName(dir, base, n + 1);
      });
    }, function () { return dir.getFileHandle(name, { create: true }); });
  }

  /** Re-grant permission after a restart (the click is the user gesture). */
  save.reconnect = function () {
    var h = session && (session.dir || session.file);
    if (!h) return Promise.resolve(false);
    return MM.files.permission(h, true).then(function (p) {
      var ok = p === 'granted';
      status.file = ok ? 'ok' : 'needs-permission';
      if (session.dir) status.backup = ok ? 'ok' : 'none';
      emit();
      if (ok) { session.fileRev = null; return save.flush().then(function () { return true; }); }
      return false;
    });
  };

  /** One editing tab per tournament (Web Locks; released automatically if the tab dies). → true if we hold it. */
  save.lock = function (id) {
    if (heldId === id) return Promise.resolve(true);
    save.unlock();
    if (!navigator.locks) return Promise.resolve(true);
    var attempt = function (left) {
      return new Promise(function (res) {
        navigator.locks.request('mcm-tournament-' + id, { ifAvailable: true }, function (lock) {
          if (!lock) { res(false); return null; }
          heldId = id; res(true);
          return new Promise(function (release) { releaseLock = release; });
        });
      }).then(function (got) {
        // A lock this tab just released is freed asynchronously: retry briefly before giving up.
        return got || !left ? got : new Promise(function (r) { setTimeout(r, 150); }).then(function () { return attempt(left - 1); });
      });
    };
    return attempt(3);
  };
  /** Release the tab lock (on Close), so another tab may edit the tournament. */
  save.unlock = function () {
    if (releaseLock) releaseLock();
    releaseLock = null; heldId = null;
  };
})();
