# Saving & data safety

Goal: **no data loss during a tournament, ever.** Losing results mid-event is the worst failure
this app can have, so saving is built first (M1) and tested against the scenarios below.

## Principle: several copies, in more than one place
| Layer | Where | When written | Protects against |
|---|---|---|---|
| L1 Browser copy | IndexedDB, keyed by tournament id; keeps the current state + the last ~50 versions | every action, immediately | tab closed, browser crash, power cut |
| L2 Tournament file | `<folder>/<name>.mcm.json`; the **folder** is picked once when the tournament is created (File System Access API) | every action (debounced ≤1 s), flushed when the tab is hidden | browser data cleared, moving to another PC |
| L3 Checkpoints | `<folder>/backups/*.mcm.json` (a download if no folder), plus always a copy in IndexedDB | pairing published, round complete, before risky edits, before EGD export, before schema upgrade | bad edit, corrupted file, app bug |
| L4 Paper | printed pairings / result slips / standings | each round | everything else: results can be re-entered by hand |

Setup suggests saving the tournament file on a **USB stick or a synced folder** (OneDrive etc.),
so a dead laptop doesn't take the only copy with it.

## Save record
```
{ app:"McM", schema:1, id, rev, savedAt, hash, state }
```
- `rev` increases on every save; `hash` = FNV-1a of `JSON.stringify(state)`.
- Before saving: `core/model.js` validates the state. **Invalid state is never saved**; the
  last good copy stays, and the user sees an error.
- On load: read every copy available (browser, file), drop broken ones (bad JSON,
  hash mismatch, failed validation), pick the highest `rev`. No question if both copies are versions
  this browser saved (rev+hash in its history: the file just lagged behind). Otherwise, if copies disagree, ask:
  "Browser copy is newer than the file (rev 120 vs 118). Use it?"
- Old schemas are upgraded by `core/persist.js` `migrate()`. A checkpoint is written first.

## Safe writing
- File writes go through `createWritable()`. Per the spec, data goes to a temporary file that
  replaces the real file only on `close()`, so a crash mid-write leaves the old file intact.
- The file handle is stored in IndexedDB. After a reload, Chrome may ask again for permission.
  The **"Continue <tournament>"** click on the start screen provides the user gesture this needs.
- `navigator.storage.persist()` is requested, so the browser doesn't evict the data.

## Always-visible status
Header shows e.g. `✓ Saved: file + browser · 14:32`. States: saving / saved / warning
("file not connected: click to reconnect") / error (red banner). Saving problems are loud, but
they **never block** entering results.

## Other protections
- **Two tabs:** a Web Lock (`navigator.locks`, name `mcm-tournament-<id>`) makes a second tab read-only.
  The lock is freed when the tab closes, crashes, or clicks Close. (BroadcastChannel is not needed.)
- **Undo** (in memory) + **version history** (L1 ring) + checkpoints = three ways back.
- **Start screen:** lists the tournaments found in the browser, plus "Open tournament file" and
  "Restore from backup". Each entry shows its last-saved time and round.

## Test checklist (M1 is done when all pass, in Chrome and Edge, from file://)
`node tools/browser-test.js` automates all 8 in headless Chrome + Edge, with stubbed pickers
(a fake in-memory folder for the file logic). Still to do by hand with real dialogs: 2, 5, 6.
1. Enter a result, kill the browser process, reopen: the result is there.
2. Clear browsing data, open the tournament file: everything is there.
3. Corrupt the file by hand: the app detects it and offers the browser copy or a checkpoint.
4. Open the same tournament in two tabs: the second one is read-only.
5. Move the file to a second PC, open it: everything is there.
6. Restart the PC, Continue: the file permission is restored with one click.
7. A forced invalid state (test hook) is refused, and the last good copy stays.
8. Old-schema file opens: it is migrated, and a checkpoint was written before.
9. Start screen → *Remove…* (old tournaments): the browser copy is downloaded as a `…-removed.mcm.json` backup
   first, then the browser copy, its versions and checkpoints are deleted. A tournament file in a folder is never
   touched. Covered by `tools/browser-test.js`.

## To verify in M0 (browser facts not yet confirmed for file:// pages)
Test page: `tools/storage-test.html` (and its copy `dist/storage-test.html`).

| Question | Result (Chrome + Edge, headless, automated via DevTools, 2026-11-28) |
|---|---|
| IndexedDB persists for file:// pages? Shared between different local HTML files? | **Yes**, survives a browser restart. **Shared:** all file:// pages are one origin, so `src/`, `dist/` and any copy of the app see the same data. |
| `showSaveFilePicker` / `showDirectoryPicker` work on file://? | Both exist. Picking + writing: **manual test pending** (native dialogs can't be automated). |
| A file handle stored in IndexedDB still works after reload / restart? Permission prompt? | **Manual test pending.** (OPFS throws SecurityError on file://, so it can't stand in; we don't use OPFS.) |
| `navigator.storage.persist()` granted? | **No** (false) in headless; expect the same in a normal window. So L1 may be evicted under disk pressure; L2 file + L3 checkpoints are the real safety. |
| BroadcastChannel between two file:// tabs? | **Yes**, also between *different* files (`tools/` ↔ `dist/`). |

Consequences: IndexedDB and BroadcastChannel names must be app-specific (`mcm-*`) and keyed by
tournament id, because every local HTML file shares them; the test page uses `mcm-storage-test`, which keeps it apart.
Fallback if the File System Access API fails on file://: the tournament file is saved by
download at each checkpoint (L3 only), and the start screen opens it with a file picker.

## Modules
- `core/persist.js`: pure functions: makeRecord, toText, parse (verify + migrate), pickNewest, checkpointName.
- `core/actions.js`: pure state changes + which checkpoint each needs (pairing, round complete, before removing a round).
- `ui/store-idb.js`: IndexedDB copy + version ring.
- `ui/store-file.js`: tournament file, backup folder, download fallback.
- `ui/save.js`: orchestration (called by `MM.app.do`), status indicator, tab lock.
- `ui/load.js`: gather copies, choose, migrate, start the session; new / open / restore.
- `ui/start.js`: start / restore screen.

Why one folder (decided in M1): one pick covers L2 + L3, and one permission click after a restart
restores both. An opened file without a folder still works; the status asks for a folder.
