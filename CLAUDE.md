# McM: browser MacMahon pairing program

Token-efficient workflow. Keep this file short; it loads every session.
1. Read `docs/plan.md` (status, next step) and `README.md` (module map, where to edit).
2. Then read ONLY the module(s) you need. Each file's first line says its purpose and exports. Use Grep before Read.
3. Read `docs/design.md` / `docs/reference.md` only when working on UX / EGD format or the algorithm.
4. Keep the README module map and the plan.md status up to date when adding files or finishing steps.

Command: `node tools/check.js` runs tests, build and lint. Run it after every change.

Hard rules: never lose tournament data (any change to saving follows `docs/saving.md`). Store only inputs; derive scores. All changes go through `MM.app.do(action)`. `core/` = pure logic with no DOM, plus tests. `ui/` = no scoring logic. All UI text in `ui/lang/`.
No frameworks or npm deps. `macmahon-3.10/` is reference only. Don't decompile or copy it (licence).
Guideline (not a hard rule): files ≤ ~250 lines, for token efficiency. Break it when splitting would hurt clarity (e.g. vendored code).
