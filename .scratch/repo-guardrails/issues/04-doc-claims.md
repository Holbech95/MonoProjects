# 04 — A doc claim the code can unpin is a check, not a review round

Status: open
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

- [ ] Swapping two entries in `GRID_HEADER` without editing spec §5 fails
      `apps/tid/src/lib/spec.test.ts` and prints both orderings.
- [ ] Reordering spec §5 alone also fails it — the test does not just read the code.
- [ ] The template exists, `implement` links to it, and a note written from it names a
      command per acceptance claim.
- [ ] `grep -rn "Nothing is built yet" .scratch/tid` is empty, and the spec header names
      the delivered set.
- [ ] `pnpm check` green once ticket 02 lands.

## Out of scope

- A general markdown-lint or prose-truth checker: only the one list that is code.
- Rewriting the README keyboard table; making its claims true is a code change when they
  are not.
- The `signoff-grid-day-model.md` redesign — uncommitted, unsigned, and it deletes the
  column table this test pins. If it is signed off, this ticket's test goes with it.
