# Agent environment — the MonoProjects half of the 2026-12-06 retro

The repo-side chore cut from the retro over the `repo-guardrails` session. The skill-side
chores (UI-walk mechanics, the double gate, formatting, the tracker pointer) live in
`/home/mhj/Work/home/.scratch/agent-environment/`; they edit skills, not this repo.

Status: done — 2026-12-06; the one ticket is delivered at
`issues/done/01-the-gate-builds.md`. Not a product queue — do not mix these into
`.scratch/tid/`.

| #   | Ticket                | What it closes                                          |
| --- | --------------------- | ------------------------------------------------------- |
| 01  | The gate never builds | a green gate on a tree whose production build is broken |

## A candidate this repo does not get

A dead-pointer check (a test that every `*.md` a doc names exists) was priced and rejected.
A resolver that treats every backticked `.md` as a local path flagged 54 pointers in the home
repo; 53 are conditional ("`CLAUDE.md`, when the repo has one") or format examples
(`0001-slug.md`), and the one real dead pointer — `docs/agents/issue-tracker.md` →
`triage-labels.md` — was fixed by hand. The check cannot tell instruction from assertion, so
a passing version would cost a vocabulary of exceptions for a defect found once a session.
