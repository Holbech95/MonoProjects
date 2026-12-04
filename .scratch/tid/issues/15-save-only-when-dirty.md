# 15 — Save appears only when the form differs from what is stored

Status: open
Type: task
Blocked by: none

_Source: the first-use session on 2026-12-04. Every settings card renders Save
from the moment it opens, and the server treats the write as a real change:
`PUT /api/settings` appends a `settings` change record and re-materialises the
vacation ledger even when the patch equals what is already stored, and each
catalogue row's Save appends its own record the same way. Clicking Save on an
untouched page is therefore a write that says nothing happened — and it rotates
the daily backup with it._

## Read first

`.scratch/tid/spec.md` — §5 (`/settings`), §6 (the write endpoints and the change
log). `apps/tid/src/components/settings/*` (each card's draft refs and footer;
`SettingsNorms.vue` already computes `isNormDirty`/`isBreakDirty` for the
"unsaved change to a past rule" warning — this ticket generalises that
predicate, it does not invent a new one). `apps/tid/src/composables/useWriteStatus.ts`
(one save, one visible outcome). `apps/tid/server/app.ts` (`PUT /api/settings`
and `registerCatalogue`) for what a no-op write costs.

## Build

1. **One dirty predicate per form, value-based.** A form is dirty when the
   payload it would send differs from what the server holds — compared after the
   same normalisation the write uses (trimmed text, `""`→`null` ids, numbers as
   numbers), not on whether an event fired. Typing a value and typing it back
   must leave the form clean.

2. **Save is not rendered while clean.** In General, Flex, Ferien, Normtid and
   Pause, the footer's Save button appears with the first real difference and
   disappears again after a successful save (the store's copy is the new
   baseline). Norms and break rules reuse the existing per-rule comparison, so
   the form-level flag is "any rule differs", not a second implementation.

3. **Rows follow the same rule.** In Offices, Projekter, Opgavetyper and
   Helligdage, a row's Save appears only when its fields differ from the stored
   row. Delete (and the two-step confirm) stays visible on every row, because it
   is an action on a stored row, not a pending edit.

4. **The language field is not part of General's dirty state.** Switching
   language already persists `settings.locale` on the spot; the card's Save is
   about the three default-id pickers, so a language switch must not light it up.

5. **No request when clean.** The predicate gates the handler as well as the
   button, so a keyboard-triggered submit cannot send a no-op: no `settings`
   change record, no ledger rebuild, no backup rotation.

## Acceptance

- [ ] Open every Settings tab on an unchanged database: no Save button is
      rendered, in any card or row.
- [ ] Change one value → Save appears; change it back → it disappears without a
      request being sent (assert on the network: no `PUT /api/settings`, no
      catalogue write).
- [ ] Save → the request is sent once, the store holds the new value, and the
      button disappears; the change log gains exactly one record for it.
- [ ] Toggling the language in General leaves that card's Save hidden, and the
      language still persists across a reload.
- [ ] A catalogue row whose only change is a colour or a checkbox shows its Save;
      its Delete stays visible when clean.
- [ ] `pnpm check` green, and a no-op attempt through the handler writes nothing
      (change-log length unchanged).

## Out of scope

- Server-side no-op detection (a `PUT` identical to the stored block still
  appends a record if some other client sends one).
- The month grid's debounced writes and its "Alle ændringer gemt" status — that
  path already writes only on a real edit.
- Undo/redo, unsaved-changes prompts on navigation, and drafts surviving reload.
