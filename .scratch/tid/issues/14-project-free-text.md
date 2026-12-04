# 14 — A project can be a name you type, not a number you must invent

Status: open
Type: task
Blocked by: none

_Source: the first-use session on 2026-12-04. A fresh `db.json` has no projects,
so clicking "log time" on a day built a work entry with no project and the server
refused it (`segments.0.projectId: Too small`); the guard added in `4587cca`
explains the fix, but the only way to act on it is a trip to Settings → Projects.
A project number is an accounting detail, not something the grid should demand
before a day can be logged._

## Read first

`.scratch/tid/spec.md` — §2 (Project), §5 (`/month` grid: the project column and
its "inline `＋ new project` creates one without leaving the page"), §6 (project
CRUD). `packages/tid-schema/src/schemas.ts` (`projectSchema`) and `types.ts`
(`Project.number`'s comment, `"2412" — what you type in the grid`, is the design
this overturns). `apps/tid/server/inputs.ts` (`projectFields`) and
`server/app.ts` (`duplicateProjectNumber`). `apps/tid/src/lib/grid.ts`
(`gridDefaults`), `components/month/DayRow.vue` (the project cell and the
new-project dialog), `components/settings/SettingsProjects.vue`.

## Build

1. **The number stops being required.** A project may exist with a name and no
   number. Store "no number" one way only (`""` or `null` — pick one and make
   every read agree); a project without a number is labelled by its name wherever
   the grid, the SKAT page and the settings list print a project.
   - Server: creating a project no longer needs a number; patching one away is
     allowed. `duplicateProjectNumber` compares only non-empty numbers, so two
     projects without one are not a duplicate, and the existing clash message
     still fires for a real clash.
   - Settings → Projects: "Number" is optional, not `required`; the duplicate
     message stays for a non-empty clash. The create form takes a name alone.
   - The field is additive: every existing row has a number, so the current
     `db.json` still loads and saves with no migration (if 13 lands first,
     follow its pattern and say which version this bumps to).

2. **The project cell takes free text.** In a work row the project picker
   accepts a value that matches no project. The picker is `packages/ui`'s
   `Select` (spec §5: a reusable control is authored in the package, never
   copied); giving it an "accepts a value not in the list" mode is a package
   change and owes its stories (`AGENTS.md`), not a text input squeezed into
   `DayRow`. Resolution on commit is, in order:
   exact number (case-insensitive), then a unique name match (case-insensitive).
   An ambiguous name (two projects share it) opens the picker instead of
   guessing. A resolved value stores that project's id — it must never create a
   second project for a name that already exists.

3. **Unmatched text offers to create it.** Typing a project the database does
   not have keeps the day editable and shows a create affordance naming the
   text. Taking it opens the existing new-project dialog with that text as the
   name and an optional number field; creating it links the day to the new
   project and saves the entry in the same action, without a second trip through
   the cell. Cancelling the dialog leaves the day exactly as it was before the
   keystroke — no entry is written against an unknown project.

4. **The guard from `4587cca` stays.** It is the last resort for a day with no
   project at all; this ticket removes the dead end, not the check.

## Acceptance

- [ ] On a database with no projects, a work day can be logged by typing a
      project name in the cell: the create affordance appears, and creating the
      project saves the day with it — no visit to Settings.
- [ ] That project has no number and reads by name in the grid, in Settings →
      Projects and in the project picker; nothing shows an empty chip, `null` or
      `undefined`.
- [ ] Typing an existing project's number, or a name that only one project has
      (any case), selects it and stores its id; no duplicate project appears.
- [ ] Two projects without a number can coexist; two with the same non-empty
      number are refused with the existing message.
- [ ] Cancelling the create dialog writes nothing and restores the previous
      value of the cell.
- [ ] An existing `db.json` with numbered projects opens, logs a day and saves
      unchanged; `pnpm check` is green.

## Out of scope

- Merging or renaming projects, renumbering, or assigning numbers in bulk.
- Project hierarchy, budgets or rates.
- Changing `WorkSegment.projectId` from a project id to a text reference.
