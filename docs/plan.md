# Plan & status

Last updated: 2026-12-13 (session 8: Congress validation)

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
- Version control: git (`main`). `macmahon-3.10/`, `dist/` and `tests/fixtures/private/` (real tournaments) never committed.
- Publishing (decided 2026-12-01): **public** GitHub repo, **MIT** licence © 2026 Jaroslav Kotowski, "developed with the
  assistance of Claude (Anthropic)" in About + README + NOTICE; commits rewritten to the GitHub no-reply e-mail before
  the first push; no tournament data and no real people in git (fixtures anonymised); app shared as a Release asset.
- App file name: `dist/McM.html` (not macmahon.html). Version 0.9.2 (`MM.version` in core/mm.js).
- Ordering strength = EGD rating first (`MM.rank.strength`: GoR, else 2100 + 100 × rank value), then rank: seeding,
  bye (lowest score, then lowest strength, fewest byes first), top-group fill.
- Top group = rank (top bar) + optional size + per-player ticks both ways; fill frozen into ticks at round 1.
- Placement MMS without absence points (default) or with (`placeAbsent`, 2026-12-13). Colours alternate.
- SOS ½: setting, default round down (MacMahon 3.10 / T261031D); 'keep' matches T261017A. Club/country avoidance:
  'normal' (inside a score group) or 'strong' (up to 2 points apart), separately for club and country (2026-12-11).
- Prizes: categories with per-category "cumulative"; non-cumulative = a player keeps only the biggest; ties shared or full.
- No-show: replace on one board (bye/late player, or pair two no-shows' opponents); absent (½) vs penalised (0).
- Removing a tournament from the browser always downloads a backup first.
- **MVP** = setup, players, pairing, results, standings, EGD export, basic print. Everything else is "Later".

## Session handoff
- Sessions 1–4: research, docs, saving; M0–M9 = **MVP complete** (standings = MacMahon 3.10 on T261031D, EGD export identical).
- Session 5 (user requests, all built + tested, schema 5 → 9): EGD list link + registration help; **top group**
  (`core/top-group.js`); rating-first ordering, editable GoR, "no rating" warning + fill from rank; **prizes** + ties
  (`core/prizes.js`, `ui/prizes.js`); **no-shows** (replacePlayer, pairNoShows, round.noShow); score "1 : 0" + bold
  winners; **Excel** export (`core/xlsx.js`, `ui/export-xlsx.js`; opened in real Excel); print row + player-list print;
  SOS checked on 3 more real tournaments; credits/About/LICENSE; publishing prep (private fixtures, anonymised test
  data, McM.html, start-screen Remove… with backup).
- Check: 115/115 tests, 0 errors (1 allowed warning: matching.js 320 lines); browser-test + e2e-test pass in Chrome + Edge.
  Without `tests/fixtures/private/` the 8 real-tournament tests are skipped (by design).
- Session 6: **published (2026-12-08):** public repo https://github.com/to1al/McM, release v0.9.0 with `dist/McM.html`.
  History was rewritten (anonymised, real fixtures removed, no-reply e-mail; local `user.email` set to it).
  New releases: `gh release create vX.Y.Z dist/McM.html`. Never commit `tests/fixtures/private/`.
  Caution: the private `anonymise.py` maps the user's own surname too, so check LICENSE/credits after running it.
- Session 7 (2026-12-12): Players screen **Start ±** column (player.mmsAdjust, number box; slider on narrow
  screens ≤ 560 px); e2e covers it. Released as v0.9.1.
- **Open questions for the user:** (1) M3 click-through feedback; (2) a real MacMahon 3.10 .xml save + its EGD export,
  ideally with byes/absences/handicap (finish M4, verify SODOS/handicap); (3) manual saving tests (saving.md 2, 5, 6);
  (4) EGD test upload of an exported file (M8); (5) "must not play each other" for chosen rounds only — wanted?;
  (6) absences: separate points for late entry vs announced absence — wanted?; (7) Chinese-style result notation
  (B+R / 黑胜) — wanted?.
- Session 7b (2026-12-11): validated against 7 more real tournaments the user added (copied to
  `tests/fixtures/private/`; `tournaments results/` is git-ignored). Parser reads ½ marks, `?` flags, forfeits; `0+` = bye.
  Findings in reference.md "Seven more real tournaments". The user asked for, and got (schema 9 → 10, Setup → Advanced):
  `settings.sosHalf` ('down'/'keep'), `settings.avoidClub` / `avoidCountry` ('normal'/'strong'). Tests: sos-avoid.test.js,
  real-tournaments.test.js (½-kept files now exact). Browser + e2e tests pass (Chrome); Setup screenshot checked EN + PL.
  Made in a separate local copy, merged with v0.9.1 (Start ±) on 2026-12-13; check + e2e pass after the merge. Released in v0.9.2.
- Session 8 (2026-12-13): validated against 7 European Go Congress tournaments (2015/2023/2025, from EGD card pages
  the user saved; `tools/egd-card.js` → private fixtures). Parser: bare `-` = no game; replay: `0-` = no-show (0),
  places may have gaps. Findings in reference.md "European Go Congress tournaments"; tests: congress.test.js.
  The user then asked for, and got: **setting `placeAbsent`** (Setup → Advanced, schema 10 → 11) and **colour
  alternation** (each player the other colour than last game where possible; `colourAlt` weight). Browser + e2e pass.
  Still open: the SOS virtual-opponent rule for unplayed rounds (differs by program; not found). Released as v0.9.2.
- **Known problems:** none failing. EGD forfeit token unverified. Paste-a-table import not built. The user's real
  tournament has many players without rank: their seeding/bye falls back to entry order (they should enter ranks).
- **Next session: start at** the user's answers; otherwise "Later": table slips, projector mode, OpenGotha import.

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
