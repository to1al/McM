---
name: end
description: End-of-session wrap-up for McM. Updates docs/plan.md status and handoff, README module map, saving/reference facts, and memory, so the next session can start cheaply. Use when the user says /end, "end session", or "wrap up".
---

# End of session

Goal: the next session should only need to read `CLAUDE.md`, `docs/plan.md` and `README.md`
to continue. Be brief: update, don't rewrite.

1. **Check.** If code exists (`src/` or `tools/check.js`), run `node tools/check.js`.
   Report failures honestly in the handoff; don't hide them.
2. **plan.md**
   - Set `Last updated: <today> (session N: <3–6 word summary>)`.
   - Tick ✅ finished milestones. Add `(in progress: …)` to a partly done one.
   - Replace the "Session handoff" section with: what was done this session (1–3 bullets),
     open questions for the user, known problems, and **Next session: start at <exact step>**.
   - Move decisions made this session into "Decisions (final)".
3. **README.md**: the layout/module map must match the real files (`Glob src/**`, `tests/**`,
   `tools/**`). Add new files, remove deleted ones. Update the Status line at the top.
4. **Other docs**, only if this session changed them:
   - `docs/saving.md`: fill in the "To verify in M0" results, new protections.
   - `docs/reference.md`: verified facts (with the date checked), resolved TODOs.
   - `docs/design.md`: UX decisions the user approved.
5. **Consistency.** Grep the docs for contradictions with this session's changes (e.g. rank
   range, file names, milestone numbers) and fix them.
6. **Memory.** Update `project-macmahon-web.md` in the memory directory only if the project
   direction changed. Save new user feedback or preferences as memories. Don't duplicate
   what the docs say.
7. **Report** to the user in ≤8 lines: what was updated, check result, the next step,
   and open questions.
