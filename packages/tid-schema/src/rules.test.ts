import { describe, expect, it } from "vitest";

import { ruleAt } from "./rules.ts";

const rules = [
  { effectiveFrom: "2025-01-01", weekdayMinutes: [450, 450, 450, 450, 420] as const },
  { effectiveFrom: "2026-01-01", weekdayMinutes: [450, 450, 450, 450, 420] as const },
  { effectiveFrom: "2026-06-01", weekdayMinutes: [420, 420, 420, 420, 420] as const },
];

describe("ruleAt", () => {
  it("picks the latest rule effective on or before the date", () => {
    expect(ruleAt(rules, "2026-05-31").effectiveFrom).toBe("2026-01-01");
  });

  it("switches on the rule's own effective date", () => {
    expect(ruleAt(rules, "2026-06-01").weekdayMinutes[0]).toBe(420);
  });

  it("ignores the order rules are stored in", () => {
    const shuffled = [rules[2]!, rules[0]!, rules[1]!];

    expect(ruleAt(shuffled, "2025-12-31").effectiveFrom).toBe("2025-01-01");
  });

  it("throws when no rule is effective yet", () => {
    expect(() => ruleAt(rules, "2024-12-31")).toThrow(/2024-12-31/);
  });
});
