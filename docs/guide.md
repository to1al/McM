# McM user guide

McM runs a Go tournament (MacMahon or Swiss) on one computer, with no install and no internet:
open `McM.html` in **Edge or Chrome**. The step bar at the top shows where you are; the
highlighted button always shows the next thing to do.

## Before the tournament

1. **Start screen → New tournament.** Choose a folder for the tournament file. A USB stick or a
   synced folder (OneDrive) is best: the file and its `backups/` folder are your safety net.
   To just look around, use **Try a sample tournament** (it stays in this browser).
2. **Setup.** Name, place + host country (2 letters, e.g. CZ), dates, number of rounds, thinking time.
   Start from a preset (Standard MacMahon, Swiss, Club with handicap) and change what you need.
   **Top group:** pick a rank (e.g. 7d) and, if that is too few players, a size (e.g. 16): the strongest players
   below that rank are added (by EGD rating, then rank; a player without a rating counts as
   1d ≈ 2100, ±100 per rank). Players with equal scores are also seeded for pairing by rating first.
   Players without a rating are marked yellow: type their rating in the GoR column, or check their rank and press
   **Use the estimate from the rank** (it fills all missing ratings at once; undo takes it back). On the Players screen the **Top** column shows who is in;
   tick or untick a player to move them in or out (an unticked player starts one point below the group).
   The size is applied when round 1 is paired; after that only the ticks change the group.
   **Start ±** (Players screen, MacMahon only): raise or lower one player's starting score by whole points
   (+1 = one point higher). Hover the box to see the starting score. On a narrow screen it is a slider.
   *Advanced settings* holds the system, bottom bar, handicap, komi, overtime, scores for byes and missed rounds,
   the placement order (usually MMS → SOS → SOSOS), whether SOS keeps an opponent's ½ point or rounds it down, whether the standings count the points for missed
   rounds (*count them* = as OpenGotha and big tournaments such as the European Go Congress), and
   how strongly to keep players from the same club or the same country apart (*strongly* = an opponent up to
   2 points apart rather than a clubmate / compatriot: good for international tournaments). Every field has a short explanation.
3. **Players.**
   - Load the EGD player list once: download [`allworld_lp.zip`](https://www.europeangodatabase.eu/EGD/EGD_2_0/downloads/allworld_lp.zip) from europeangodatabase.eu
     (EGD → Download) and choose it. Update it before each tournament.
   - Type a name or PIN in the search box; ↑↓ and Enter add a player. Players who are not in EGD:
     type *Surname Firstname rank club* and use the last line.
   - A go-tournaments.eu registration list: save the page (Ctrl+S) and import it; check the
     yellow rows, untick what you don't want, then add.
   - Fix anything in the table directly. Untick a round for a player who will miss it.
   - *Players who must not play each other* (family): add them in the card under the table.

## Prizes (optional)

Setup → **Prizes** → *Add a prize category*. Each category says who can win it and the amounts for 1st, 2nd, 3rd…
(typed as `700, 550, 450`):
- **Overall places**: everyone. **Rank band**: e.g. 1k – 5k. **Countries**: from (or *not from*) e.g. `CN JP KR`.
- **Chosen players**: tick who can win it (best woman, juniors, …).
- **Points**: everyone who ends with exactly that many wins, e.g. points `6, 5, 4` with amounts `80, 50, 20`.
- **Cumulative** ticked = paid on top of other prizes. Not ticked = a player keeps only their biggest prize, and
  the smaller one goes to the next player in that category (e.g. a woman who is 2nd takes the 2nd-place money;
  "best woman" goes to the next woman).

**Tied players** (equal on every criterion) are marked `=` after their place, e.g. `3=`. Choose under the categories:
- *share the prizes of their places*: two players tied for 1st–2nd get (1st + 2nd) / 2 each;
- *each get the full prize*: both get the 1st prize.

The Results screen lists the winners (ties marked) and adds a prize column to the standings (also printed).

## Each round

1. **Make pairing.** The program avoids rematches, keeps scores close, separates clubs where it
   can, and balances colours: each player gets the other colour than in their last game where possible
   (with handicap the weaker player always takes black). Hover over a board number to see *why* that pairing was chosen.
2. **Change it if needed.**
   - Drag a player onto another player to swap them (onto the opponent = swap colours; onto the
     bye = swap with the bye).
   - Or tick 🔒 on the boards you like and press **Re-pair the unlocked boards**.
   - **Remove this pairing…** throws the round away (a backup is made first).
3. **Print:** *Pairings by board* and *Pairings by name* for the wall, *Result sheet* for the
   referee's table.
3b. **Print or share.** Every round has a 🖨 *Print* row (pairings by board, by name, result sheet) and ⬇ *Excel*
   (a workbook with the pairings by board and by name, with results once entered). The Players screen prints or
   exports the player list; the Results screen prints or exports the standings.
4. **A player did not come?** On their board choose **Did not come…** (only that board changes; the others keep playing):
   - someone plays instead: the bye player, or a player not in this round (a late arrival: add them on the
     Players screen first);
   - or two players did not come: pick the other one ("Board 5: X → A – B") and their opponents play each other.
   Options marked ⚠ would be a rematch; they are listed last.
   The missing player appears under **Not playing** as *absent* (the usual points for a missed round). Click their
   name to switch to *did not come (0)*: penalised, no points for that round. If nobody can play instead, give
   the opponent a win by forfeit (`5b!`).
4. **Results.** Click the winner's name (click again to clear), or type in *Quick entry*:
   `12b` black wins on board 12, `12w` white wins, `12=` draw, `12w!` white wins by forfeit, `12x` clears.
   Other special results (both lose, both win) are in the small *other…* menu.
   The progress bar shows what is missing; the next round can be paired when all results are in.

Made a mistake? **Undo** (Ctrl+Z) and **Redo** (Ctrl+Y) work for every change.

## At the end

1. **Results & EGD** shows the live standings. Hover over a number to see how it is made up.
   *Print standings* prints the completed rounds.
2. **EGD export:** the checklist tells you what is missing (results, PINs, place, country, date).
   Look at the preview, then **Download EGD file** and upload it to EGD (or send it to your
   country's EGD administrator). Players without a real game are left out; games won by forfeit
   are written as not played, so they are not rated.

## Saving and safety

- Every change is saved at once in the browser **and** in the tournament file. The header shows
  the last save (`✓ Saved: file + browser · 14:32`). If it turns yellow, click it and follow it.
- Backups are written to `backups/` after each pairing, each completed round, before risky changes
  and before the EGD export.
- To continue on another computer, open the tournament file there (Start screen → *Open tournament file…*).
  If two copies differ, McM asks which one to keep; the other stays in the history.
- Old MacMahon 3.x tournaments (.xml) can be opened from the Start screen as a new tournament.
