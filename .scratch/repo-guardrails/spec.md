# Repo guardrails

The four findings from the 2026-12-05 retro over the `tid` sessions that belong to this
repo, plus the one decision that does not (the Hermes turn budget, raised to 300).

Status: done — the four retro tickets are delivered (`issues/done/`); 05–06, filed by their
reviews, remain open.

What each ticket buys:

| #   | Ticket                                              | The cost it removes                                                      | Status |
| --- | --------------------------------------------------- | ------------------------------------------------------------------------ | ------ |
| 01  | The mock server never takes the boot unit's port    | every session's first ten minutes, and a live app killed with `fuser -k` | done   |
| 02  | The gate runs the suite, and a commit runs the gate | a green gate that proves nothing about behaviour; docs drift after a run | done   |
| 03  | The app's pure logic is under test, not just probed | the 3–4 review rounds ticket 08 spent on one fill function               | done   |
| 04  | A doc claim the code can unpin is a check           | the dominant review-finding class across tickets 03–08                   | done   |
| 05  | The production entry is the fourth port rule        | a `PORT=` typo serving an ephemeral port in production                   | open   |
| 06  | The gate can be green about a tree nobody commits   | a renamed package or a partial staging slipping past the gate            | open   |

05 and 06 were filed by 01's and 02's reviews rather than cut from the retro: 05 is the one
copy of the port rule 01's resolver did not reach, and 06 is the hole 02's hook rests on
(a `--filter` that matches nothing exits 0; the hook gates the checkout, not the commit).

The evidence behind each one is in its ticket. Nothing here changes a product behaviour
except 01's port, which only moves the fixture server off the port the boot unit owns.

## Read first

`AGENTS.md` (the gate, the app split), `docs/vp.md` (ports), `.scratch/tid/spec.md` §1
(the tests decision this spec records), and the review reports left in
`~/.hermes/cache/scratch/` by the `tid` sessions (`tid-07-*.md`, `tid-review/*.md`).

## Out of scope

- The `tid` product work. These tickets touch its scaffolding, ports and docs, not its
  behaviour.
- A full app-level test harness (component/DOM tests). 03 adds unit tests over the pure
  modules only; the spec's "tests are deliberately small" decision stands.
- The Storybook skills, installed separately under `.agents/skills/`.
