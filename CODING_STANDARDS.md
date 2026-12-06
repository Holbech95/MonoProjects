# Coding standards

Read at review, not on every edit. `apps/tid` is the one real product, so its rules come
first; a rule is recorded here once it is agreed, and the mechanical ones graduate to a
check (a test, a lint rule, a gate) as that check becomes affordable.

## The tid store: one-way data flow, Redux discipline

`apps/tid/src/stores/db.ts` is the only place the app's data changes. Every rule below
exists so that undo/redo, the value-based dirty predicate and the review of a write path
stay cheap: one snapshot that can be copied and compared, one named transition per change,
and no second copy of a rule in a component.

1. **State is a snapshot, read-only outside the store.** `state.database` is exposed as
   `Readonly<Database>`; a component reads it (or a getter) and assigns nothing on it —
   not a row, not `mode`, not `error`. `$patch` and `store.field = value` from a
   component are the pattern this replaces.
2. **Every change is one named action, committed once.** An action builds the next
   `Database` immutably (`map`, `filter`, spread) and assigns it in a single statement.
   Mutating a nested row in place — `database.entries[i].x = y`, or a helper that rewrites
   the array it was handed — hides the transition from anything that compares snapshots,
   which is exactly what undo and the dirty predicate do.
3. **Actions are named as events and return the row the server wrote.** `patchEntry`,
   `closeVacationYear`, `createProject` — never `setDatabase` / `updateState`. The
   response's row is what enters state; a failure throws `ApiFailure` with its status and
   leaves the previous snapshot untouched.
4. **Derived values are getters or pure functions, never state.** `entryFor(date)`, a
   day's worked minutes, a month total: computed from the snapshot by a getter, or by a
   function in `lib/calc.ts` that the getter calls (spec §5, "Derived (computed, never
   stored)").
5. **Getters may take arguments** — `(state) => (date: ISODate) => Entry | null` — and
   they are how a component asks for a row or a total. A component that filters
   `state.database.entries` itself has written a second copy of that lookup.
6. **Components read state through `storeToRefs` and call actions by reference.** No
   `fetch` outside the store (and `server/`), and no request assembled in a component.
7. **An optimistic write rolls back in one place.** An action may write before its
   response arrives; it then holds the previous snapshot and restores it when the server
   refuses, so the UI never sits on a value the server rejected. A rollback spread across
   call sites is not a rollback.

A change that cannot follow these rules is a ticket, not an exception in code.
