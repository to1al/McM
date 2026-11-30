// tools/browser-test.js: headless Chrome+Edge test of the saving checklist (docs/saving.md) on dist/McM.html via file://. Run: node tools/browser-test.js [chrome|edge]. Native pickers are replaced by stubs / fakes.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { launch, exeFor, sleep } = require('./cdp');
require('./build').build();
['mm', 'model', 'actions', 'persist'].forEach(f => require('../src/core/' + f + '.js'));

const APP = 'file:///' + path.join(__dirname, '..', 'dist', 'McM.html').replace(/\\/g, '/');
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  PASS ' : '  FAIL ') + msg); if (!cond) failures++; };

// In-page helpers: cancel native pickers; optional fake folder (in memory) + in-memory handle store.
const STUBS = `
  window.showDirectoryPicker = () => Promise.reject(new DOMException('stub', 'AbortError'));
  window.showOpenFilePicker = undefined;
  window.fakeFile = n => { const f = { kind: 'file', name: n, text: '', perm: 'granted',
    getFile: async () => ({ text: async () => f.text }),
    createWritable: async () => { let b = ''; return { write: async t => { b += t; }, close: async () => { f.text = b; }, abort: async () => {} }; },
    queryPermission: async () => f.perm, requestPermission: async () => (f.perm = 'granted') }; return f; };
  window.fakeDir = n => { const d = { kind: 'directory', name: n, entries: {}, perm: 'granted',
    getFileHandle: async (k, o) => { if (!d.entries[k]) { if (!o || !o.create) throw new DOMException('nf', 'NotFoundError'); d.entries[k] = fakeFile(k); } return d.entries[k]; },
    getDirectoryHandle: async (k, o) => { if (!d.entries[k]) { if (!o || !o.create) throw new DOMException('nf', 'NotFoundError'); d.entries[k] = fakeDir(k); } return d.entries[k]; },
    values: async function* () { yield* Object.values(d.entries); },
    resolve: async h => Object.values(d.entries).includes(h) ? [h.name] : null,
    queryPermission: async () => d.perm, requestPermission: async () => (d.perm = 'granted') }; return d; };
  true`;
const FAKE_HANDLES = `(() => { const H = {}; MM.idb.setHandles = async (id, h) => { H[id] = h; }; MM.idb.getHandles = async id => H[id] || {}; return true; })()`;

async function create(p, name) {
  await p.waitFor(`!!document.getElementById('new-name')`);
  await p(`document.getElementById('new-name').value = ${JSON.stringify(name)}; document.querySelector('[data-action=create]').click(); true`);
  await p.waitFor(`MM.app.state && MM.app.state.meta.name === ${JSON.stringify(name)}`);
}
async function openFileVia(p, file) {
  await p.waitFor(`!!document.querySelector('[data-action=open-file]')`);
  await p(`document.querySelector('[data-action=open-file]').click(); true`);
  await p.waitFor(`!!document.getElementById('mm-file-input')`);
  await p.setFiles('#mm-file-input', [file]);
}
const idle = p => p.waitFor(`MM.save.status.writing === 0`);

async function run(name) {
  console.log(`\n=== ${name} ===`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mcm-bt-' + name + '-')), dl = path.join(tmp, 'downloads');
  const prof = path.join(tmp, 'profile'); fs.mkdirSync(dl);
  let b = await launch(name, prof, { downloads: dl });
  let p = await b.open(APP);
  await p(STUBS);
  await create(p, 'Club Cup');
  await p(`['Ann','Bob','Cid','Dan','Eve'].forEach(n => MM.app.do('addPlayer', { first: n, last: 'Test', rank: '1k' })); true`);
  await p(`MM.app.go('r1'); true`);
  await p.waitFor(`!!document.querySelector('[data-action=make-pairing]')`);
  await p(`document.querySelector('[data-action=make-pairing]').click(); true`);
  await p.waitFor(`!!document.querySelector('[data-action=result][data-board="1"][data-r="B"]')`);
  await idle(p);
  await p(`document.querySelector('[data-action=result][data-board="1"][data-r="B"]').click(); true`);
  await sleep(150);
  const revBefore = await p('MM.save.session().rev');
  console.log('#1 result entered, browser killed 150 ms later');
  await b.kill();
  b = await launch(name, prof, { downloads: dl });
  p = await b.open(APP);
  await p(STUBS);
  await p.waitFor(`!!document.querySelector('[data-action=resume]')`);
  await p(`document.querySelector('[data-action=resume]').click(); true`);
  await p.waitFor('!!MM.app.state');
  ok(await p('MM.app.state.rounds[0].pairs[0].result') === 'B', '#1 the result survived the kill (rev ' + await p('MM.save.session().rev') + ' / ' + revBefore + ')');

  console.log('#4 second tab');
  const p2 = await b.open(APP);
  await p2(STUBS);
  await p2.waitFor(`!!document.querySelector('[data-action=resume]')`);
  await p2(`document.querySelector('[data-action=resume]').click(); true`);
  await p2.waitFor('!!MM.app.state');
  ok(await p2('MM.app.readOnly') === true, '#4 second tab is read-only');
  ok(await p2(`MM.app.do('setMeta', { field: 'name', value: 'X' }).error`) === 'read-only', '#4 changes in the second tab are refused');
  ok(await p('MM.app.readOnly') === false, '#4 first tab still editable');
  const resume = async q => {
    await q(`MM.app.close(); true`);
    await q.waitFor(`!!document.querySelector('[data-action=resume]')`);
    await q(`document.querySelector('[data-action=resume]').click(); true`);
    await q.waitFor('!!MM.app.state');
  };
  await p(`MM.app.close(); true`); await sleep(300);
  await resume(p2);
  ok(await p2('MM.app.readOnly') === false, '#4 after the first tab closes it, the second tab can edit');
  await p2(`MM.app.close(); true`); await sleep(300);
  await resume(p);
  ok(await p('MM.app.readOnly') === false, '#4 Close then Continue in the same tab is editable');

  console.log('#7 forced invalid state');
  const rev7 = await p('MM.save.session().rev');
  await p(`(() => { const s = JSON.parse(JSON.stringify(MM.app.state)); s.players.push({ id: 'p1' }); return MM.debug.forceState(s); })()`);
  await idle(p);
  ok(/invalid state/.test(await p('MM.save.status.error') || ''), '#7 save refused with an error: ' + await p('MM.save.status.error'));
  ok(await p(`MM.idb.getCurrent(MM.app.state.id).then(e => e.rev)`) === rev7, '#7 browser copy still at last good rev ' + rev7);
  ok(await p(`document.querySelector('.banner.error') !== null`), '#7 red banner shown');

  console.log('#8 old-schema file');
  const s0 = MM.model.newTournament('old-1', { name: 'x' }); s0.schema = 0; s0.meta.title = 'Old Cup'; delete s0.meta.name;
  const oldFile = path.join(tmp, 'old.mcm.json');
  fs.writeFileSync(oldFile, JSON.stringify({ app: 'McM', schema: 0, id: 'old-1', rev: 3, savedAt: '2026-01-01T00:00:00Z', hash: MM.persist.hash(JSON.stringify(s0)), state: s0 }));
  await p(`MM.app.close(); true`);
  await openFileVia(p, oldFile);
  await p.waitFor(`MM.app.state && MM.app.state.id === 'old-1'`);
  await idle(p);
  ok(await p('MM.app.state.meta.name') === 'Old Cup' && await p('MM.app.state.schema') === await p('MM.model.SCHEMA'), '#8 migrated to the current schema');
  ok(await p(`MM.idb.checkpoints('old-1').then(c => c.some(x => /before-upgrade-from-0/.test(x.name) && JSON.parse(x.text).schema === 0))`), '#8 original kept as a checkpoint before upgrading');

  console.log('#3 damaged file (open)');
  const cps = fs.readdirSync(dl).filter(f => /club-cup.*pairing-r1/.test(f));
  ok(cps.length === 1, 'L3 checkpoint downloaded (no folder): ' + cps.join(', '));
  const bad = path.join(tmp, 'bad.mcm.json');
  fs.writeFileSync(bad, fs.readFileSync(path.join(dl, cps[0]), 'utf8').replace('"Ann"', '"Anna"'));
  await p(`MM.app.close(); true`);
  await openFileVia(p, bad);
  await p.waitFor(`!!document.querySelector('.banner.error')`);
  ok(/check sum/.test(await p(`document.querySelector('.banner.error').textContent`)), '#3 damaged file detected: ' + await p(`document.querySelector('.banner.error').textContent.slice(0, 80)`));
  await b.close();

  console.log('#2 cleared browser data → open the backup file');
  b = await launch(name, path.join(tmp, 'profile-clean'), { downloads: dl });
  p = await b.open(APP);
  await p(STUBS);
  await openFileVia(p, path.join(dl, cps[0]));
  await p.waitFor('!!MM.app.state');
  ok(await p('MM.app.state.players.length') === 5 && await p('MM.app.state.rounds.length') === 1, '#2 players and round 1 restored from the file in a clean browser');

  console.log('MacMahon XML import + handicap settings');
  await p(`MM.app.close(); true`);
  await openFileVia(p, path.join(__dirname, '..', 'tests', 'fixtures', 'macmahon39-sample.xml'));
  await p.waitFor(`MM.app.state && MM.app.state.meta.name === 'Test MacMahon Tournament'`);
  ok(await p('MM.app.state.players.length') === 4 && await p('MM.app.state.rounds.length') === 2, 'MacMahon XML opens as a new tournament (4 players, 2 rounds)');
  ok(/Imported from/.test(await p(`(document.querySelector('.banner.info') || {}).textContent || ''`)), 'import is announced');
  await p(`MM.app.go('setup'); true`);
  await p.waitFor(`!!document.getElementById('f-hc-mode')`);
  await p(`const e = document.getElementById('f-hc-mode'); e.value = 'minus2'; e.dispatchEvent(new Event('change', { bubbles: true })); true`);
  await p.waitFor(`!!document.getElementById('f-hc-limit')`);
  ok(JSON.stringify(await p('MM.app.state.settings.handicap')) === JSON.stringify({ on: true, reduction: 2, limit: 9, below: '', by: 'mms' }), 'handicap −2 set from Setup');

  console.log('M5 registration: EGD list, type-ahead, registration import');
  await p(`MM.app.go('players'); true`);
  await p.waitFor(`!!document.querySelector('[data-action=egd-load]')`);
  await p(`document.querySelector('[data-action=egd-load]').click(); true`);
  await p.waitFor(`!!document.getElementById('mm-egd-input')`);
  await p.setFiles('#mm-egd-input', [path.join(__dirname, '..', 'tests', 'fixtures', 'egd-list-sample.html')]);
  await p.waitFor(`MM.egd.info() && MM.egd.info().count === 33`);
  ok(true, 'EGD list (.html) loaded and stored');
  const before = await p('MM.app.state.players.length');
  await p.waitFor(`!!document.getElementById('egd-search')`);
  await p(`(() => { const b = document.getElementById('egd-search'); b.focus(); b.value = 'kubes mat'; b.dispatchEvent(new Event('input', { bubbles: true }));
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })(); true`);
  await p.waitFor(`MM.app.state.players.length === ${before + 1}`);
  ok(await p(`MM.app.state.players[MM.app.state.players.length - 1].egd`) === '29125479', 'type-ahead + Enter adds the EGD player with PIN');
  await p(`document.querySelector('[data-action=reg-import]').click(); true`);
  await p.waitFor(`!!document.getElementById('mm-reg-input')`);
  await p.setFiles('#mm-reg-input', [path.join(__dirname, '..', 'tests', 'fixtures', 'registration-sample.reg.html')]);
  await p.waitFor(`MM.regImport.active()`);
  await p.waitFor(`!!document.querySelector('[data-action=reg-add]')`);
  const taking = await p(`document.querySelectorAll('[data-action=reg-take]:checked').length`);
  ok(taking === 20, 'review: 20 of 22 rows ticked (N.N. and the already-added Kubeš are not): ' + taking);
  await p(`document.querySelector('[data-action=reg-add]').click(); true`);
  await p.waitFor(`MM.app.state.players.length === ${before + 21}`);
  ok(true, 'registration import adds the ticked players in one step');
  await p(`MM.app.undo(); true`);
  await p.waitFor(`MM.app.state.players.length === ${before + 1}`);
  ok(true, 'one Undo removes the whole import');

  console.log('L2 file logic (fake folder)');
  await p(FAKE_HANDLES);
  await p(`MM.app.close(); window.dir = fakeDir('USB'); window.showDirectoryPicker = async () => dir; true`);
  await create(p, 'Fake Cup');
  await idle(p);
  await p(`MM.app.do('addPlayer', { first: 'Zed' }); true`);
  await sleep(1300); await idle(p);
  const fileRev = await p(`JSON.parse(dir.entries['fake-cup.mcm.json'].text).rev`);
  ok(fileRev === await p('MM.save.session().rev'), 'file written within ~1 s, at the current rev ' + fileRev);
  await p(`MM.app.do('addPlayer', { first: 'Yan' }); MM.app.do('addRound', { pairs: [['p1', 'p2']] }); true`);
  await sleep(1300); await idle(p);
  ok(await p(`Object.keys(dir.entries.backups.entries).some(n => /pairing-r1/.test(n))`), 'checkpoint written to <folder>/backups');
  const id = await p('MM.app.state.id');
  await p(`dir.perm = 'prompt'; MM.app.close(); true`);
  await p(`MM.load.resume(${JSON.stringify(id)}).then(o => window.out = o)`);
  ok(await p(`dir.perm`) === 'granted' && await p(`MM.save.status.file`) === 'ok', '#6 Continue asks permission once and reconnects');
  console.log('#3 damaged file (continue)');
  await p(`MM.app.close(); dir.entries['fake-cup.mcm.json'].text = '{"app":"McM", broken'; true`);
  await p(`MM.load.resume(${JSON.stringify(id)}).then(o => window.out = o)`);
  ok(await p(`out.kind === 'opened' && out.notes.some(n => /^fileDamaged/.test(n))`), '#3 damaged file reported, browser copy used');
  await idle(p);
  ok(await p(`MM.persist.parse(dir.entries['fake-cup.mcm.json'].text).ok`), '#3 file rewritten from the good copy');
  console.log('conflict (file edited elsewhere)');
  await p(`(() => { MM.app.close(); const r = MM.persist.parse(dir.entries['fake-cup.mcm.json'].text).record;
    const s = MM.actions.apply(r.state, 'addPlayer', { first: 'Other PC' });
    dir.entries['fake-cup.mcm.json'].text = MM.persist.toText(MM.persist.makeRecord(s, r.rev + 5, Date.now())); return true; })()`);
  await p(`MM.load.resume(${JSON.stringify(id)}).then(o => window.out = o)`);
  ok(await p(`out.kind === 'conflict' && out.newer.source === 'file'`), 'newer file from another PC → user is asked: ' + await p(`JSON.stringify({k: out.kind, n: out.notes, rev: MM.save.session() && MM.save.session().rev, f: JSON.parse(dir.entries['fake-cup.mcm.json'].text).rev})`));
  await p(`MM.load.finish(out.newer, out.ctx)`);
  ok(await p(`MM.app.state.players.some(p => p.first === 'Other PC')`), 'choosing the file opens its content');

  console.log('#9 remove an old tournament from the browser');
  const rmRev = await p('MM.save.session().rev');
  await idle(p);
  await p(`MM.app.close(); true`);
  await p.waitFor(`!!document.querySelector('[data-action=remove-ask]')`);
  const rmI = await p(`MM.start && [...document.querySelectorAll('[data-action=resume]')].findIndex(b => b.dataset.id === ${JSON.stringify(id)})`);
  await p(`document.querySelectorAll('[data-action=remove-ask]')[${rmI}].click(); true`);
  await p.waitFor(`!!document.querySelector('[data-action=remove-t]')`);
  const fileBefore = await p(`dir.entries['fake-cup.mcm.json'].text`);
  await p(`document.querySelector('[data-action=remove-t]').click(); true`);
  await p.waitFor(`MM.idb.list().then(l => !l.some(e => e.id === ${JSON.stringify(id)}))`, 5000);
  let backup = null;
  for (let i = 0; i < 50 && !backup; i++) { backup = fs.readdirSync(dl).find(f => /^fake-cup-.*-removed\.mcm\.json$/.test(f)); if (!backup) await sleep(100); }
  const parsedBackup = backup ? await p(`MM.persist.parse(${JSON.stringify(fs.readFileSync(path.join(dl, backup), 'utf8'))})`) : null;
  ok(!!parsedBackup && parsedBackup.ok && parsedBackup.record.state.id === id && parsedBackup.record.rev === rmRev, '#9 backup downloaded first (' + backup + '), complete and valid, at rev ' + rmRev);
  ok(await p(`MM.idb.list().then(l => !l.some(e => e.id === ${JSON.stringify(id)}))`) && await p(`dir.entries['fake-cup.mcm.json'].text`) === fileBefore, '#9 removed from the browser; the tournament file is untouched');
  await b.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : ['chrome', 'edge'].filter(exeFor);
  for (const n of names) await run(n);
  console.log(`\nbrowser-test: ${failures ? failures + ' FAILED' : 'all passed'}`);
  process.exitCode = failures ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
