import { describe, expect, it } from "vitest";

import { isoDateSchema, vacationConfigSchema } from "./schemas.ts";

const vacation = {
  accrualStartMonth: 9,
  accrualMonths: 12,
  windowMonths: 16,
  statutoryDaysPerYear: 25,
  specialDaysPerYear: 5,
  carryOverMaxDays: 5,
  monthlyDayOverrides: {},
};

describe("isoDateSchema", () => {
  it("accepts a real calendar date", () => {
    expect(isoDateSchema.safeParse("2026-12-24").success).toBe(true);
  });

  it("accepts 29 February in a leap year", () => {
    expect(isoDateSchema.safeParse("2028-02-29").success).toBe(true);
  });

  it("rejects a date the calendar does not have", () => {
    expect(isoDateSchema.safeParse("2026-02-31").success).toBe(false);
  });

  it("rejects text that is not a date", () => {
    expect(isoDateSchema.safeParse("banana").success).toBe(false);
  });
});

describe("vacationConfigSchema", () => {
  it("accepts the Danish defaults", () => {
    expect(vacationConfigSchema.safeParse(vacation).success).toBe(true);
  });

  it("rejects an accrual start month outside 1–12", () => {
    expect(vacationConfigSchema.safeParse({ ...vacation, accrualStartMonth: 13 }).success).toBe(
      false,
    );
  });

  it("rejects an override key that is not a month", () => {
    expect(
      vacationConfigSchema.safeParse({
        ...vacation,
        monthlyDayOverrides: { "2026-9": 2 },
      }).success,
    ).toBe(false);
  });

  it("rejects a negative statutory day count", () => {
    expect(vacationConfigSchema.safeParse({ ...vacation, statutoryDaysPerYear: -1 }).success).toBe(
      false,
    );
  });
});
