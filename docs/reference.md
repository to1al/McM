# Technical reference

## Original program: MacMahon 3.10
- Site: https://www.cgerlach.de/go/macmahon.html (author Christoph Gerlach, released 2025-11-21).
- Java 20+, run via `macmahon-3.10/macmahon-3.10.bat` (`javaw -jar`).
- Licence: free for tournaments, as-is. Don't copy/decompile code — write our own.
- Features: MacMahon/Swiss, unlimited players/rounds, forced pairings, configurable placement
  criteria, Super-MacMahon group above top bar, levels 35k–8d and 1p–10p, jump to any round
  and recalculate, text import of players, imports old .tur (1.2–2.50), exports pairings/walllist
  text, EGD results, XML save, printing, Unicode, EN/IT (also DE/UK message files in JAR).

## JAR structure (packages in de/cgerlach/macmahon)
- `model/` — Tournament, Participant, IndividualParticipant, GoPlayer, GoLevel, Pairing,
  TournamentRound, Walllist (SortCriterionDescriptor), UnwantedPairing, Club, Country,
  ParticipantCategory, EgdService.
- `mwpm/` — MaximumWeightPerfectMatchingAlgorithm, Blossom, Graph, Tree, Vertex, ExploredMatrix
  (Edmonds' blossom algorithm).
- Pairing settings seen in strings: makePairingTopGroupStrictlyByTopBar,
  makePairingTopGroupSeedingByRating, makePairingOutsideTopGroupSameClub/SameCountry,
  joker participants, "comp = participants who played all rounds".
- Algorithm: (1) cost value for each possible pair per MacMahon rules (seeding heuristic),
  (2) max-weight perfect matching over all pairs.

## EGD
- Lookup endpoints used by the Java app:
  - `https://www.europeangodatabase.eu/EGD/GetPlayerDataByPIN.php?pin=<PIN>`
  - `https://www.europeangodatabase.eu/EGD/GetPlayerDataByData.php?...`
- Tested 2026-11-28: **no `Access-Control-Allow-Origin` header** → browser cannot call directly.
- New GraphQL API (checked 2026-11-28): `POST https://europeangodatabase.eu/api/v2026.02/graphql`.
  CORS is `*` and allows the `Authorization` header, so a file:// page could call it. But it needs a
  personal token (`Authorization: Bearer …`) created in EGD Admin → Developer tab. Without one,
  it redirects to the login page. It only has queries (player search, tournaments), with no result
  upload. **Not used: the user has no EGD Admin login.** Possible later option.
- Decision: use the downloadable EGD player list, opened in the app, searched locally.
- Player list (checked 2026-11-28): `https://www.europeangodatabase.eu/EGD/EGD_2_0/downloads/allworld_lp.zip`
  (1.5 MB; also `.html`, 5 MB). The zip holds one file, `allworld_lp.html`: ASCII, about 56k players,
  fixed-width rows inside `<pre>`, updated daily. Columns: PIN, Name (Surname Firstname), Country,
  Club, Grade (20k–7d, 1p–9p), P&D, GoR, NT, last tournament. Example:
  ```
   29249806  Kowalczyk Jan                     CZ  APra    2k   --   1916    76  T260704C
  ```
  Open the zip with `DecompressionStream('deflate-raw')` plus a small zip-header reader; also accept the html.
- Checked on the real file (2026-11-28, 56,636 rows): **UTF-8**, not ASCII (e.g. "Noé"); always exactly two
  name tokens, `_` = space inside a part ("Aagren_Thune Anders"); ranks down to **38k** (we accept 40k..9d,
  1p..9p); last-tournament column may be empty; placeholder rows "- -" (skipped).
- **The zip has 6 stray bytes after the deflate data.** zlib ignores them; Chrome's DecompressionStream
  rejects the stream ("Junk found after end of compressed data"). `ui/egd-store.js` retries with 1..64
  bytes cut off and accepts only output of the exact size from the zip directory.
- Speed (headless Chrome): load zip 0.3 s (unzip + parse + store + index); search 4 ms per keystroke.
- Results file: official spec = EGD Admin guide, https://europeangodatabase.eu/docs/admin/
  Plain ASCII text, one line per player, sorted by place. Text after `;` is a comment.
  All players must have the same number of round tokens. Encoding is ISO-8859-1. Spaces inside
  a name become `_`. Header tags: `TC[T<yymmdd><A|B|…>]` (tournament id), CL, EV, PC, DT, HA, KM, TM, CM.
  `HA[h0]` = full handicap, `h2` = handicap reduced by 2, `h9` = no handicap; implicit handicap ≤ 9 − reduction.
  Classes (adjusted / basic / Fischer basic, in minutes): **A** ≥75/≥60/≥45 (weight 1.0) · **B** ≥50/≥40/≥30
  (0.75) · **C** ≥30/≥25/≥20 (0.5) · **D** internet, same limits as B (0.25).
  Adjusted time: Japanese = basic + 45 moves of byoyomi; Canadian = basic + 60 moves; Fischer =
  basic + 120 increments; absolute = basic.
  Token (official): `<opponent><+|-|=>[/<b|w>[<handicap>]]`. `/w` alone means handicap 0. The
  official example uses `0=` for a round not played. Pairgoth's exporter
  (`api-webapp/.../api/StandingsHandler.kt`, `exportToEGFFormat`) is a proven reference:
  ```
  ; CL[B]
  ; EV[Tournament name]
  ; PC[PL,Warszawa]
  ; DT[2026-11-28,2026-11-29]
  ; HA[h9]          (MacMahon: h<correction>, Swiss: h0)
  ; KM[6.5]
  ; TM[75]          (adjusted time in minutes)
  ; CM[Japanese 60 minutes, 5 periods of 30 seconds]
  ;
  ; Pl Name                            Rk Co Club     MMS     SOS   SOSOS  R1 R2 R3
     1 Novak Jan                       3D PL Wars       8      22      70   2+/w  3+/b  4+/w |12345678
  ```
  Columns: place (4 wide), "Surname Firstname" (30 wide), rank (3 wide, uppercase), country, club (4 wide),
  tie-breaker values, round tokens (8 wide each), then optionally ` |<8-digit PIN>`.
  Round token examples: `3+/w`, `12-/b2`, `0=` (not played).
  Class `CL` is derived from the time control using the table above (Pairgoth uses the same non-Fischer limits).
  **Our choices (M8, `core/egd-export.js`):** a round without a game is `0+` / `0=` / `0-` by the points it gave
  (bye: byeScore2, absent: absentScore2; 3.10 writes `0=` for both with ½). A **forfeit**, "both lose" and "both win"
  are written as `0+` / `0-` (no opponent), so EGD never rates an unplayed game. UNVERIFIED against EGD: the EGD
  admin guide (europeangodatabase.eu/docs/admin/) returns 403 to scripts. Pairgoth (checked 2026-11-29,
  `api/ApiTools.kt`) has no forfeit marker: it writes byes as `0+`/`0=`, both-win as `+`, both-lose as `-` on a
  normal game token. Header: Pairgoth writes `HA[h<correction>]` and file extension `.h9` (even) or `.h<n>`.
- Submission is manual: upload, check player identification, then the file goes into an EGD
  approval queue (1–2 days). A name EGD doesn't recognise creates a new player record, so the
  names must match EGD exactly. That is why the PIN goes at the end of the line.
- Real past tournament files for test fixtures: GitHub `Honte/go-tournaments-archive` (`events/*/data/*.txt`;
  open tournaments: `nlk/data/nl20xxopen.txt`, `egc/data/egc20xxopen.txt`). Some files write a bye as `0+`
  (counted as a win) instead of `0=`; some (eygc) have no colours, which our parser refuses.

### Facts from a real MacMahon 3.10 export (T261031D, `tests/fixtures/private/T261031D.egd.txt`, not in git)
- `0=` is written for **both** a bye and a round not played (no separate bye token).
- Handicap games are written `/w1`, `/b2`, … even with `HA[h9]` in the header.
- After club come 5 numbers: MMS incl. ½ point per round not played (rounded down) · wins ·
  MMS without that ½ · SOS · SOSOS. Initial MMS is not in the file (= column 3 − wins).
- The top group was set by the organiser, not by rank alone (some 6d start at 24 next to 6d at 25; one 3d at 24).
- **Tie-breakers (verified: all 91 players match, `tests/scoring.test.js`):** SOS = Σ per round of the
  opponent's MMS incl. absence ½, rounded down to a whole point, minus the handicap stones that opponent
  gave (plus the stones they received); a round without a game counts own *starting* MMS. SOSOS = Σ the
  opponents' SOS; a round without a game counts own starting MMS × rounds. Placement order = MMS
  **without** the absence ½ (column 3), then SOS, then SOSOS. SODOS is not in the file (unverified).
- `XXXX` = no club. Names: `Surname Firstname`, spaces inside a part become `_` (`Amy_Yimei`).

### Seven more real tournaments (2026-12-11, `tests/real-tournaments.test.js`, files in `tests/fixtures/private/`)
- MacMahon 3.x writes a ½ as a trailing `=` on a number (`98=` = 98½). Some exports keep the opponent's absence ½
  in SOS/SOSOS (T261017A, T260704C team league); others round each opponent down (T261031D, T260718A, T260918A).
  Same submitter for both kinds, so it is probably a MacMahon setting. **Setting `sosHalf`** ('down' default / 'keep').
- Our numbers equal theirs exactly for the round-down files (MMS, SOS, SOSOS, standings order; Brno used MMS, SOS
  only) and for the round robin (MMS, SODOS). The ½-kept files match when the rounding is removed (tried, 100%).
- OpenGotha: `0+` = bye counted as a win; `63+!w0` = forfeit (`!` instead of `/`); `895?` = a flagged number.
  Vienna (T260620E): MMS/SOS/SOSOS all equal. Velika Gorica (T251213D): SOS = Σ exact opponents' scores, then
  rounded down once (a third convention); its standings use absence points and other tie-breakers.
- Pairing replay: 0 rematches; MMS gaps equal or smaller in every round of all six Swiss/MacMahon files. T251213D
  had 0 same-club pairs (ours 11) at a total MMS gap of 98 (ours 71): their club avoidance is stronger.
- **Settings `avoidClub` / `avoidCountry`** ('normal' / 'strong'): strong = weight 17e6 (`MM.pairing.STRONG`), just
  above a 2-point gap (16e6), so up to 2 points apart is accepted. Tried 5e6/9e6/12e6/17e6: 17e6 brings T251213D to
  1 same-club pair at gap 87 (< their 98); strong country on Vienna: 15 → 6 compatriot pairs (real 23).

### European Go Congress tournaments (2026-12-13, `tests/congress.test.js`; EGD card pages → `tools/egd-card.js`)
- 2015 Liberec (MacMahon 3.x): weekend E150801B; Open as two 5-round "weeks" E150726A + E150803A (same places,
  numbers = all 10 rounds). 2023 Markkleeberg (MacMahon 3.x): Main T230723B, Rapid T230723C (a bare `-` = no game,
  0 points; one player line commented out, so places have a gap). 2025 Warsaw (OpenGotha): China Town T250726B,
  Open T250720G, Rapid T250720H. Nations and Teams Cup T250724A not used (no colours, team scores).
- Rounds without a game: `0=` ½, `0-` / `-` 0 (our no-show), `0+` a bye worth 1 point.
- Pairing replay: 0 rematches in all 7; worst MMS gap per round never bigger; total gap 30–70 % of theirs. 2025
  OpenGotha has slightly fewer same-club / same-country / colour problems (at bigger MMS gaps).
- OpenGotha 2025: MMS, SOS, SODOS, SOSOS all equal (T250726B, T250720H); standings = MMS **with** absence points
  (rounded down) > SOS > SODOS, exact. 2015 MacMahon and Vienna T260620E also place by MMS with absence points.
  2023 MacMahon places by ScoreX = our placement MMS **without** absence points (as T261031D). So placement
  with/without absence points differs by program/version: **setting `placeAbsent`** ('without' default / 'with',
  rounded down). With it, T250726B, T250720H (tie-breakers MMS > SOS > SODOS > SOSOS) and Vienna T260620E standings
  are exact.
- Colours (2026-12-13): players should alternate colours each round (the user's recommendation). Before, an even
  balance gave colours by round number; now `due()` in core/pairing.js = the less-played colour, else the other one
  than last game, plus weight `colourAlt` 5e4 (< `colour` 1e5) for a pair where one must repeat. Replay of 12 real
  tournaments: colour repeats 4251 → 2290 (real: 4427, incl. forced handicap colours); MMS gaps / club / country
  unchanged; |blacks − whites| ≥ 2: 867 → 872.
- SOS differs only for players with rounds without a game (virtual opponent): T250720G players who skipped the first
  week have SOS 8–32 higher in the file; 2023 late starters differ both ways; 2015 weekend: 3 bye players +1.
  Rule not found.

## go-tournaments.eu registration list (checked 2026-11-28)
- URL: `https://go-tournaments.eu/registration/reg_spielerliste.php?turnier=<id>`, UTF-8 HTML,
  readable by scripts, but **no `Access-Control-Allow-Origin`**, so the app can't fetch it: save or paste.
- One `<tr>` per player: Nr · Name · ranking · `GoR<br>PIN` (+ "E.G.D." link) · `Country<br>Club` ·
  `first registration<br>last update`.
- Name cell may hold an ASCII form and an accented form ("Sykora Adam Sýkora Adam"); usually
  `Surname Firstname`, but some rows are `Firstname Surname` ("Ivan Bartoš").
- Many rows lack rank/PIN/country/club; ranks below 20k occur (21k), GoR can be negative; "N.N." placeholders.
- Fixture: `tests/fixtures/registration-sample.reg.html` (Sample Junior Cup 2026, 22 rows).

## MacMahon 3.x XML save file (from Pairgoth's 3.9 importer + sample; NOT yet checked on a 3.10 file)
- `<TournamentData typeversion><Tournament typeversion>`: Name, NumberOfRounds, Upper/LowerMacMahonBar
  (+Level), HandicapUsed, HandicapBelow(+Level), HandicapAdjustment(+Value), HandicapLimit(+Value),
  HandicapByLevel, RatingDeterminesRank.
- `<Walllist><Criterion><ShortName>`: Score / ScoreX / Points / SOS / SOSOS / SODOS.
- `<Playerlist><Player>`: Id, PreliminaryRegistration, SuperBarMember, NotPlayingInRound (repeated),
  `<GoPlayer>` FirstName, Surname, Club, Country, GoLevel (35k–8d, 1p–10p), Rating, EgdPin.
- `<Roundlist><Round>`: RoundNumber, `<Pairing>` BoardNumber, PairingWithBye, White, Black (player Id,
  0 = none), Handicap, Result, ResultByReferee. Results "1-0", "0-1", "½-½", "0-0", "1-1", "!" suffix.
  **Open question:** Pairgoth maps "1-0" to *black* wins (comments disagree). Confirm with a real file.

## Pairgoth (important prior art)
- https://github.com/ffrgo/pairgoth: Kotlin, **Apache-2.0** (code may be reused with attribution).
  It is OpenGotha's successor (French federation), with a web UI, but it needs a Java server
  running locally. It supports MacMahon, Swiss and team play, imports and exports OpenGotha
  and EGF files, and has a MacMahon 3.9 importer (`ext/MacMahon39.kt`).
- Pairing (`doc/pairing.md`, `pairing/solver/*.kt`): it minimises the total cost over all
  pairs (perfect matching). Default weights, largest first: rematch 5e14 · secondary (geo,
  handicap) 1e11 for MacMahon · equal score 1e11 · geo 1e11 · draw-up/down compensation 1e8 ·
  seeding 5e6 · colour 1000.
  Seeding inside a score group is split-and-fold for the first rounds, then split-and-slip.
  (Ours: `seedFirst` fold for rounds 1–2, then slip; weight below same club, above colour. Data in `DEFAULTS`.)
  Club/country avoidance can be traded against a score gap (country 1, club 3). The secondary
  criteria are switched off above the bar, for strong players, and for players who have won
  ≥50% of their games.
- Matching: jgrapht `KolmogorovWeightedPerfectMatching` (Blossom V) on `Double` weights.
- Use it as the reference for our cost weights. As a test reference it is impractical (Java +
  local server), so use **MacMahon 3.10 (installed)** and real archive pairings instead.
  Pairings never match exactly, so compare by metrics (see plan.md M2).

## Matching implementation
- Port van Rantwijk's `mwmatching` algorithm (O(n³), the basis of networkx). The original
  `mwmatching.py` (2013-04-07) has no licence text, so port from mattkrick's JS version
  (`edmonds-blossom`, **MIT**) and keep its MIT notice in `core/matching.js` and `NOTICE`.
  It is ~400 lines; vendored code may exceed the ~250-line guideline.
- Call it with max-cardinality on (every player paired; an odd player count gets a bye first).
- Size: 300 players ≈ 45k edges, O(n³) ≈ 3e7 steps, so it runs fast in JS.

### Weight precision
JS numbers are exact integers only up to 2^53 ≈ 9e15. mwmatching doubles the weights and sums
duals over many edges, and Pairgoth's raw weights go up to 5e14, so they could silently lose
precision. Rule: use integer weights, scaled so that `2 × maxEdgeWeight × playerCount < 2^53`
(check in `pairing.js`; throw if violated). Keep a test with 500 players at max weights.
