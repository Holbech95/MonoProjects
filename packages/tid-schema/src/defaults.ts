import type { Database } from "./types.ts";

const OFFICE_IDS = {
  home: "office-home",
  primary: "office-primary",
  head: "office-head",
} as const;

/**
 * A brand-new, empty database.
 *
 * Seeds only what cannot be empty: the default settings and the three offices
 * every user starts with. No projects, no task types, no holidays, no ledger
 * rows — those are catalogues the user fills in.
 */
export function createEmptyDatabase(now: Date = new Date()): Database {
  const effectiveFrom = `${now.getFullYear()}-01-01`;

  return {
    schemaVersion: 1,
    settings: {
      locale: "en",
      norms: [
        {
          effectiveFrom,
          weekdayMinutes: [450, 450, 450, 450, 420], // Mon–Thu 7 h 30, Fri 7 h 00
        },
      ],
      breaks: [
        {
          effectiveFrom,
          defaultMinutes: 30,
          thresholdMinutes: 330, // deduct only past 5 h 30
        },
      ],
      flex: {
        reset: "never",
        carryOver: false,
        targetMinutes: null,
      },
      vacation: {
        accrualStartMonth: 9,
        accrualMonths: 12,
        windowMonths: 16,
        statutoryDaysPerYear: 25,
        specialDaysPerYear: 5,
        carryOverMaxDays: 5,
        monthlyDayOverrides: {},
      },
      defaultProjectId: null,
      defaultTaskTypeId: null,
      defaultOfficeId: OFFICE_IDS.primary,
    },
    offices: [
      {
        id: OFFICE_IDS.home,
        name: "Home",
        kind: "home",
        distanceFromHomeKm: null,
        travelRelevant: false,
        active: true,
      },
      {
        id: OFFICE_IDS.primary,
        name: "Primary office",
        kind: "primary",
        distanceFromHomeKm: 12,
        travelRelevant: false,
        active: true,
      },
      {
        id: OFFICE_IDS.head,
        name: "Head office",
        kind: "head",
        distanceFromHomeKm: 46,
        travelRelevant: true, // only the head office pays befordring
        active: true,
      },
    ],
    projects: [],
    taskTypes: [],
    holidays: [],
    entries: [],
    vacationYears: [],
    vacationLots: [],
    flexAdjustments: [],
    yearCloses: [],
    changeLog: [],
  };
}
