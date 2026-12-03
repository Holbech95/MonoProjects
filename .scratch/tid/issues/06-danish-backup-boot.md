# 06 — Danish UI, holiday generator skill, Drive backup, boot service

Status: open
Type: task
Blocked by: 05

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
- `node scripts/generate-holidays.mjs 2027 --dry-run` prints the expected 11 days and changes nothing.
- A backup run with approval produces a transcript showing copy + prune + matching checksums.
- The unit file passes `systemd-analyze verify` and the app answers on 4317 after a fresh login.

## Out of scope

Mobile/PWA, exports, multi-user, encryption.
