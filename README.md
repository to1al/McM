# McM: MacMahon pairing in the browser

An offline Go tournament program for MacMahon and Swiss pairing, with export of results to the
European Go Database (EGD). It runs in Edge or Chrome as a single HTML file, with no install
and no internet needed. It replaces MacMahon 3.10 (Java), with the focus on easy, guided use.

> Status: **v0.9.2** — MVP (M0–M9) plus top group, prizes, no-shows, Excel export, credits, Start ±, SOS ½ / absence-point / club-country settings, colour alternation; checked on 18 real tournaments. Public on GitHub (to1al/McM, release v0.9.2). Waiting: user's M3 feedback, a real MacMahon 3.10 file, an EGD test upload, a real club tournament. See `docs/plan.md`. End each session with `/end` (`.claude/skills/end/`).

---

## For users

1. Open `dist/McM.html` in your browser.
2. Follow the step bar: **Setup → Players → Round 1…N → Results & EGD**.
   The highlighted button always shows the next thing to do.
3. Players: load the EGD player list once (file picker), then type a name to add a player.
4. Each round: **Make pairing**, adjust by drag-and-drop if needed, print, enter results.
5. At the end, check the list it shows, then download the EGD file and upload it to EGD.

Full user guide (setup, players, pairing changes, printing, results, EGD export, safety): `docs/guide.md`.

Your work is saved automatically after every change: in the browser **and** in a tournament file
in a folder you choose when creating the tournament (a USB stick or a synced folder is best), plus a
backup copy in its `backups/` folder after each pairing and each completed round.
The header always shows when the last save happened. To continue on another PC, open the tournament file there.

---

## For developers and AI: how to work on this cheaply

**Rule: read this file, then only the one module you need.** Every file starts with a
one-line header saying its purpose and what it exports. Don't read the whole project.

### Layout
```
src/index.html        page shell; loads scripts in order (works directly via file://)
src/css/app.css       all styles (CSS variables at the top)
src/core/   PURE LOGIC: no DOM, testable in Node
  mm.js         creates the global MM namespace (loaded first)
  model.js      data shapes + factory/validate functions  ← the single source of truth for state
  actions.js    pure state changes behind MM.app.do + which checkpoint each needs
  persist.js    save records: hash, verify, migrate, pick newest copy (see docs/saving.md)
  rank.js       parse/format ranks (40k..9d, 1p..9p) ↔ numbers
  top-group.js  who is in the top group: rank (top bar), size fill by GoR then rank, organiser's ticks; frozen at round 1
  scoring.js    MMS, points, byes; tie-breakers SOS, SOSOS, SODOS (as MacMahon 3.10); standings; placesChanged
  round.js      make the next round (participants, bye, pairing); boards + warnings; progress
  checks.js     inline warnings (no rank, duplicate, no PIN, no rating) and their counts
  xlsx.js       minimal .xlsx writer (stored zip, inline strings, bold, widths): no library
  prizes.js     prize categories → winners from the standings; non-cumulative = biggest only, passes down
  xml.js        tiny XML reader (no DOM) for imports
  import-macmahon.js  MacMahon 3.x XML save → new tournament (+ warnings)
  matching.js   Edmonds max-weight matching (generic graph → pairs)
  pairing.js    cost function + bye choice → calls matching.js
  handicap.js   handicap stones + komi; the weaker player takes black
  zip.js        read a .zip's file list (decompression by the caller)
  egd-list.js   EGD player list: parse, index, type-ahead search, match by PIN/name
  import-reg.js go-tournaments.eu registration page → rows matched to EGD + problem flags
  egd-export.js EGD results file (h9 format): header, lines, tokens, PIN; problems for the checklist
src/ui/     SCREENS: DOM only, call core/, never compute scores themselves
  app.js        state holder, MM.app.do(action), undo, step bar, routing
  save.js       saving orchestration + save-status indicator + tab lock
  store-idb.js  browser copy (IndexedDB) + version history
  store-file.js tournament file, backup folder, download fallback
  load.js       open: gather copies, pick newest, migrate; new / open file / restore; MacMahon XML import
  egd-store.js  EGD list: load zip/html, keep in IndexedDB, search index in memory
  player-search.js  the one add-a-player box (EGD type-ahead + non-EGD players)
  reg-import.js registration list review panel
  start.js      start / restore screen
  about.js      "About McM" card on the start screen: version, author, licence, AI assistance, credits
  steps.js      step bar + the one "next action"
  setup.js  players.js  round.js  standings.js   one screen per step (MM.screens.*)
                (standings.js: columns from settings.tiebreak, hover explanations)
  sample.js     made-up sample tournament ("Try a sample tournament")
  export-xlsx.js  Excel downloads: round pairings (by board / by name), standings, player list
  prizes.js     Setup card: prize categories editor; Results: prize list (+ column in the standings)
  avoid.js      Players card: players who must not play each other (settings.avoid)
  print.js      printouts in #print-area: pairings by board / by name, result sheet, standings (table slips: later)
  i18n.js + lang/en.js, lang/pl.js   all visible text lives here
tests/       run.js (runner: loads core/, then *.test.js) + node tests for core/
             egd-results.js (parse EGD results files) · replay.js + metrics.js (our pairing vs a real one)
             real.js (private real files, skipped if absent) · real-tournaments.test.js (7 more real tournaments)
             sos-avoid.test.js (settings: SOS ½ kept/rounded, strong club/country avoidance)
             congress.test.js (European Go Congress 2015/2023/2025: 7 tournaments, 300–760 players)
             real.js: real tournaments in fixtures/private/ (NOT in git): tests run when present, else skipped
             fixtures/: invented data only (EGD list sample, a registration page, Pairgoth's MacMahon 3.9 sample)
             fixtures/private/: T261031D (MacMahon 3.10), T250111F + T260117M (Dutch Ch.), E140727A (EGC 2014)
tools/build.js   inlines everything into dist/McM.html
tools/check.js   runs tests + build + lint (the one command to run)
tools/browser-test.js    headless Chrome+Edge test of the saving checklist (run after saving/ui changes)
tools/e2e-test.js        headless Chrome+Edge: a whole 5-round tournament through the UI (run after round/results UI changes)
tools/cdp.js     tiny DevTools-protocol driver used by browser-test.js
tools/pairing-report.js  table: our pairing vs the real one per round (`node tools/pairing-report.js [file]`)
tools/egd-card.js saved EGD tournament-card page (.html) → tests/fixtures/private/<TC>.egd.txt
tools/storage-test.html  M0 browser test for file:// storage (build copies it to dist/)
NOTICE           third-party credits
LICENSE          MIT licence
docs/        plan.md (status/next step) · saving.md (data safety) · design.md (UX) · reference.md (EGD format, algorithm facts) · guide.md (user guide)
```

### Where to make a change
| Want to change… | Edit only |
|---|---|
| pairing quality / weights | `core/pairing.js` (and its test); check with `node tools/pairing-report.js` |
| tie-breaker order or new criterion | `core/scoring.js` |
| EGD file format | `core/egd-export.js` |
| a screen's layout/behaviour | that `ui/<screen>.js` |
| wording / translation | `ui/lang/*.js` |
| colours, fonts | top of `css/app.css` |
| a new action (state change) | `core/actions.js` (+ test), then call `MM.app.do` from the screen |
| a new stored field | `core/model.js` first (bump `schema`, add a migration in `core/persist.js`), then the users of it |
| saving / backups / restore | read `docs/saving.md`, then `core/persist.js` or `ui/save.js` |

### Architecture principles (these keep later edits small and safe)
1. **One state object, stored as JSON.** Only *inputs* are stored: players, settings, pairings
   and results. Everything derived (MMS, SOS, standings, handicaps) is **recomputed** by `core/`
   whenever it is needed. Editing an old round can never leave stale numbers behind.
2. **All changes go through actions.** UI calls `MM.app.do('setResult', {round, board, r})`.
   A single function in `ui/app.js` applies the action, pushes an undo snapshot, autosaves and
   re-renders. So undo, autosave and bug reproduction work the same way everywhere.
3. **Screens are `render(state) → HTML string`.** Buttons carry `data-action="..."`, and one
   delegated click handler dispatches them. There are no listeners scattered through the code.
4. **Pairing weights are data, not code.** They live in a `settings.pairing` object with
   defaults in `core/pairing.js`. Tuning means changing numbers. `MM.pairing.explain(a,b)`
   returns the cost breakdown, which feeds the UI's "why this pairing?" and debugging.
5. **Deterministic.** Any randomness is seeded from the tournament, so the same input always
   gives the same pairing. That makes tests and bug reports reproducible.
6. **Fixture tests.** `tests/fixtures/` holds invented data only (people renamed); real tournament results
   stay in `tests/fixtures/private/`, which is never committed. On a computer that has them, the comparisons
   with MacMahon 3.10 and other real tournaments run; elsewhere they are skipped. Core changes must keep them passing.

### Conventions
- Plain JavaScript, no framework, no npm dependencies. Classic scripts sharing one global `MM`
  namespace (`MM.scoring.sos(...)`), so the page works from `file://` with no server.
- Keep files ≤ ~250 lines. This is a **guideline for token-efficient work, not a hard rule**:
  small files let a session read only what it needs. Break it when splitting would hurt clarity,
  e.g. vendored code (`matching.js`) or one algorithm that belongs together. `check.js` only warns.
- `core/` functions take data and return data, with no side effects. That makes them easy to test and safe to edit.
- Data shapes are documented once, as JSDoc `@typedef` comments at the top of `core/model.js`.
  Read that instead of guessing.
- One check command: `node tools/check.js`. It runs the tests, builds `dist/McM.html`,
  fails if a file lacks its header line, and warns if a file exceeds ~250 lines.
  After changing saving/loading (`ui/save.js`, `load.js`, `store-*.js`, `app.js`, `core/persist.js`), also run
  `node tools/browser-test.js` (headless Chrome + Edge, ~1 min).
- Interop: import MacMahon 3.x XML (`core/import-macmahon.js`), so old tournaments can be reused;
  OpenGotha XML import is planned ("Later" in `docs/plan.md`).
- After finishing a step, tick it in `docs/plan.md`.

## Credits and licence

McM © 2026 Jaroslav Kotowski, under the MIT License (`LICENSE`). Developed with the assistance of
Claude (Anthropic). It builds on Pairgoth (Apache-2.0: MacMahon 3.x import mapping), EdmondsBlossom /
mwmatching (MIT: the matching algorithm), the European Go Database (player list, results format) and
go-tournaments.eu (registration import). MacMahon 3.10 by Christoph Gerlach is the reference program the
results are checked against; no code is taken from it. Details: `NOTICE`. In the app: start screen → *About McM*.
