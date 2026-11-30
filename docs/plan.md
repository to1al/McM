# Plan & status

Last updated: 2026-11-30 (session 5: top group, registration/EGD help texts)

## Decisions (final)
- **Build our own** zero-install, offline, single-file HTML app (not Pairgoth).
- Modular `src/` (classic scripts, global `MM`) → `tools/build.js` → `dist/McM.html`.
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
- Version control: git, local only (no remote). `macmahon-3.10/` never committed (licence).
- **MVP** = setup, players, pairing, results, standings, EGD export, basic print. Everything else is "Later".

## Session handoff
- Sessions 1–3: research, docs, saving design; M0–M5 built. Session 4: M6–M9 built = **MVP complete**
  (standings equal MacMahon 3.10 on T261031D; EGD export of T261031D identical to 3.10's; printouts; PL; `docs/guide.md`).
  Schema 5. Project put under git (`main`, first commit 8d47e68; `macmahon-3.10/` and `dist/` ignored; core.autocrlf=false
  so fixtures stay byte-exact). Commit after each piece of work.
- Check: 62/62 tests, 0 errors (1 allowed warning: matching.js 320 lines); browser-test + e2e-test pass in Chrome + Edge.
- **Open questions for the user:** (1) M3 click-through feedback; (2) a real MacMahon 3.10 .xml save + its EGD export
  (verify RESULT_MAP "1-0" direction, finish M4); (3) manual real-dialog saving tests (saving.md checklist 2, 5, 6);
  (4) placement by MMS *without* absence points, as 3.10 does: keep?; (5) a test upload of an exported EGD file
  (M8 "done when") and, if possible, a 3.10 forfeit export to replace our "0+/0-" choice; plus a real club tournament (M9).
- Session 5: Players screen help (how to save the go-tournaments page, direct EGD list link); **top group** (user request):
  "Top bar" renamed "Top group" = rank + optional size (filled by GoR, then rank) + per-player ticks both ways
  (unticked bar-rank player starts 1 below); fill frozen into ticks when round 1 is added. Schema 6. `core/top-group.js`.
  User: rating matters more than rank → seeding, bye choice and top-group fill order by GoR first
  (`MM.rank.strength`: GoR, else 2100 + 100 × rank value), then rank. GoR is editable in the Players table; missing rating = 'noRating' warning + "use the estimate"
  button (action fillRatings, one undo step).
  Prizes (user request, modelled on prague-go-tournament.cz): `settings.prizes` {currency, list of categories: all /
  rank band / countries (in or not in) / chosen players / points}, per-category "cumulative"; non-cumulative = biggest
  only, passes to the next eligible player. Schema 7. `core/prizes.js`, `ui/prizes.js`; e2e covers it.
  Ties (schema 8): `prizes.ties` 'shared' (sum of the covered places / n) | 'full'; tied places marked "3=" in the standings.
  Non-cumulative allocation picks, step by step, the slot that pays the most per player (shares count at their share).
  No-shows (schema 9): board "Did not come…" → replacePlayer (bye player / player not in the round) or pairNoShows
  (two no-shows: their opponents play each other); round.noShow = penalised (0 points, EGD "0-") vs absent
  (absentScore2), toggled under "Not playing". Rematch options marked ⚠ and listed last.
  e2e start flake fixed (helpers injected after the start screen appears).
  Results: score "1 : 0" in the middle, winners bold (screen + printouts; `MM.round.score`). Excel (.xlsx, own writer
  `core/xlsx.js`, checked opening in real Excel via COM): round pairings, standings, player list. Print row moved to its
  own line (🖨 / ⬇), player list printable. `tools/cdp.js` ev.screenshot() for looking at screens.
  User's real tournament (27 players) has many players without rank: bye/seeding among them falls back to entry order.
  Publishing prep: real tournament results moved to tests/fixtures/private/ (gitignored; tests skip without them,
  tests/real.js); registration fixture anonymised + renamed registration-sample.reg.html, EGD list sample anonymised
  (invented names, PINs 29xxxxxx). App file renamed dist/McM.html. Start screen "Remove…" = backup download, then
  delete from browser (saving.md #9). Credits: MIT, About card, NOTICE. Not yet on GitHub (user must `gh auth login`;
  then rewrite history: anonymise + drop private files + no-reply e-mail, push public, Release v0.9.0 with McM.html).
  Asked but not built: "must not play each other" for chosen rounds only (user's "yes" was ambiguous); absences
  question options (arrival after pairing is covered by replacement; points by reason partly by no-show).
- **Known problems:** none failing. EGD forfeit token unverified. Paste-a-table import not built.
- **Next session: start at** fixes from the user's answers / club tournament if any; otherwise "Later": table slips,
  then projector mode, then OpenGotha import.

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
