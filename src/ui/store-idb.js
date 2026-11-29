// ui/store-idb.js: L1 browser copy in IndexedDB: current record + last 50 versions + checkpoints + file handles; EGD player list. Exports: MM.idb.{putEgd, getEgd, putCurrent, getCurrent, list, history, lineage, putCheckpoint, checkpoints, getHandles, setHandles, remove}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  // All file:// pages share one IndexedDB origin (saving.md), so the name must be app-specific.
  var DB = 'mcm-app', HISTORY = 50, dbp = null;

  function open() {
    if (!dbp) dbp = new Promise(function (res, rej) {
      // Version 2 adds the 'egd' store (player list). Upgrades only ADD stores: tournament data is never touched.
      var r = indexedDB.open(DB, 2);
      r.onupgradeneeded = function (ev) {
        var d = r.result;
        if (ev.oldVersion < 1) {
          d.createObjectStore('current', { keyPath: 'id' });
          d.createObjectStore('history', { keyPath: ['id', 'rev'] });
          d.createObjectStore('checkpoints', { keyPath: ['id', 'name'] });
          d.createObjectStore('handles');
        }
        if (ev.oldVersion < 2) d.createObjectStore('egd');
      };
      r.onsuccess = function () {
        var d = r.result;
        // A newer tab wants to upgrade: let it (this tab reopens on its next write).
        d.onversionchange = function () { d.close(); dbp = null; };
        res(d);
      };
      r.onerror = function () { dbp = null; rej(r.error); };
      r.onblocked = function () { rej(new Error('IndexedDB blocked by another tab')); };
    });
    return dbp;
  }

  /** Run fn(stores) in one transaction; resolves after commit (data is on disk) with fn's result. */
  function tx(names, mode, fn) {
    return open().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(names, mode), stores = {}, out;
        names.forEach(function (n) { stores[n] = t.objectStore(n); });
        Promise.resolve(fn(stores, function (v) { out = v; })).catch(function (e) { try { t.abort(); } catch (x) { /* already done */ } rej(e); });
        t.oncomplete = function () { res(out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('IndexedDB transaction aborted')); };
      });
    });
  }
  var req = function (r, cb) { r.onsuccess = function () { cb(r.result); }; };
  var range = function (id) { return IDBKeyRange.bound([id, -Infinity], [id, []]); };

  /** entry: {id, rev, hash, savedAt, name, round, text}. Writes current + history atomically, trims history. */
  function putCurrent(entry) {
    return tx(['current', 'history'], 'readwrite', function (s) {
      s.current.put(entry);
      s.history.put(entry);
      req(s.history.getAllKeys(range(entry.id)), function (keys) {
        for (var i = 0; i < keys.length - HISTORY; i++) s.history.delete(keys[i]);
      });
    });
  }
  function getCurrent(id) { return tx(['current'], 'readonly', function (s, done) { req(s.current.get(id), done); }); }
  function list() { return tx(['current'], 'readonly', function (s, done) { req(s.current.getAll(), done); }); }
  /** Newest first. */
  function history(id) {
    return tx(['history'], 'readonly', function (s, done) { req(s.history.getAll(range(id)), function (a) { done(a.reverse()); }); });
  }
  /** rev → hash of every version this browser saved: lets persist.pickNewest skip needless questions. */
  function lineage(id) {
    return history(id).then(function (h) { var m = {}; h.forEach(function (e) { m[e.rev] = e.hash; }); return m; });
  }
  /** cp: {id, name, rev, reason, savedAt, text}. Kept without limit (they are few). */
  function putCheckpoint(cp) { return tx(['checkpoints'], 'readwrite', function (s) { s.checkpoints.put(cp); }); }
  function checkpoints(id) {
    return tx(['checkpoints'], 'readonly', function (s, done) { req(s.checkpoints.getAll(range(id)), function (a) { done(a.reverse()); }); });
  }
  /** h: {file?: FileSystemFileHandle, dir?: FileSystemDirectoryHandle} */
  function getHandles(id) { return tx(['handles'], 'readonly', function (s, done) { req(s.handles.get(id), function (v) { done(v || {}); }); }); }
  function setHandles(id, h) { return tx(['handles'], 'readwrite', function (s) { s.handles.put(h, id); }); }
  function remove(id) {
    return tx(['current', 'history', 'checkpoints', 'handles'], 'readwrite', function (s) {
      s.current.delete(id); s.history.delete(range(id)); s.checkpoints.delete(range(id)); s.handles.delete(id);
    });
  }

  /** EGD player list: {date, count, text, loadedAt}. One record ('list'), replaced on update. */
  function putEgd(rec) { return tx(['egd'], 'readwrite', function (s) { s.egd.put(rec, 'list'); }); }
  function getEgd() { return tx(['egd'], 'readonly', function (s, done) { req(s.egd.get('list'), done); }); }

  MM.idb = { putEgd: putEgd, getEgd: getEgd, putCurrent: putCurrent, getCurrent: getCurrent, list: list, history: history, lineage: lineage, putCheckpoint: putCheckpoint, checkpoints: checkpoints, getHandles: getHandles, setHandles: setHandles, remove: remove };
})();
