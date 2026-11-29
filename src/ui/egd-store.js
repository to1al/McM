// ui/egd-store.js: the EGD player list in the browser: load from allworld_lp.zip / .html (file picker), keep in IndexedDB, search index in memory. Exports: MM.egd.{info, index, ready, pickAndLoad, loadBytes, pickFile}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var ix = null, meta = null, loading = null;

  /** {date, count, loadedAt} of the stored list, or null (call ready() first). */
  function info() { return meta; }
  /** The search index (MM.egdList.index), or null if no list is loaded. */
  function index() { return ix; }

  /** Load the stored list from IndexedDB once (parsing ~56k rows takes a moment). */
  function ready() {
    if (!loading) {
      loading = MM.idb.getEgd().then(function (rec) {
        if (!rec) return null;
        ix = MM.egdList.index(MM.egdList.parse(rec.text));
        meta = { date: rec.date, count: rec.count, loadedAt: rec.loadedAt };
        return meta;
      }).catch(function (e) { loading = null; throw e; });
    }
    return loading;
  }

  /** A file picker for any type (input element; works on file:// everywhere). → File or null. */
  function pickFile(accept, id) {
    return new Promise(function (res) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept; inp.style.display = 'none'; inp.id = id;
      document.body.appendChild(inp);
      var done = function (v) { inp.remove(); res(v); };
      inp.addEventListener('cancel', function () { done(null); });
      inp.addEventListener('change', function () { done(inp.files[0] || null); });
      inp.click();
    });
  }

  function decode(bytes) { return new TextDecoder('utf-8').decode(bytes); } // the EGD list is UTF-8

  /** .zip (allworld_lp.zip) or the .html itself → text. */
  async function toText(bytes) {
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return decode(bytes); // not "PK": plain html
    var e = MM.zip.entries(bytes).find(function (x) { return /\.html?$/i.test(x.name); });
    if (!e) throw new Error('the zip has no .html player list inside');
    if (e.method === 0) return decode(e.data);
    if (e.method !== 8) throw new Error('unsupported zip compression (' + e.method + ')');
    return decode(await inflate(e.data, e.size));
  }

  function inflateOnce(data) {
    var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }
  /**
   * EGD's allworld_lp.zip has a few stray bytes after the end of the deflate data (6 on 2026-11-28).
   * zlib ignores them; Chrome's DecompressionStream rejects the whole stream ("Junk found after end").
   * So on failure, retry with 1..64 bytes cut off the end, and accept only a result of the exact size from the zip.
   */
  async function inflate(data, size) {
    for (var cut = 0; cut <= 64 && cut < data.length; cut++) {
      try {
        var out = await inflateOnce(cut ? data.subarray(0, data.length - cut) : data);
        if (out.length === size) return out;
      } catch (err) { /* junk or truncated: try the next cut */ }
    }
    throw new Error('could not unpack the zip in this browser: unzip it and choose allworld_lp.html instead');
  }

  /** Parse + store + index. Returns the new info. Replaces any older list. */
  async function loadBytes(bytes) {
    var text = await toText(bytes), list = MM.egdList.parse(text);
    var rec = { date: list.date, count: list.players.length, text: text, loadedAt: new Date().toISOString() };
    await MM.idb.putEgd(rec);
    ix = MM.egdList.index(list);
    meta = { date: rec.date, count: rec.count, loadedAt: rec.loadedAt };
    loading = Promise.resolve(meta);
    return meta;
  }

  async function pickAndLoad() {
    var f = await pickFile('.zip,.html,.htm', 'mm-egd-input');
    if (!f) return null;
    return loadBytes(new Uint8Array(await f.arrayBuffer()));
  }

  MM.egd = { info: info, index: index, ready: ready, pickAndLoad: pickAndLoad, loadBytes: loadBytes, pickFile: pickFile };
})();
