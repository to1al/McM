# UX design

Problem: user found the old MacMahon program hard to navigate and use (menus, modal dialogs,
hidden settings/hotkeys). Core principle: organise the app around **what the tournament
director does next**, not around menus.

## Step bar (always visible)
```
 Setup ─── Players ─── Round 1 ─── Round 2 ─── Round 3 ─── Results & EGD
   ✓          ✓        ● pairing     ○            ○            ○
```
- One screen per step, no stacked modal dialogs.
- Always one prominent **next action** button ("Make pairing for Round 2", "3 results missing").
- Finished rounds viewable; editing asks for confirmation and states the impact.

## Screens
1. **Setup** — presets (Standard MacMahon 5 rounds / Swiss / Club with handicap); only essentials
   up front (name, place, dates, rounds, time, top group = rank + size; per-player ticks on Players); "Advanced" section with plain-language help.
2. **Players** — single search box over EGD list (type-ahead, Enter adds), add non-EGD player
   in same box, inline-editable table, round-participation checkbox grid, inline warnings
   (duplicates, missing rank/PIN).
3. **Pairing** — one "Make pairing" button; table cards (board, black/white, handicap, MMS);
   warnings on card (same club, colour streak, MMS diff); drag player onto player to swap;
   lock pair & re-pair rest; Ctrl+Z undo.
4. **Results** — click winner's name or keyboard (board number + W/B/=); progress bar;
   missing boards highlighted; standings update live.
5. **Standings & EGD** — tie-breaker explanations on hover; pre-export checklist; file preview;
   one-click download.
6. **Print / venue** — wall pairings, table slips, standings; projector mode (big text, fullscreen).

## Safety (details: saving.md)
- **Start screen** before the step bar: "Continue <tournament>" (one click), new tournament,
  open tournament file, restore from backup.
- **Save status** always in the header: `✓ Saved: file + browser · 14:32`; a loud warning if the
  file is disconnected, but it never blocks entering results.
- Autosave on every change, checkpoints per round, offline, hard to break past rounds.
