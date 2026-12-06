# Sign-off: the month grid and the day model

Status: **awaiting sign-off.** Nothing is built, no ticket or `spec.md` section has been edited.
Source: the grilling session of 2026-12-05, driven from the prototypes in `prototypes/`
(`grid-layout.html` rejected, `row-expansion.html` → `row-inline-editing.html` → `day-clock-and-lines.html` accepted).

Read **§8 Assumptions** first. Everything else is detail you already decided.

---

## 1. Decisions

| #   | Decision                                                                                                                                                | Was                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| D1  | The month is a list of one-line day summaries; editing happens in a panel that expands under the row.                                                   | 12-column inline table             |
| D2  | The collapsed row carries **type · start · slut · projekt** as live fields; hours read-only. No task, note or pause on the row.                         | every column live                  |
| D3  | The **day owns the clock**: one `start`/`end`/`pause` per day. Project lines carry **minutes only**.                                                    | each segment had its own start/end |
| D4  | Cells are quiet: no affordance at rest; border and caret on hover, ring on focus (prototype variant A).                                                 | n/a                                |
| D5  | The date cell and the chevron open the day; fields swallow the click. Enter opens, Esc closes.                                                          | n/a                                |
| D6  | ←/→ walk the live cells of a row, ↑/↓ go to the same field of the next day (falling back to that day's first cell). Tab is native.                      | roving selection over 12 cells     |
| D7  | Open months write live, debounced, with undo/redo and the per-day history. No Save.                                                                     | same                               |
| D8  | A locked month writes through a **per-day OK** (bar names the day), and a month-wide **Lås op** exists as the bulk path.                                | nothing locked                     |
| D9  | A month locks when you lock it, or **automatically 10 days after its last day**. State is resolved on read, not by a scheduler.                         | n/a                                |
| D10 | A locked month freezes structure too: adding or removing a line, deleting a day — all through the per-day OK.                                           | n/a                                |
| D11 | **Udlign**: the unexplained remainder is given to the last line, keeping its project/task/office/transport. No remainder → no button.                   | n/a                                |
| D12 | Home's "needs attention" strip lists weekdays with **no entry** and **days in a locked month with an unconfirmed change**. The remainder is not listed. | "unlogged days in the last 14"     |
| D13 | A two-place day is simply two project lines; there is no per-place clock any more.                                                                      | ordered segments with times        |
| D14 | An empty day offers `＋ Log dagen`, which creates one line covering the whole available time on the default project.                                    | filling eleven cells by hand       |

## 2. Vocabulary changes for `spec.md` §2

| Term                       | Meaning                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Entry**                  | Unchanged: one day's record — a work day (clock + 1..n project lines) or an absence day.                                       |
| **Day clock**              | The day's `start`–`end`. Owns the time; the only clock in a work day.                                                          |
| **Project line**           | _Replaces **Segment**._ What the day's time was spent on: project, task, office, transport, km, **minutes**. Carries no clock. |
| **Worked / Dagens tid**    | Clock minus pause. The day's contribution to the balance.                                                                      |
| **Allocated / Fordelt**    | Σ project lines' minutes. An allocation _of_ Worked, never a competitor to it.                                                 |
| **Unexplained / Ufordelt** | Worked − Allocated. Legal when positive, an error when negative.                                                               |
| **Udlign**                 | The action that gives the unexplained time to the last project line.                                                           |
| **Locked month**           | A month whose days need a per-day OK to change: locked by hand, or 10 days after its last day.                                 |

## 3. The model

```ts
export interface ProjectLine {
  order: number; // 0..n, ordered, re-numbered on write
  projectId: string;
  taskTypeId: string | null;
  officeId: string;
  transport: Transport;
  minutes: Minutes; // time spent — the only time a line carries
  km: number | null; // null = the office's distance from home
}

export interface WorkEntry {
  id: string;
  kind: "work";
  date: ISODate;
  start: ClockTime; // the day clock
  end: ClockTime; // end < start means midnight crossing
  lines: ProjectLine[]; // 1..n
  breakTaken: boolean;
  breakMinutes: Minutes; // resolved deduction, editable
  note: string;
  createdAt: Instant;
  updatedAt: Instant;
  deletedAt: Instant | null;
}

/** A month's lock state. Absent = never locked, never unlocked. */
export interface MonthLock {
  month: string; // "2026-11"
  lockedAt: Instant | null; // set by the manual lock
  unlockedAt: Instant | null; // set by Lås op; re-arms the 10-day rule from here
  pendingDays: ISODate[]; // days with an unconfirmed change in a locked month
}
```

Removed: `WorkSegment.start`, `WorkSegment.end`, `WorkSegment.minutes` as an override, and the `order`-based segment wording in §2.

### Stored versus derived

| Figure                                       | Where it comes from                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------- |
| `start`, `end`, `breakMinutes`, `breakTaken` | stored on the entry                                                                   |
| `lines[].minutes`                            | stored — the user's statement of time spent                                           |
| `lockedAt`, `unlockedAt`, `pendingDays`      | stored in `MonthLock`                                                                 |
| Day span                                     | derived: `end − start` (+24 h if `end < start`)                                       |
| **Worked**                                   | derived: day span − (`breakTaken` ? `breakMinutes` : 0)                               |
| **Allocated**                                | derived: Σ `lines[].minutes`                                                          |
| **Unexplained**                              | derived: Worked − Allocated                                                           |
| Balance contribution                         | derived: Worked − Norm (absences: norm × fraction)                                    |
| Week and month totals                        | derived, always from the day figures — never stored                                   |
| **Locked**                                   | derived: `lockedAt ≠ null` **or** (`unlockedAt = null` **and** today > last day + 10) |
| Home attention list                          | derived on read                                                                       |

## 4. Rules

1. **Worked** = day span − pause. `breakTaken: false` excludes the pause entirely.
2. **Pause** = the effective-dated break rule's default (30 min) when the span exceeds its threshold (5 h 30), else 0. Editable per day.
3. **Allocated** = Σ line minutes. A positive **Unexplained** is legal and shown as `ufordelt 0:30`; a negative one turns the row's hours red and offers no Udlign button (it is an error, not an allocation choice).
4. **Udlign** sets the last line's minutes to `Worked − (Allocated − lastLine.minutes)`. Everything else on that line stays.
5. **Absence days** are unchanged: cost = norm × fraction, no clock, no lines, and they never carry Unexplained.
6. **Locking**: a month is locked if locked by hand, or if today is more than 10 days past its last day and it has not been unlocked. `Lås op` stores `unlockedAt` and re-arms the same 10-day clock from that moment.
7. **OK per day**: any write inside a locked month records the day in `pendingDays`; OK removes it and writes one change-log row for the day; Fortryd discards the day's changes. The month-wide `Lås op` clears the lock instead of confirming day by day.
8. **Home attention** lists weekdays (Norm > 0) before today with no live entry, and any day in `pendingDays`.
9. **Transport and SKAT** ride on the line, unchanged: a line at a travel-relevant office with `transport !== 'drove'` is a non-driven head-office day. A day is now judged on its lines rather than its segments — same rule, new noun.
10. **Old data migrates** as: `start` = earliest segment start, `end` = latest segment end, `lines[].minutes` = that segment's span (its `minutes` override wins). The break stays a day-level deduction, so a migrated day may open with Unexplained.

## 5. Screens

- **Month**: week band, one line per day, panel under an open day. Row = `chevron · date · type · start–slut · project · hours · menu`.
- **Panel**: `Start · Slut · Pause · Dagens tid` (the clock, once), then one block per line with `Projekt · Opgave · Sted · Transport · km · Tid · ×`, then `＋ Tilføj projektlinje`, then `Fordelt … · ufordelt … [Udlign]`, then `Note` and `Del dag · Historie · Slet dag`.
- **Home**: the attention strip described in rule 8. Clicking an item opens that day in the month view.

### What this removes

The 12-column table, the column order question (ticket 08), the responsive column bands and the ≤1024 day-block (ticket 11), and the per-cell editing model with range fill and Ctrl+Enter.

## 6. Ticket and spec diff

| Where                           | Change                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------- |
| `spec.md` §2                    | Segment → Project line; add Day clock, Worked, Allocated, Unexplained, Udlign, Locked month. |
| `spec.md` §4 rules 2–3          | Rewritten for the day clock and line minutes.                                                |
| `spec.md` §4                    | New rules: allocation and Udlign; locking and the per-day OK.                                |
| `spec.md` §5 month screen       | The description of the row and the panel replaces the eleven-column description.             |
| `spec.md` §5 Home               | The attention strip's definition (rule 8).                                                   |
| `spec.md` §7                    | Add the eleven open tickets to the milestone table — it still lists only 01–06.              |
| `03-month-grid`                 | Rebuilt around the row + panel.                                                              |
| `07-month-only-days`            | Unchanged, except the week band becomes a header.                                            |
| `08-type-before-times`          | **Deleted** — there is no column order.                                                      |
| `09-multi-project-day`          | Absorbed into 03 (lines + Udlign).                                                           |
| `10-grid-legibility`            | Becomes "the row and the panel", with affordance A.                                          |
| `11-responsive-scale`           | **Deleted** — the row is fluid; only the panel reflows.                                      |
| `12-unanswered-transport`       | Unchanged in substance; transport now lives on the line.                                     |
| `13-schema-migrations`          | Becomes this migration (rule 10) plus the `MonthLock` record.                                |
| `14/16-project-and-task-create` | Kept; the create affordance moves into the panel's selects.                                  |
| `15-save-only-when-dirty`       | **Deleted for the row** — live writes; only the locked month has an OK.                      |
| `17-24-hour-clock`              | Becomes the inline time cell (≈56 px), still needed.                                         |

## 7. Prototypes

`prototypes/day-clock-and-lines.html` is the accepted artefact: tab 1 the open month (arrows, Enter/Esc, Udlign), tab 2 the locked month (per-day OK), tab 3 the affordance choice. `grid-layout.html` is the rejected column-fitting model, kept as the record of why.

## 8. Assumptions to sign off

1. `Lås op` re-arms the 10-day clock — the month locks again 10 days after you unlocked it, rather than staying open forever.
2. Lock state is computed when a month is read; there is no scheduled job.
3. Ctrl+D (copy the previous day) is dropped along with range fill — arrows and native Tab only.
4. Any number of days may stand open at once, remembered for the session.
5. The week band stays a plain header above its days and does not collapse.
6. `＋ Log dagen` books the whole available time to the settings' default project.
7. A positive Unexplained never blocks a save, and never appears on Home.
8. One OK writes one change-log row for the day, not one per field.

## 9. Review pass (`references/spec-review.md`)

1. **Stored versus derived** — settled in §3; the day's Worked is always derived, never stored alongside `start`/`end`.
2. **Settings that rewrite history** — norms, pause rule and the threshold stay effective-dated rule rows; locking is a dated event, not a setting, so it can never alter a past number.
3. **Isolated test data** — mock mode keeps its own data directory (tickets 01/06); the lock must be exercised there, never against `apps/tid/data/db.json`.
4. **Destruction and recovery** — nothing is destroyed: locking is reversible via `Lås op`, soft delete and the change log are untouched, the year close and the Drive backup are unchanged.
5. **Failure behaviour** — the store still fails at boot with a zod field path; the paths now include `lines[].minutes` and the `MonthLock` record.
6. **One writer per record** — the month grid is the only writer of an entry; `MonthLock` is written only by lock, unlock and OK. Home is read-only.
7. **Verification appetite** — pure functions for `worked`, `allocated`, `unexplained` and `lockState`, plus the month grid's existing keyboard tests. No new suite.
8. **Draw the flow** — `data-flow.md` needs redrawing after sign-off: the entry now flows `clock + lines → worked / allocated → balance / SKAT`.
