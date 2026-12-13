// tools/e2e-test.js: headless Chrome + Edge: a whole 5-round tournament through the real UI (pairing button, quick entry, forfeits, drag-and-drop swap, lock & re-pair, unwanted pair, standings). Run: node tools/e2e-test.js [chrome|edge].
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { launch, exeFor, sleep } = require('./cdp');
require('./build').build();

const APP = 'file:///' + path.join(__dirname, '..', 'dist', 'McM.html').replace(/\\/g, '/');
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  PASS ' : '  FAIL ') + msg); if (!cond) failures++; };
const ROUNDS = 5;

// Page helpers (run inside the page).
const HELPERS = `
  window.$ = q => document.querySelector(q);
  window.settle = () => new Promise(r => setTimeout(r, 30));
  window.quick = async text => { const el = $('#quick'); el.value = text; el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await settle(); };
  window.drag = async (fromId, toId) => {
    const a = $('[data-drag="' + fromId + '"]'), b = $('[data-drop][data-id="' + toId + '"]'), dt = new DataTransfer();
    a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    b.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    b.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    a.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    await settle();
  };
  window.print = () => { window.printed = (window.printed || 0) + 1; }; // no dialog in headless tests
  window.lastRound = () => MM.app.state.rounds[MM.app.state.rounds.length - 1];
  window.rematches = () => { const seen = new Set(); let n = 0;
    MM.app.state.rounds.forEach(r => r.pairs.forEach(g => { const k = [g.black, g.white].sort().join('|'); if (seen.has(k)) n++; seen.add(k); })); return n; };
  true`;

async function run(name) {
  console.log(`\n=== ${name} ===`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mcm-e2e-' + name + '-'));
  const b = await launch(name, path.join(tmp, 'profile'), { downloads: tmp });
  const p = await b.open(APP);
  // Wait for the start screen before injecting the helpers (injected too early, they can be lost: flaky start).
  await p.waitFor(`!!document.querySelector('[data-action=sample]')`, 20000);
  await p(HELPERS);
  await p(`$('[data-action=sample]').click(); true`);
  await p.waitFor(`MM.app.state && MM.app.state.players.length === 13`);
  await p(`MM.app.do('setMeta', { field: 'rounds', value: ${ROUNDS} }); true`);

  // Unwanted pair through the Players card: the two strongest players (they would otherwise meet).
  await p(`MM.app.go('players'); true`); await sleep(100);
  const [a, c] = await p(`(() => { const s = MM.app.state, sc = MM.scoring.scores(s); return s.players.slice().sort((x, y) => sc[y.id].mms2 - sc[x.id].mms2).slice(0, 2).map(x => x.id); })()`);
  await p(`$('#avoid-a').value = '${a}'; $('#avoid-b').value = '${c}'; $('[data-action=avoid-add]').click(); settle().then(() => true)`);
  ok(await p(`MM.app.state.settings.avoid.length === 1`), 'unwanted pair added from the Players screen');
  await p(`$('[data-action=print-doc][data-kind=players]').click(); settle().then(() => true)`);
  ok(await p(`document.querySelectorAll('#print-area tbody tr').length === 13`), 'Players screen: printable player list (13 rows)');
  // Start adjustment: number box, then the slider (shown on narrow screens); reset to 0 so the rest of the run is unchanged.
  const adj = (sel, v) => p(`(() => { const e = $('${sel}'); e.value = '${v}'; e.dispatchEvent(new Event('change', { bubbles: true })); return settle().then(() => true); })()`);
  const id0 = await p(`MM.app.state.players[0].id`), start0 = await p(`MM.scoring.scores(MM.app.state)['${id0}'].mms2`);
  await adj(`#e-${id0}-adj`, '+2');
  ok(await p(`MM.app.state.players[0].mmsAdjust === 2 && MM.scoring.scores(MM.app.state)['${id0}'].mms2 === ${start0} + 4`), 'Players screen: start adjustment +2 raises the starting score by 2');
  await adj(`[data-action=edit-adjust][type=range][data-id=${id0}]`, '-1');
  ok(await p(`MM.app.state.players[0].mmsAdjust === -1`), 'Players screen: start adjustment slider sets -1');
  await adj(`#e-${id0}-adj`, '');
  ok(await p(`MM.app.state.players[0].mmsAdjust === 0`), 'Players screen: empty start adjustment = 0');
  await p(`window.printed = 0; true`);

  for (let k = 1; k <= ROUNDS; k++) {
    await p(`MM.app.go('r${k}'); true`);
    await p.waitFor(`!!$('[data-action=make-pairing]')`);
    await p(`$('[data-action=make-pairing]').click(); true`);
    await p.waitFor(`MM.app.state.rounds.length === ${k} && !!$('#quick')`);
    if (k === 1) {
      for (const kind of ['byBoard', 'byName', 'sheet']) await p(`$('[data-action=print-doc][data-kind=${kind}]').click(); settle().then(() => true)`);
      ok(await p(`printed === 3 && document.querySelectorAll('#print-area tbody tr').length === 6 && document.body.classList.contains('printing')`), 'round 1: three printouts made (last: result sheet with 6 boards)');
      // Before any result the score cells are empty: the printed rows must still line up.
      await p(`$('[data-action=print-doc][data-kind=byBoard]').click(); settle().then(() => true)`);
      await p.media('print'); await sleep(150);
      ok(await p(`[...document.querySelectorAll('#print-area tbody tr')].every(tr => new Set([...tr.children].map(td => Math.round(td.getBoundingClientRect().bottom))).size === 1)`), 'round 1: printed pairings (no results yet) have aligned lines');
      await p.media(''); await sleep(50);
    }
    if (k === 1) ok(await p(`!lastRound().pairs.some(g => [g.black, g.white].sort().join() === ['${a}', '${c}'].sort().join())`), 'round 1: the unwanted pair is not paired');
    if (k === 2) {
      // Drag the first board's black onto the bye: they change places, the board is recomputed.
      const before = await p(`JSON.stringify([lastRound().pairs[0].black, lastRound().byes[0]])`);
      const [blk, bye] = JSON.parse(before);
      await p(`drag('${blk}', '${bye}')`);
      ok(await p(`lastRound().byes[0] === '${blk}' && (lastRound().pairs[0].black === '${bye}' || lastRound().pairs[0].white === '${bye}')`), 'round 2: drag a player onto the bye swaps them');
      // Lock board 1, re-pair the rest.
      const locked = await p(`JSON.stringify([lastRound().pairs[0].black, lastRound().pairs[0].white])`);
      await p(`var e = $('[data-action=lock][data-board="1"]'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); settle().then(() => true)`);
      await p(`$('[data-action=repair]').click(); settle().then(() => true)`);
      ok(await p(`lastRound().pairs.some(g => JSON.stringify([g.black, g.white]) === ${JSON.stringify(locked)})`), 'round 2: lock & re-pair keeps the locked board');
      ok(await p(`MM.model.validate(MM.app.state).length === 0 && lastRound().pairs.length === 6 && lastRound().byes.length === 1`), 'round 2: re-paired round is valid (6 boards + bye)');
    }
    if (k === 4) {
      // No-show on board 1: the bye player plays instead (only that board changes), then the no-show is penalised.
      const [out, bye, b2] = await p(`[lastRound().pairs[0].black, lastRound().byes[0], JSON.stringify(lastRound().pairs[1])]`);
      await p(`var e = $('[data-action=replace-player]'); e.value = '${out}|${bye}'; e.dispatchEvent(new Event('change', { bubbles: true })); settle().then(() => true)`);
      ok(await p(`lastRound().pairs[0].black === '${bye}' || lastRound().pairs[0].white === '${bye}'`) && await p(`JSON.stringify(lastRound().pairs[1]) === ${JSON.stringify(b2)} && lastRound().byes.length === 0`), 'round 4: "did not come" puts the bye player on the board; other boards unchanged');
      await p(`$('[data-action=no-show][data-id="${out}"]').click(); settle().then(() => true)`);
      ok(await p(`lastRound().noShow.includes('${out}') && MM.scoring.scores(MM.app.state)['${out}'].noShow === 1 && /\(0\)/.test($('[data-action=no-show][data-id="${out}"]').textContent)`), 'round 4: the no-show is penalised (0 points) with one click');
    }
    if (k === 5) {
      // Two no-shows: board 1 black + the first offered player without a rematch warning; their opponents play each other.
      const [x, y, ox, oy, n0] = await p(`(() => { const r = lastRound(), o = [...$('[data-action=replace-player]').options].find(o => o.value.startsWith(r.pairs[0].black + '|pair|') && !o.textContent.includes('⚠'));
        const y = o.value.split('|')[2], gy = r.pairs.find(g => g.black === y || g.white === y);
        return [r.pairs[0].black, y, r.pairs[0].white, gy.black === y ? gy.white : gy.black, r.pairs.length]; })()`);
      await p(`var e = $('[data-action=replace-player]'); e.value = '${x}|pair|${y}'; e.dispatchEvent(new Event('change', { bubbles: true })); settle().then(() => true)`);
      ok(await p(`lastRound().pairs.length === ${n0 - 1} && [lastRound().pairs[0].black, lastRound().pairs[0].white].sort().join() === ['${ox}', '${oy}'].sort().join()`), 'round 5: two no-shows → their opponents play each other');
    }
    // Results: quick entry for every board; round 3 board 1 by forfeit, board 2 from the "other…" menu.
    const n = await p(`lastRound().pairs.length`);
    for (let i = 1; i <= n; i++) await p(`quick('${i}${i % 2 ? 'b' : 'w'}${k === 3 && i === 1 ? '!' : ''}')`);
    if (k === 3) {
      await p(`var e = $('[data-action=result-more][data-board="2"]'); e.value = 'L'; e.dispatchEvent(new Event('change', { bubbles: true })); settle().then(() => true)`);
      ok(await p(`lastRound().pairs[0].result === 'B!' && lastRound().pairs[1].result === 'L'`), 'round 3: forfeit by quick entry (1b!) and "both lose" from the menu');
    }
    ok(await p(`MM.round.current(MM.app.state).complete`), `round ${k}: all ${n} results entered`);
  }
  ok(await p(`rematches() === 0`), 'no rematch in 5 rounds');
  ok(await p(`(() => { const want = { B: '1 : 0', W: '0 : 1', D: '½ : ½', 'B!': '1 : 0', 'W!': '0 : 1', L: '0 : 0', V: '1 : 1' }, cells = [...document.querySelectorAll('.boards .score')];
    return cells.length === lastRound().pairs.length && cells.every((e, i) => e.textContent.startsWith(want[lastRound().pairs[i].result])); })()`), 'round screen: every board shows its own score (1 : 0 / 0 : 1 …) in the middle');
  ok(await p(`document.querySelectorAll('.boards button.who.won').length === lastRound().pairs.filter(g => g.result !== 'L').length + lastRound().pairs.filter(g => g.result === 'V').length`), 'round screen: winners highlighted');
  await p(`$('[data-action=print-doc][data-kind=byBoard]').click(); settle().then(() => true)`);
  ok(await p(`document.querySelectorAll('#print-area td.score').length === lastRound().pairs.length && document.querySelectorAll('#print-area tbody b').length >= lastRound().pairs.length - 1`), 'printed pairings: score in the middle, winners in bold');
  await p(`MM.app.go('final'); true`); await sleep(150);
  ok(await p(`document.querySelectorAll('.standings tbody tr').length === 13`), 'standings show 13 players');
  ok(await p(`!!$('.standings td.tb[title*="="]')`), 'standings numbers explain themselves on hover');
  await p(`$('[data-action=print-doc][data-kind=standings]').click(); settle().then(() => true)`);
  ok(await p(`/Final standings/.test($('#print-area').textContent) && document.querySelectorAll('#print-area tbody tr').length === 13`), 'final standings printout');
  ok(await p(`!document.querySelector('.banner.error')`), 'no error banner');

  // Excel: round 5 pairings and the standings download as .xlsx files that unzip into a workbook.
  await p(`MM.app.go('players'); true`); await sleep(100);
  await p(`$('[data-action=xlsx][data-kind=players]').click(); true`);
  await sleep(300);
  await p(`MM.app.go('r${ROUNDS}'); true`); await sleep(100);
  await p(`$('[data-action=xlsx][data-kind=pairing]').click(); true`);
  await p(`MM.app.go('final'); true`); await sleep(100);
  await p(`$('[data-action=xlsx][data-kind=standings]').click(); true`);
  for (const f of ['sample-cup_players.xlsx', 'sample-cup_R' + ROUNDS + '.xlsx', 'sample-cup_standings.xlsx']) {
    const fp = path.join(tmp, f);
    for (let i = 0; i < 50 && !fs.existsSync(fp); i++) await sleep(100);
    const names = fs.existsSync(fp) ? await p(`MM.zip.entries(new Uint8Array(${JSON.stringify([...fs.readFileSync(fp)])})).map(e => e.name).join()`) : '';
    ok(/xl\/workbook\.xml/.test(names) && /sheet1\.xml/.test(names), 'Excel file downloaded and readable: ' + f);
    if (process.env.MCM_KEEP_XLSX && fs.existsSync(fp)) fs.copyFileSync(fp, path.join(process.env.MCM_KEEP_XLSX, name + '-' + f));
  }

  // Prizes through the Setup card: places 100, 50 (not cumulative) + "chosen players" 30 for the 1st and 3rd: the winner keeps 100, so the 3rd gets it.
  await p(`MM.app.go('setup'); true`); await sleep(100);
  await p(`$('[data-action=prize-add]').click(); settle().then(() => $('[data-action=prize-add]').click()).then(settle).then(() => true)`);
  const setP = (i, field, v) => p(`var e = $('[data-action=prize-set][data-i="${i}"][data-field="${field}"]'); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); settle().then(() => true)`);
  await setP(0, 'amounts', '100, 50');
  await setP(1, 'who', 'players');
  await setP(1, 'amounts', '30');
  const [first, third] = await p(`MM.scoring.standings(MM.app.state).filter((r, i) => i === 0 || i === 2).map(r => r.id)`);
  for (const id of [first, third]) await p(`var e = $('[data-action=prize-player][data-i="1"][data-id="${id}"]'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); settle().then(() => true)`);
  ok(await p(`!!$('details.pick[open]')`), 'prizes: the chosen-players list stays open while ticking');
  await p(`var e = $('[data-action=prize-ties]'); e.value = 'full'; e.dispatchEvent(new Event('change', { bubbles: true })); settle().then(() => true)`);
  ok(await p(`MM.app.state.settings.prizes.ties === 'full'`), 'prizes: tied players set to "full prize" from the Setup card');
  await p(`var e = $('[data-action=prize-ties]'); e.value = 'shared'; e.dispatchEvent(new Event('change', { bubbles: true })); settle().then(() => true)`);
  await p(`MM.app.go('final'); true`); await sleep(150);
  const prizeRows = await p(`[...document.querySelectorAll('.card h3')].find(h => h.textContent === 'Prizes').parentNode.querySelectorAll('tbody tr').length`);
  const res = await p(`JSON.stringify(MM.prizes.award(MM.app.state).awards.map(a => [a.cat, a.amount, a.id === '${first}' ? 1 : a.id === '${third}' ? 3 : 0]))`);
  ok(prizeRows === 3 && res === JSON.stringify([[0, 100, 1], [0, 50, 0], [1, 30, 3]]), 'prizes: list on the Results screen; the winner keeps only the bigger prize (' + res + ')');
  ok(await p(`/100 EUR/.test($('.standings tbody tr').textContent)`), 'prizes: amount shown in the standings');
  ok(await p(`(() => { const tie = MM.prizes.ties(MM.scoring.standings(MM.app.state)); return document.querySelectorAll('.standings td.tied').length === Object.keys(tie).length; })()`), 'standings: tied players marked "="');

  // EGD export: fill the header data, download, read the file back.
  await p(`['place:Brno', 'country:CZ', 'dateFrom:2026-11-29'].forEach(x => { const [f, v] = x.split(':'); MM.app.do('setMeta', { field: f, value: v }); }); settle().then(() => true)`);
  ok(await p(`!$('[data-action=egd-download]').disabled && !!$('pre.egd-preview')`), 'export card: download enabled, preview shown');
  await p(`$('[data-action=egd-download]').click(); true`);
  const file = path.join(tmp, 'Sample_Cup.h9');
  for (let i = 0; i < 50 && !fs.existsSync(file); i++) await sleep(100);
  ok(fs.existsSync(file), 'EGD file downloaded (' + path.basename(file) + ')');
  if (fs.existsSync(file)) {
    const egd = require('../tests/egd-results').parse(fs.readFileSync(file, 'latin1'));
    ok(egd.players.length >= 12 && egd.rounds.length === ROUNDS && egd.header.PC === 'CZ,Brno', 'EGD file parses: ' + egd.players.length + ' players, ' + egd.rounds.length + ' rounds');
  }
  // The sample keeps its backups in the browser only (a real tournament also writes backups/ or a download).
  ok(await p(`MM.idb.checkpoints(MM.app.state.id).then(a => a.some(c => c.reason === 'before-egd-export'))`), 'a backup checkpoint was made before the export');
  await b.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : ['chrome', 'edge'].filter(exeFor);
  for (const n of names) await run(n);
  console.log(`\ne2e-test: ${failures ? failures + ' FAILED' : 'all passed'}`);
  process.exitCode = failures ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
