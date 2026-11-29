# Plan & status

Last updated: 2026-11-29 (session 4: M6, M7 done; M8 built; M9 print + guide built)

## Decisions (final)
- **Build our own** zero-install, offline, single-file HTML app (not Pairgoth).
- Modular `src/` (classic scripts, global `MM`) → `tools/build.js` → `dist/macmahon.html`.
  (ES modules are blocked on file:// in Chrome, so classic scripts are required.)
- Reuse from Pairgoth (Apache-2.0, credit in `NOTICE`): pairing weights/criteria, EGF export
  format, MacMahon 3.9 import logic. Matching = port of mattkrick's MIT JS mwmatching. See reference.md.
- Store only inputs, derive scores; all changes via `MM.app.do(action)`; weights as data;
  deterministic pairing. See README "Architecture principles".
- **Data safety first:** layered saving (browser + tournament file + checkpoints). See `saving.md`.
- Player data: the downloaded EGD list (zip or html), opened in the app, kept in IndexedDB.
  The EGD online API needs a personal EGD Admin login. The user has none, so it is not planned.
- UI: workflow step bar, one screen per step, next-action button. See design.md.
- Languages: EN + PL. Ranks: 40k–9d, 1p–9p (the EGD list goes down to 38k).
- Registration: one search box over the EGD list (type-ahead, ↑↓ Enter, last line = non-EGD player);
  go-tournaments.eu saved page import with a review panel; whole import = one undo step.
- **MVP** = setup, players, pairing, results, standings, EGD export, basic print. Everything else is "Later".

## Session handoff
- Sessions 1–2: research, docs, saving design. Session 3: M0–M5 built (saving layer, matching +
  pairing beating 3.10 on T261031D, clickable prototype, schema 3 + MacMahon XML import, registration
  with the real EGD list and the Mikuláš go-tournaments.eu page). Details are in the milestones below,
  saving.md and reference.md. `node tools/check.js`: 43/43 tests, 0 errors (1 allowed warning:
  matching.js 320 lines); `tools/browser-test.js`: 29/29 in Chrome and Edge.
- **Open questions for the user:** (1) M3 click-through feedback/approval; (2) a real MacMahon 3.10
  .xml save (ideally T261031D) + its EGD export, to verify RESULT_MAP ("1-0" direction, UNVERIFIED)
  and finish M4; (3) manual real-dialog tests in Chrome + Edge (storage-test section 3 + restart;
  saving.md checklist 2, 5, 6), deferred by the user "to the end".
- **Known problems:** none failing. EGD's own forfeit token is unknown (we write forfeits as rounds without a game). Paste-a-table
  import not built (later).
- Session 4: M6 done. SOS/SOSOS/MMS and the whole standings order equal MacMahon 3.10 on T261031D
  (rules in reference.md). 46/46 tests; browser-test all passed.
- **New open question (4):** MacMahon 3.10 places players by MMS *without* the ½ point for rounds not
  played (it counts for pairing and SOS only). We copy that, also when absentScore is set to 1. OK?
- Session 4 (cont.): M7 done. Schema 4 (`settings.avoid`, migration 3 → 4). 57/57 tests; browser-test and
  the new `tools/e2e-test.js` (whole 5-round tournament through the UI) pass in Chrome + Edge.
  Locks for "lock & re-pair" are screen state only (not saved); swaps are allowed in the last round only.
- Session 4 (cont.): M8 built. Schema 5 (`meta.country`, migration 4 → 5). `core/egd-export.js`: our file of T261031D
  has exactly the same players, order, games, colours, handicaps and PINs as MacMahon 3.10's. 61/61 tests; e2e
  (incl. download) and browser-test pass in Chrome + Edge.
- **Open question (5) for the user:** do a test upload of an exported file to EGD (then cancel) = M8's "Done when".
  Also, if possible: how MacMahon 3.10 writes a forfeit (export one), to replace our "0+/0-" choice.
- Session 4 (cont.): M9 built: `ui/print.js` (pairings by board / by name, result sheet, standings of completed
  rounds; checked as PDFs), Polish checked (no English left; core error messages translated via `lang.errors`),
  user guide in `docs/guide.md` (kept out of README to save tokens). 62/62 tests; e2e + browser-test pass.
- **The MVP is built.** What remains is the user's: open questions 1–5 above, and a real club tournament (M9).
- **Next session:** fix feedback from the user's answers / club tournament; otherwise "Later" items.

## Milestones
Each step: ✅ done when its "Done when" holds and `node tools/check.js` passes.

### M0: Scaffold + storage feasibility test (✅ except the manual picker rows)
- Folders per README layout; `src/index.html`; `tools/build.js`; `tools/check.js` (tests,
  build, lint: header line required, warning above ~250 lines); `tests/run.js`; `NOTICE`.
- Small test page: answer the "To verify in M0" table in `saving.md` (Chrome + Edge, file://).
- Done when: the empty app opens from `src/` and `dist/`, and the saving.md table is filled in.

### M1: Saving layer (data safety) (✅ automated; manual picker checks 2, 5, 6 pending)
- Minimal `core/model.js` (meta, players, rounds; `schema` field from day one) + validation.
- `core/persist.js` + tests; `ui/store-idb.js`, `ui/store-file.js`, `ui/save.js`, `ui/start.js`;
  `MM.app.do` with undo; save-status indicator; checkpoints.
- Done when: all 8 scenarios in the saving.md test checklist pass.

### M2: Pairing test (biggest technical risk, tested early) ✅
- `core/matching.js` (port, tests on known graphs + brute force for small n).
- Integer-safe weights (see reference.md "Weight precision"), basic MacMahon cost.
- `tests/metrics.js`: rematches, sum of MMS differences, same-club/country pairs, colour imbalance.
- Done when: on one real tournament (Honte archive or a MacMahon 3.10 file), our round pairings
  have 0 rematches and metrics no worse than the real pairings.

### M3: Clickable prototype (UI, mock data) (built; waiting for the user's approval)
- Step bar, all MVP screens, navigation, i18n skeleton (EN/PL), CSS theme; the real save status.
- Done when: **user** clicks through a fake tournament and approves the workflow.

### M4: Full model + MacMahon XML import (built on a 3.9 sample; needs a real 3.10 file)
- Complete `core/model.js`; `core/import-macmahon.js` (MacMahon 3.x XML) to reuse old
  tournaments and as the **test source**: compare our results with MacMahon 3.10's on the same data.
- Done when: a MacMahon 3.10 tournament imports and its fixture test is in `tests/fixtures/`.

### M5: Registration ✅ (paste-a-table import left for later)
- `core/rank.js`; `core/egd-list.js` + `core/zip.js` (zip via DecompressionStream, or the html); type-ahead
  search; inline edit; participation grid; warnings (duplicate, missing rank/PIN), late entry, withdrawal.
- `core/import-reg.js`: import a go-tournaments.eu registration list (the user saves the page with
  Ctrl+S, or pastes the table; the site sends no CORS header, so no direct fetch). Match each row to
  the EGD list by PIN, then by name (accents and name order ignored); fill missing PIN/rank/club;
  review screen with warnings: no rank, no EGD match, several matches, "N.N." placeholders, duplicates.
  Fixture: `tests/fixtures/registration-sample.reg.html` (22 players, messy on purpose; see reference.md).
- Done when: 100 players added quickly from the real EGD list, and the sample registration page imports with
  every problem row flagged.

### M6: Scoring + standings ✅
- `core/scoring.js`: initial MMS (top/bottom bar), points, bye and absent-round scores, SOS,
  SOSOS, SODOS, configurable order. Live standings. Warning when settings change mid-tournament.
- Done when: imported tournament standings match MacMahon 3.10's. (T261031D: all 91 places, MMS, SOS, SOSOS; `tests/scoring.test.js`.)
- Built: `MM.scoring.tiebreaks/standings/placesChanged`; standings columns follow `settings.tiebreak` with
  hover explanations; placement-order picker in Setup → Advanced; notice "this change moved N players".

### M7: Full pairing + results ✅
- `core/pairing.js` complete: seeding (split-and-fold → split-and-slip), colour, club/country,
  bye choice, forced and unwanted pairings, `explain(a,b)`; `core/handicap.js`.
- UI: table cards with warnings, drag-and-drop swap, lock & re-pair, results by click/keyboard,
  forfeits, progress.
- Done when: a full 5-round tournament runs end-to-end, and pairings on 3+ fixtures have metrics as good as the real ones.
  (`tools/e2e-test.js`; fixtures T261031D, T250111F, T260117M, E140727A in `tests/pairing.test.js`: no rematches,
  totals of MMS gaps / same club / country / colour no worse than the real pairings.)

### M8: EGD export (built; waiting for a test upload by the user)
- `core/egd-export.js` per reference.md (TC, CL A–D incl. Fischer, `|PIN`, `0=`, bye and forfeit
  tokens confirmed from a MacMahon 3.10 export); pre-export checklist; preview; download.
- Done when: the file passes the EGD upload syntax check (test upload, then cancel).
- Built: header (CL from the time table, EV, PC[country,place], DT, HA h9 / h<reduction>, KM, TM, CM), lines in
  standings order numbered 1..n, tie-breaker columns from settings.tiebreak, `|PIN`; ASCII names; players with no
  real game left out; checklist; preview; download as ISO-8859-1 after a backup checkpoint.

### M9: Basic print + real test (MVP complete) (built; waiting for the club tournament)
- Print CSS for wall pairings, result sheets, standings. PL translation. User guide (`docs/guide.md`). ✅
- Use at a small club tournament, then fix the feedback.

## Later / optional
- Table slips, projector mode, OpenGotha XML import.
- EGD online lookup (needs an EGD Admin token; see reference.md).
- Players report results from phones (needs a backend); public live standings.
