# `tid` — data flow

Companion to [`spec.md`](spec.md). Four views: how the pieces talk, what a page load reads, what a cell edit writes, and how the stored records relate. Anything here that disagrees with `spec.md` is a bug in this file.

---

## 1. System map

Where the bytes live and who moves them.

```mermaid
flowchart LR
    subgraph UI["Browser — Vue 3 SPA, 127.0.0.1:4317"]
        direction TB
        Router["Router + views<br/>/ · /month · /year<br/>/vacation · /skat · /settings"]
        Store["Pinia store<br/>db snapshot · optimistic edits<br/>undo stack"]
        Calc["calc.ts (pure)<br/>norm · worked · balance · lots · trips"]
        LS[("localStorage<br/>locale · grid prefs")]
        Router <--> Store
        Store --> Calc
        Router <--> LS
    end

    subgraph API["Node process — same port"]
        direction TB
        Hono["Hono /api/*"]
        Zod["zod validation<br/>packages/tid-schema"]
        StoreTs["store.ts<br/>read · atomic write · backups"]
        Hono --> Zod --> StoreTs
    end

    subgraph DISK["Disk and beyond"]
        direction TB
        DB[("apps/tid/data/db.json")]
        BK[("data/backups/<br/>30 daily copies")]
        GD[("gdrive:Backups/tid<br/>30 daily + 12 monthly")]
        Skill["tid-holidays skill<br/>run by hand"]
        BK -.->|"rclone, daily 12:00"| GD
    end

    Store <-->|"GET /api/db<br/>PATCH /api/entries/:date<br/>PUT /api/settings"| Hono
    StoreTs <--> DB
    StoreTs --> BK
    Skill -.->|"holidays, source: generated"| DB
```

The browser holds no authority: everything it shows is derived from one `db.json` snapshot, and every mutation is a request. `localStorage` keeps only throwaway UI state — losing it costs you a column width, never a day's hours.

---

## 2. Read path — opening September

```mermaid
sequenceDiagram
    autonumber
    actor U as You
    participant R as Router
    participant S as Pinia store
    participant A as Hono API
    participant Z as zod
    participant D as db.json
    participant C as calc.ts

    U->>R: open /month/2026/09
    R->>S: ensure loaded
    alt first load in this session
        S->>A: GET /api/db
        A->>D: read
        D-->>A: raw JSON
        A->>Z: parse(databaseSchema)
        alt invalid
            Z-->>A: error
            A-->>S: 500 + field path
            S-->>U: "database failed validation" screen
        else valid
            Z-->>A: Database
            A-->>S: Database
        end
    end
    S->>C: dayNorm / dayWorked / dayContribution per visible date
    C-->>S: rows, week subtotals, balance as of today
    S-->>R: reactive month model
    R-->>U: grid renders
    Note over S,C: nothing is written back —<br/>totals are recomputed, never stored
```

Reload after an edit re-reads the file, so a refresh is also the honesty check: if the number survives it, it was saved.

---

## 3. Write path — editing one cell

```mermaid
sequenceDiagram
    autonumber
    actor U as You
    participant G as Grid row
    participant S as Pinia store
    participant A as Hono API
    participant Z as zod
    participant D as db.json
    participant L as changeLog
    participant B as backups/

    U->>G: type 16:00 into End
    G->>S: apply optimistic edit (day entry)
    S-->>G: Hours cell updates immediately
    Note over S: debounce 400 ms per date
    S->>A: PATCH /api/entries/2026-09-07 {entry}
    A->>Z: validate (segments, times, project refs, break)
    alt invalid
        Z-->>A: issues
        A-->>S: 400 + issues
        S-->>G: rollback, mark row red
        G-->>U: "End must be after Start"
    else valid
        Z-->>A: entry
        A->>L: append ChangeRecord(before, after)
        A->>D: write db.json.tmp → rename
        alt first write of the day
            A->>B: copy previous db.json to backups/YYYY-MM-DD.json
        end
        A-->>S: 200 + saved entry
        Note over S,G: dirty flag cleared, undo step pushed
    end
```

The write is `temp + rename`, so a crash mid-write leaves the previous file intact rather than half a JSON document. The change record is appended in the same write, which is why undo survives a reload via the per-day history drawer while the session undo stack does not.

---

## 4. Year close — the only destructive-looking operation

```mermaid
sequenceDiagram
    autonumber
    actor U as You
    participant V as Vacation screen
    participant C as calc.ts
    participant A as Hono API
    participant D as db.json

    U->>V: open year close for 2026/27
    V->>C: vacationStatus(year), mechanical preview
    C-->>V: leftover per lot, expiring on 2027-12-31
    V-->>U: "carry 5 of 8 statutory days, 3 forfeited"
    U->>V: confirm
    V->>A: POST /api/vacation/close-year {yearId, carriedDays}
    A->>D: write VacationLot(kind: carried, new expiry)
    A->>D: write YearClose(carried, forfeited, flexCarriedMinutes)
    A->>D: write FlexAdjustment(carry) if balance ≠ 0
    A-->>V: 200
    V->>C: recompute
    C-->>V: new window, carried lot visible
```

Nothing is deleted: forfeited days live on in the `YearClose` record, and the carry is a new lot with the new window's expiry.

---

## 5. Records, fields and links

```mermaid
flowchart LR
    EN["ENTRY<br/>date · kind · break · note · deletedAt"]
    SG["SEGMENT<br/>order · office · transport<br/>start/end · project · task"]
    AB["ABSENCE_DETAIL<br/>fraction · lotId · cost<br/>sickCategory · reason"]

    OFF["OFFICE<br/>kind · km from home · travelRelevant"]
    PRJ["PROJECT<br/>number · name · active"]
    TT["TASK_TYPE<br/>name · active"]
    HOL["HOLIDAY<br/>date · normMinutes · source"]

    VY["VACATION_YEAR<br/>startsOn · expiresOn · closedAt"]
    VL["VACATION_LOT<br/>kind · grantedDays · expiresOn"]
    YC["YEAR_CLOSE<br/>carried · forfeited · flexCarried"]

    NR["NORM_RULE<br/>effectiveFrom · Mon–Fri minutes"]
    BR["BREAK_RULE<br/>effectiveFrom · minutes · threshold"]
    FA["FLEX_ADJUSTMENT<br/>effectiveOn · minutes · reason"]

    EN --> SG
    EN --> AB
    SG --> OFF
    SG --> PRJ
    SG --> TT
    AB --> VL
    VY --> VL
    VY --> YC
    HOL -.->|"same date overrides the norm"| EN
    NR -.->|"norm for a date"| EN
    BR -.->|"break for a day"| EN
```

Field-level detail is the TypeScript in [`spec.md`](spec.md) §3 — that file is the source of truth for names. Three structural notes the diagram is making:

- **`SEGMENT` is where the work lives**, not `ENTRY`. Project, task, office, transport, times and km all hang off a segment, which is what makes a two-project day representable without a second date row.
- **`HOLIDAY` and `NORM_RULE` change a number without any entry existing**; `VACATION_LOT` does the same on the vacation side. Everything else — totals, balances, trip counts, sick statistics — is derived on read from entries plus settings.
- **`FLEX_ADJUSTMENT` hangs off nothing.** It is a dated correction folded into the running balance, not a record attached to a day or a year.

---

## 6. What crosses the boundary

| Direction    | Payload                                                       | Notes                                                                       |
| ------------ | ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| UI → API     | full day entry, full settings object, single catalogue record | no partial segment patches; a day is saved whole                            |
| API → UI     | `Database` on load; the saved record on write                 | the client never merges server state silently — it replaces the store slice |
| API → disk   | `db.json.tmp` → `rename`                                      | atomic; backups are copies, not the live path                               |
| disk → API   | raw JSON → zod → `Database`                                   | a validation failure stops the app rather than rendering half a month       |
| disk → Drive | `db-YYYY-MM-DD.json`                                          | plaintext JSON, outside the app, run by a skill/timer                       |

---

## 7. Mock mode

Spec §8. One app, one API, two data directories — the switch is the path, nothing else.

```mermaid
flowchart LR
    U["Vue SPA<br/>MOCK DATA badge when mode=mock"]
    S["server/index.ts<br/>TID_MODE · TID_DATA_DIR"]
    GEN["scripts/mock-db.ts<br/>seed 42 · deterministic"]
    M[("data-mock/db.json")]
    R[("data/db.json")]
    B[("data/backups/ → rclone")]

    U <--> S
    S -->|real mode| R
    S -->|mock mode| M
    GEN -->|mock:reset| M
    R --> B
```

The guard is not in the picture because it is not a flow: both paths are resolved and `realpath`-compared before any file is opened, and a collision exits non-zero. Mock mode never rotates backups and never reaches rclone, so a day of clicking around in the fixture cannot touch either your real year or your Drive.
