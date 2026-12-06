# 04 — A doc claim the code can unpin is a check, not a review round

Status: done
Type: task
Blocked by: none

_Source: the `tid` sessions. Doc/claim drift is the dominant finding class across tickets
03–08, and it is what kept the review loop from converging. Ticket 07 alone: round 1 found
four places asserting the deleted whole-ISO-week behaviour (README, spec §8, two comments);
round 2 found the fix had *moved* the false claim into a test comment; round 3 found a
fifth site in `notes/`; round 4 found the fix's own delivery note claiming "Normtid
37:00, a norm only the catch can produce" when the fixture's rule (450×4+420) produces
2220 for every interior week. Ticket 08's three hard findings were all claims:
`GRID_HEADER`'s order vs spec §5, and the README keyboard table promising a Ctrl+Enter
fill the code had just stopped doing. The spec's own header still reads "awaiting
sign-off. Nothing is built yet" with eight tickets in `done/`._

## Read first

`.scratch/tid/spec.md` §5 (the column list) and its status header, `apps/tid/README.md`
(the month-grid table and the keyboard table — the documented behaviour reviewers cite),
`apps/tid/src/lib/grid.ts` (`GRID_HEADER`, `GRID_COLUMN`, `cellColumn`),
`apps/tid/src/components/month/DayRow.vue` (the `data-c` indices), and the home repo's
`docs/agents/issue-tracker.md` (the `Status:` line convention).

## Build

1. **The column order becomes a test, not a promise.** `apps/tid/src/lib/spec.test.ts`:
   parse the column list out of `.scratch/tid/spec.md` §5 and assert it equals
   `GRID_HEADER.map(c => c.column)`. This is the finding that opened tickets 03, 08 and 10;
   the four copies (spec, README table, `GRID_HEADER`, `DayRow`'s indices) can then only
   drift where a human reads it, not where a test does. Read the spec path relative to the
   repo root, and make the failure print both lists.
2. **A delivery note becomes a claim set with its proofs.**
   `skills/implement/templates/delivery-note.md` in the home repo (`/home/mhj/Work/home`):
   sections _What shipped_ (paths), _Acceptance_ (one line per bullet: the claim, then the
   command or probe that produced it, quoted), _Review_ (rounds and what each verified,
   standing facts only — no replay log), _Open / conflicts on record_. Point `implement`'s
   close step at it. Ticket 08's note is the worked example to rewrite from it.
3. **The spec header stops lying.** Replace `.scratch/tid/spec.md`'s "Nothing is built
   yet" with a line that records shipped state (which tickets are in `done/`), and add one
   sentence to `docs/agents/issue-tracker.md` in the home repo: the status line records
   what shipped, not what was once intended.

## Acceptance

- [x] Swapping two entries in `GRID_HEADER` without editing spec §5 fails
      `apps/tid/src/lib/spec.test.ts` and prints both orderings.
- [x] Reordering spec §5 alone also fails it — the test does not just read the code.
- [x] The template exists, `implement` links to it, and a note written from it names a
      command per acceptance claim.
- [x] `grep -rn "Nothing is built yet" .scratch/tid` is empty, and the spec header names
      the delivered set.
- [x] `pnpm check` green once ticket 02 lands.

## Out of scope

- A general markdown-lint or prose-truth checker: only the one list that is code.
- Rewriting the README keyboard table; making its claims true is a code change when they
  are not.
- The `signoff-grid-day-model.md` redesign — uncommitted, unsigned, and it deletes the
  column table this test pins. If it is signed off, this ticket's test goes with it.

## Delivery note

MonoProjects `198939b` → `5e43cfd` → `d1fdd01`; home `d7bb812` → `b1e0542` → `1ed0c76`.
Two review rounds, plus a text-only third pass.

### What shipped

- `apps/tid/src/lib/spec.test.ts` — parses §5's month row and compares it with
  `GRID_HEADER.map(c => c.column)`; the prose-label bridge (`ISO week`→`week`,
  `Location`→`office`) lives in `LABEL_TO_COLUMN`, and a failure prints three lines: the
  spec labels, the mapped ids, and `GRID_HEADER`. `SPEC` is anchored to the test file's own
  URL, so the path holds from the repo root or from `apps/tid`.
- `.scratch/tid/spec.md` — the header records what shipped (01–08 in `done/`, 09–18 open,
  the boot unit from 06 on 4317); §1's Boot row and §9's tests line and out-of-scope line
  were stale against `done/06` and the new tests, and now say what is true.
- `skills/implement/templates/delivery-note.md` — the note's shape: _What shipped_,
  _Acceptance_, _Review_, _Open / conflicts on record_. The rules behind it stay in
  `references/documents.md`; the template points there rather than restating them.
- `skills/implement/SKILL.md` — step 6 says to write the note from the template; the
  References table lists it.
- `docs/agents/issue-tracker.md` — the `Status:` bullet says the line records the ticket's
  current state, not what was once intended.

### Acceptance — claim, then the probe

| Claim                                                         | Probe and result                                                                                                                                                                                                                  |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A `GRID_HEADER` swap fails the test and prints both orderings | `type`/`start` swapped in `columns.ts` → `Tests 1 failed (1)`; `spec §5 labels: Date · ISO week · Type · Start · …` / `spec §5 columns: date · week · type · start · …` / `GRID_HEADER: date · week · start · type · …`; restored |
| Reordering §5 alone fails it                                  | §5 read `Date · ISO week · Start · Type · …` → `Tests 1 failed (1)`, same three-line output; restored                                                                                                                             |
| The template exists and `implement` links to it               | `grep -n "templates/delivery-note.md" skills/implement/SKILL.md` → the step-6 sentence and the References row; the Acceptance table above is written in its shape, one command per claim                                          |
| The spec header names the delivered set                       | `grep -rn "Nothing is built yet" .scratch/tid` → no output (exit 1); `done/` holds 01–08, the open files run 09–18, and the header names both                                                                                     |
| `pnpm check` green                                            | exit 0 — `pass: All 206 files are correctly formatted`, `0 errors and 1 warning` (the pre-existing unused `ZodError`), stories 20/20, `Test Files 9 passed (9)`, `Tests 89 passed (89)`                                           |

### Review — three rounds

1. **Standards + Spec on `198939b` / `d7bb812`.** All five acceptance bullets passed. The
   real findings were in the new docs: the template's preamble restated
   `references/documents.md` (and `ui-verification.md`) almost verbatim — a fourth copy of
   rules this repo keeps one of — and hardcoded a `.scratch/tid/…` path into a cross-repo
   skill; the tracker sentence said "what shipped", contradicting the `claimed`/`resolved`
   vocabulary in the same file. Alongside those, the spec still contradicted itself: §9's
   "tests cover `tid-schema` only" and its out-of-scope list naming the boot service that
   ticket 06 shipped. Fixed in `5e43cfd` (spec, comment) and `b1e0542` (template, tracker).
2. **Single pass on the fixes.** One more: §1's Boot row still said "Deferred … systemd
   user unit at the end". Fixed in `d1fdd01`, with the header's 06 line naming all of its
   deliverables; `1ed0c76` restored the "in the ticket's order" rule to the template.
3. **Converged on text only.** The remaining items are judgement calls, recorded below.

### Corrections on record

- **The ticket's "four copies" is wrong.** The column order exists in two places —
  §5's prose and `GRID_HEADER`. `apps/tid/README.md` has no column list, and `DayRow.vue`
  has no literal `data-c` indices (all `GRID_COLUMN.*`). `198939b`'s commit message repeats
  the ticket's "four places"; the test's own header comment states "twice", which is what
  the tree supports. The ticket is the ticket; the count is two.
- **Build 2's last sentence was read as "the model to write from", not "rewrite ticket
  08's note"**: 08's note was not rewritten. Its claims name a fixture and a walk but no
  command per claim, and re-proving them was outside this ticket; the template says what a
  browser claim needs (URL/port, fixture, reset command, action, observation).

### Open, and conflicts on record

- **Open:** `docs/agents/issue-tracker.md`'s bullet still points at `triage-labels.md`,
  which is not in that directory — pre-existing, untouched here. `lib/days.ts` is pure and
  still untested (the spec's tests line names only the modules that are).
- **Conflict:** `.scratch/tid/signoff-grid-day-model.md` (unsigned, another session,
  untracked) would delete the 12-column table and ticket 08 — its own table row reads
  "**Deleted** — there is no column order" (line 133). This test pins exactly that order;
  if the redesign is signed off, `spec.test.ts` goes with it.
