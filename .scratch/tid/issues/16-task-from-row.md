# 16 — A task type can be created from the row that needs it

Status: open
Type: task
Blocked by: none

_Source: the first-use session on 2026-12-04. The task cell in a work row only
offers task types that Settings → Task types already holds, so the first time a
day needs a new one the choice is: leave the grid, add it in Settings, come back
and find the row again. The project cell solved exactly this with its inline
`＋ new project` (spec §5); the task cell did not get the same affordance._

## Read first

`.scratch/tid/spec.md` — §5 (the `/month` grid's Task column and the "inline
`＋ new project` creates one without leaving the page" rule), §6 (task type CRUD).
`apps/tid/src/components/month/DayRow.vue` — the task `Select`, and
`openProjectDialog`/`createProject` beside it, which is the pattern to copy.
`packages/ui/src/components/Select.vue` (`createLabel` and the `create` emit —
the control already supports this). `components/settings/SettingsTaskTypes.vue`
for the create rules (`name` trimmed and non-empty, `active` defaults true).

If 08 (type before times) or 09 (several projects on a day) lands first, the
affordance moves with the cell it is attached to; do not duplicate it.

## Build

1. **The task picker gets a create row.** As the last entry in a work row's task
   `Select`, after "No task" and the active task types, offer
   "＋ Ny opgavetype". Choosing it must not clear the step's other fields — the
   click that opens the dialog is not a value change.

2. **A one-field dialog.** Name (required, trimmed), created active. The same
   validation and message as Settings → Opgavetyper ("En opgavetype skal have et
   navn."); a refused create keeps the dialog open with the message and leaves
   the row's previous task in place.

3. **Create, select and save in one action.** A successful create selects the
   new task type on the segment that asked for it and persists the day through
   the session's normal write path (the affordance is a shortcut through
   Settings, not a second write path). On a day with several segments only the
   asking segment changes.

4. **Cancel changes nothing.** Closing the dialog leaves the segment exactly as
   it was, writes no task type and no entry.

5. **The new type is immediately available.** It appears in Settings →
   Opgavetyper, in the picker of every row, and in a task type's options without
   a page reload (the store's copy is updated by the create response, as
   `createProject` does today).

## Acceptance

- [ ] On a work row, the Task picker's last row reads "＋ Ny opgavetype"; typing
      a name and confirming leaves the segment showing that task and the day
      saved (POST `/api/taskTypes`, then the entry write; reload keeps it).
- [ ] Cancelling writes neither a task type nor an entry, and the segment shows
      the task it had before the click.
- [ ] An empty or whitespace-only name is refused with the existing message and
      the dialog stays open.
- [ ] The new type shows up in Settings → Opgavetyper and in another row's
      picker without a reload.
- [ ] On a two-segment day, only the segment that asked gets the new task; the
      other segment's task is untouched.
- [ ] The dialog uses `Dialog`/`Field` from `@monoprojects/ui`; if a reusable
      "create from a picker" control is extracted, it lives in the package and
      ships its stories (`AGENTS.md`). `pnpm check` is green.

## Out of scope

- Renaming, deactivating or deleting task types from the grid.
- Free-text task names that do not create a task type (ticket 14 does that for
  projects; tasks are optional, so "No task" already covers the casual case).
- Reordering the Project and Task columns (08/09).
