// ui/store-file.js: L2 tournament file + L3 backup folder via the File System Access API, with download / file-input fallbacks. Exports: MM.files.{supported, pickNew, pickOpen, read, write, permission, pickDir, writeInDir, listDir, download}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var TYPES = [{ description: 'McM tournament', accept: { 'application/json': ['.json'] } }];
  // Opening also accepts MacMahon 3.x XML save files (imported as a new tournament).
  var OPEN_TYPES = [{ description: 'McM or MacMahon tournament', accept: { 'application/json': ['.json'], 'text/xml': ['.xml'] } }];
  var supported = typeof window !== 'undefined' && 'showSaveFilePicker' in window && 'showDirectoryPicker' in window;

  // A cancelled picker rejects with AbortError: callers treat null as "user cancelled".
  var cancelled = function (e) { if (e && e.name === 'AbortError') return null; throw e; };

  function pickNew(suggestedName) {
    return window.showSaveFilePicker({ suggestedName: suggestedName, types: TYPES }).catch(cancelled);
  }

  /** @returns {Promise<?{handle:?FileSystemFileHandle, name:string, text:string}>} */
  function pickOpen() {
    if (typeof window.showOpenFilePicker === 'function') {
      return window.showOpenFilePicker({ types: OPEN_TYPES }).then(function (hs) {
        return read(hs[0]).then(function (text) { return { handle: hs[0], name: hs[0].name, text: text }; });
      }).catch(cancelled);
    }
    return new Promise(function (res, rej) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.json,.xml,application/json,text/xml'; inp.style.display = 'none';
      inp.id = 'mm-file-input'; // tests set files on it
      document.body.appendChild(inp);
      var done = function (v) { inp.remove(); res(v); };
      inp.addEventListener('cancel', function () { done(null); });
      inp.addEventListener('change', function () {
        var f = inp.files[0];
        if (!f) return done(null);
        f.text().then(function (text) { done({ handle: null, name: f.name, text: text }); }, function (e) { inp.remove(); rej(e); });
      });
      inp.click();
    });
  }

  function read(handle) { return handle.getFile().then(function (f) { return f.text(); }); }

  /** createWritable writes to a temp file that replaces the real one only on close(): a crash keeps the old file. */
  function write(handle, text) {
    return handle.createWritable().then(function (w) {
      return w.write(text).then(function () { return w.close(); }, function (e) { return w.abort().then(function () { throw e; }); });
    });
  }

  /** ask=true may show the browser prompt; it needs a user gesture (a click). */
  function permission(handle, ask) {
    var o = { mode: 'readwrite' };
    return handle.queryPermission(o).then(function (p) { return p === 'granted' || !ask ? p : handle.requestPermission(o); });
  }

  function pickDir() { return window.showDirectoryPicker({ mode: 'readwrite' }).catch(cancelled); }

  function writeInDir(dir, name, text) {
    return dir.getFileHandle(name, { create: true }).then(function (fh) { return write(fh, text); });
  }

  /** All *.mcm.json files in the folder, newest name first. */
  async function listDir(dir) {
    var out = [];
    for await (var entry of dir.values()) {
      if (entry.kind === 'file' && /\.mcm\.json$/.test(entry.name)) out.push({ name: entry.name, text: await read(entry) });
    }
    return out.sort(function (a, b) { return a.name < b.name ? 1 : -1; });
  }

  /** data: text, or bytes (Uint8Array, e.g. an ISO-8859-1 EGD file). */
  function download(name, data, type) {
    var url = URL.createObjectURL(new Blob([data], { type: type || 'application/json' }));
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  MM.files = { supported: supported, pickNew: pickNew, pickOpen: pickOpen, read: read, write: write, permission: permission, pickDir: pickDir, writeInDir: writeInDir, listDir: listDir, download: download };
})();
