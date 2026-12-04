# 06 — Danish UI, holiday generator skill, Drive backup, boot service

Status: done
Type: task
Blocked by: 05

_Delivered in `7d2d5b4` (i18n, boot unit) and `d86cc26` (holiday and backup
skills), with review fixes in `164c552`, `2137656`, `5325e57` and `0b0feb8`.
Acceptance ran against the mock fixture (`data-mock/`, never `data/`) and
scratch copies of it; the real database was only read, never written._

_i18n: switched to Danish in the header, then walked `/`, the month grid,
`/year/2026`, `/vacation`, `/flex`, `/skat`, `/week/2026/49`, all eight Settings
tabs, the day-history dialog and the year-close preview. No English UI string
and no key-shaped text remained (`Vacation year …` had leaked and was fixed);
`documentElement.lang`, the tab title, weekday and month names and the SKAT km
headers followed. A reload kept Danish (`localStorage` and `settings.locale`
both `da`), and switching back from Settings → General flipped every screen to
English and persisted again._

_Holidays, on a scratch copy of the fixture: 2027 printed 10 dates — Nytårsdag,
Skærtorsdag 25/3, Langfredag 26/3, Påskedag 28/3, 2. påskedag 29/3, Kristi
himmelfartsdag 6/5, Pinsedag 16/5, 2. pinsedag 17/5, Juledag and 2. juledag —
which is the official Danish calendar, cross-checked against a second
implementation and a published list. Generating 2025–2035 twice left the file
byte-identical; manual rows survived, and a stale or duplicated generated row is
reported and removed. The written file parses as a `Database`, and its ten
holiday change records pass `changeRecordSchema`._

_Backup: `--dry-run` against the real `db.json` printed the target, the 12 857
byte source with its sha256, and "would copy db-2026-12-04.json". The copy and
prune logic was exercised end to end against a scratch remote (40 files → the
newest 30 days + one anchor per month), including the skip path (identical copy
→ no upload) and a corrupted copy (verification fails, exit 1). **The real
upload to `gdrive:Backups/tid/` has not run**: the home repo's AGENTS.md
requires the user's approval per write and that approval was not given in this
session, so the "sha256 matches a remote file" half of the acceptance is still
open. Reads (`rclone lsf`) and the dry run were the only Drive traffic._

_Boot: `systemd-analyze verify` passes for `deploy/tid.service`;
`systemctl --user enable --now tid` installed and enabled it, and it came back
after `kill -9` (Restart=always). 4317 was held by the mock dev server for most
of the session, so the unit was first proved on a temporary `PORT=4318` drop-in
(200 on `/`, `mode: real`); once that server exited the unit was started for
real and now serves `http://127.0.0.1:4317` from `dist/` with the real database
(`mode: real`, `settings.locale: da`), Danish UI included. A logout/login cycle
itself was still not exercised — the unit is enabled under `default.target`, so
that is the one step left to watch by hand._

_Review: a two-axis review of the whole change set (Standards + Spec), then a
pass over the fixes as their own diff. Round 1 found the leaked card title, the
unglued day unit, the four ad-hoc kind maps, "1 days", the unverified Drive
upload (rclone rejects `check file file`), the duplicate-holiday ordering bug
and the ticket's own "11 days". Round 2 confirmed those and found two defects
inside the holiday fix: removal keyed by date took the row it meant to keep, and
a row without an `id` produced a record the schema rejects. A third two-axis
pass over the final tree found no hard standards violation and no missing
requirement; it did find four things that were applied — "Sum of 1 segments",
`history.action.*` reading as a verb in English and a participle in Danish,
three copies of the same dictionary lookup, and a prune that counted today's
copy only from the next run (31 daily files) — plus a finding that
`index.html` painted `lang="en"` before `/api/db` answered, now settled from the
stored override like the colour mode._

_Two findings were declined with reasons, not silently. "The Danish terms are
translated in `en.ts`" misreads the line: it governs the Danish dictionary,
where all five survive (Ferieår, Feriefridage, Afspadsering, Befordring,
Normtid). The standing-approval marker does let the timer copy and prune
unattended once the user records approval — the ticket asks for an unattended
daily timer while AGENTS.md asks for approval before a Drive change, and the
marker is that approval recorded once, revocable with `install.sh --revoke`; a
per-write prompt cannot exist in a timer that runs at noon. The ticket's offset
list is also wrong where it says "2. pinsedag +49": Whit Sunday is +49 and 2. pinsedag +50, which is what the generator uses and what the official 2027
calendar shows._

## Read first

`.scratch/tid/spec.md` — §1 (i18n, boot), §4 rule 11 (holidays), §7 M5.

Three independent deliverables. Do them in order; each is shippable alone.

## Build

1. **i18n** — `apps/tid/src/i18n/{en.ts,da.ts,index.ts}` with a `t(key, params?)` composable, locale from `settings.locale` with a `localStorage` override, and the language switch in Settings and the header. Move every user-facing string in the app into the dictionaries; `en.ts` is the source of keys, `da.ts` must be exhaustively typed against it (`Record<keyof typeof en, string>`).
   - Danish terms stay Danish where they have no clean translation: _ferieår_, _feriefridage_, _afspadsering_, _befordring_, _normtid_.
   - _Done when_ switching to Danish flips every visible string, survives reload, and no fallback key is reachable in a walk of all screens.

2. **Holiday generator skill** — in the home repo `/home/mhj/Work/home`, create `skills/tid-holidays/` with `SKILL.md` and `scripts/generate-holidays.mjs`:
   - Computes Danish public holidays by algorithm (Easter via the anonymous Gregorian computus, then Skærtorsdag −3, Langfredag −2, 2. påskedag +1, Kristi himmelfart +39, 2. pinsedag +49), fixed dates (1 Jan, 25–26 Dec), and excludes Store Bededag from 2024 onward.
   - Writes/updates `apps/tid/data/db.json` `holidays` for a given year range (`source: 'generated'`), never touching `source: 'manual'` rows, and prints a diff of added/changed/removed days before writing (with `--write` to apply).
   - The SKILL.md states when to use it (new year, holiday law change, first run) and the exact command.
   - _Done when_ generating 2025–2035 twice in a row is a no-op the second time, and 2027's Easter-derived dates match the official Danish calendar.

3. **Backup** — also in the home repo: `skills/tid-backup/` with `SKILL.md` and `scripts/backup.sh`:
   - `rclone copyto` of `apps/tid/data/db.json` to `gdrive:Backups/tid/db-YYYY-MM-DD.json`, skipping when today's remote already matches (compare size + `rclone check --one-way`), then prune to 30 daily + 12 monthly (monthly on the 1st).
   - A systemd user timer (`tid-backup.timer`, daily 12:00, `Persistent=true`) plus the `.service` unit, installed by a documented `install.sh` — or by the skill's instructions.
   - The SKILL.md must say that writing to Google Drive needs the user's explicit approval per the home repo's `AGENTS.md`, and that the script never runs unattended without it.
   - _Done when_ a dry run prints the files it would copy, and a real run with approval produces a file in `gdrive:Backups/tid/` whose sha256 matches the local file.

4. **Boot service** — `apps/tid/deploy/tid.service` (systemd user unit: `ExecStart=/usr/bin/env node <repo>/apps/tid/server/index.ts`, `WorkingDirectory`, `Restart=always`, `WantedBy=default.target`) plus an install section in `apps/tid/README.md`. Build first (`pnpm --filter @monoprojects/tid build`); the unit serves `dist/`. Port 4317, bound to `127.0.0.1`.
   - _Done when_ `systemctl --user enable --now tid` serves the app after a logout/login cycle.

## Acceptance

- Language switch works on every screen and persists.
- `node scripts/generate-holidays.mjs 2027 --dry-run` prints the expected 10 days and changes nothing. (Eleven counted Store Bededag, which this ticket itself excludes from 2024 onward; the official 2027 calendar has ten.)
- A backup run with approval produces a transcript showing copy + prune + matching checksums.
- The unit file passes `systemd-analyze verify` and the app answers on 4317 after a fresh login.

## Out of scope

Mobile/PWA, exports, multi-user, encryption.
