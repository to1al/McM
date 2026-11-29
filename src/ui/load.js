// ui/load.js: open a tournament: gather copies (browser, file), pick newest, migrate, start the save session; new / open file / restore. Exports: MM.load.{create, resume, openFile, openText, finish, restore, backupFolder}.
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};
  var P = function () { return MM.persist; };
  var load = MM.load = {};

  /**
   * Outcomes (handled by ui/start.js):
   *  {kind:'opened', notes:[…]}                         tournament is open (notes = things to tell the user)
   *  {kind:'conflict', newer, older, ctx}               ask the user, then call load.finish(choice, ctx)
   *  {kind:'broken', id, all}                           no usable copy: offer restore
   *  {kind:'cancelled'} / {kind:'error', error}
   */

  /** opts.noFolder: don't ask for a folder; opts.sample: a try-out tournament (backups stay in the browser). */
  load.create = function (name, opts) {
    opts = opts || {};
    var id = newId();
    var rec = P().makeRecord(MM.model.newTournament(id, { name: name }), 1, Date.now());
    var h = opts.sample ? { sample: true } : {};
    // The click that created it is the gesture the folder picker needs; cancelling still creates.
    var pick = MM.files.supported && !opts.noFolder ? MM.files.pickDir().catch(function () { return null; }) : Promise.resolve(null);
    return pick.then(function (dir) {
      var saveH = h.sample ? MM.idb.setHandles(id, h) : Promise.resolve();
      return saveH.then(function () { return start(rec, h, {}, []); }).then(function (out) { return dir ? MM.save.connectFolderWith(dir).then(function () { return out; }) : out; });
    });
  };

  function entry(rec) {
    var text = P().toText(rec);
    return { id: rec.id, rev: rec.rev, hash: rec.hash, savedAt: rec.savedAt, name: rec.state.meta.name, round: rec.state.rounds.length, text: text };
  }

  /**
   * A MacMahon 3.x XML save becomes a NEW tournament (new id; the XML file itself is never written).
   * No folder is asked here (the file picker used up the click); the status offers it.
   */
  load.importMacMahon = async function (text, name) {
    var r;
    try { r = MM.importMacMahon.parse(text, newId()); } catch (e) { return { kind: 'error', error: (name ? name + ': ' : '') + e.message }; }
    var rec = P().makeRecord(r.state, 1, Date.now());
    var notes = ['imported:' + (name || 'MacMahon')].concat(r.warnings.map(function (w) { return 'importWarning:' + w; }));
    return start(rec, {}, {}, notes);
  };
  function newId() { return (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(36).slice(2); }

  /** "Continue <tournament>": browser copy + its file (asking permission: the click is the gesture). */
  load.resume = async function (id) {
    var cur = await MM.idb.getCurrent(id), h = await MM.idb.getHandles(id), notes = [];
    var copies = cur ? [{ source: 'browser', text: cur.text }] : [];
    var fileState = 'ok';
    if (h.file) {
      var perm = await MM.files.permission(h.dir || h.file, true).catch(function () { return 'denied'; });
      if (perm !== 'granted') { fileState = 'needs-permission'; notes.push('fileNotConnected'); }
      else {
        try { copies.push({ source: 'file', text: await MM.files.read(h.file) }); }
        catch (e) { notes.push('fileMissing'); }
      }
    }
    return decide(copies, await MM.idb.lineage(id), { id: id, h: h, fileState: fileState, notes: notes });
  };

  /** "Open tournament file". */
  load.openFile = async function () {
    var f = await MM.files.pickOpen();
    if (!f) return { kind: 'cancelled' };
    return load.openText(f.text, f.handle, f.name);
  };
  load.openText = async function (text, handle, name) {
    if (MM.importMacMahon.isFormat(text)) return load.importMacMahon(text, name);
    var r = P().parse(text);
    if (!r.ok) return { kind: 'error', error: (name ? name + ': ' : '') + r.error };
    var id = r.record.id, cur = await MM.idb.getCurrent(id), old = await MM.idb.getHandles(id);
    var h = { file: handle || null, dir: null };
    // Keep the known folder if the opened file is the one inside it.
    if (handle && old.dir) { try { if (await old.dir.resolve(handle)) h.dir = old.dir; } catch (e) { /* not inside */ } }
    if (handle) await MM.idb.setHandles(id, h);
    var copies = [{ source: 'file', text: text }];
    if (cur) copies.push({ source: 'browser', text: cur.text });
    return decide(copies, await MM.idb.lineage(id), { id: id, h: handle ? h : {}, fileState: 'ok', notes: handle ? [] : ['fileNotLinked'] });
  };

  function decide(copies, lineage, ctx) {
    var res = P().pickNewest(copies, lineage);
    ctx.all = res.all;
    res.all.forEach(function (c) { if (!c.ok) ctx.notes.push(c.source + 'Damaged:' + c.error); });
    if (!res.best) return { kind: 'broken', id: ctx.id, all: res.all };
    if (res.conflict) return { kind: 'conflict', newer: res.conflict.newer, older: res.conflict.older, ctx: ctx };
    return load.finish(res.best, ctx);
  }

  /** Open the chosen copy, then bring the other copies up to date. */
  load.finish = async function (chosen, ctx) {
    var rec = chosen.record, file = ctx.all.find(function (c) { return c.source === 'file'; });
    var fileRev = file && file.ok && file.record.rev === rec.rev && file.record.hash === rec.hash ? rec.rev : null;
    return start(rec, ctx.h, { fileState: ctx.fileState, fileRev: fileRev }, ctx.notes, chosen, ctx.all);
  };

  async function start(rec, h, o, notes, chosen, all) {
    var writable = await MM.save.lock(rec.id);
    MM.save.begin(rec, h, o);
    if (writable) {
      var browser = (all || []).find(function (c) { return c.source === 'browser'; });
      if (chosen && chosen.migratedFrom != null) {
        // Back up the old-format original first, then save the upgraded state as a new revision.
        var orig = (all || []).find(function (c) { return c.source === chosen.source; });
        await MM.save.checkpointText(orig.text, rec, 'before-upgrade-from-' + chosen.migratedFrom);
        await MM.save.changed(rec.state, null);
        notes.push('migrated');
      } else if (!browser || !browser.ok || browser.record.rev !== rec.rev || browser.record.hash !== rec.hash) {
        await MM.idb.putCurrent(entry(rec));
      }
      MM.save.flush();
    }
    MM.app.open(rec.state, !writable);
    return { kind: 'opened', notes: notes, readOnly: !writable };
  }

  /** Make an older version (history / checkpoint / backup file) current, as a new revision. */
  load.restore = async function (text) {
    var r = P().parse(text);
    if (!r.ok) return { kind: 'error', error: r.error };
    var id = r.record.id, cur = await MM.idb.getCurrent(id), h = await MM.idb.getHandles(id);
    var curRec = cur && P().parse(cur.text);
    var base = curRec && curRec.ok ? curRec.record : r.record;
    if (h.file && await MM.files.permission(h.dir || h.file, true).catch(function () { return 'denied'; }) !== 'granted') h = {};
    var out = await start(base, h, {}, [], null, []);
    if (out.readOnly) return out;
    if (curRec && curRec.ok) await MM.save.checkpointNow('before-restore');
    await MM.save.changed(r.record.state, null);
    MM.app.open(r.record.state, false);
    out.notes.push('restored');
    return out;
  };

  /** "Restore from backup": pick a folder, list its .mcm.json files (also searches backups/). */
  load.backupFolder = async function () {
    var dir = await MM.files.pickDir();
    if (!dir) return null;
    var files = await MM.files.listDir(dir);
    try { files = files.concat(await MM.files.listDir(await dir.getDirectoryHandle('backups'))); } catch (e) { /* none */ }
    return files.map(function (f) { var r = P().parse(f.text); return { name: f.name, text: f.text, ok: r.ok, error: r.error, record: r.record }; });
  };
})();
