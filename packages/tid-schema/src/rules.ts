import type { ISODate } from "./types.ts";

/** Anything dated with an inclusive start date, e.g. a norm or break rule. */
export interface EffectiveDated {
  effectiveFrom: ISODate;
}

/** Oldest first — the order rules are listed and stored in. */
export function sortByEffectiveFrom<T extends EffectiveDated>(rules: T[]): T[] {
  return [...rules].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
}

/**
 * The rule in force on `date`: the one with the latest `effectiveFrom` that is
 * on or before it. ISO dates compare correctly as strings, so no clock math.
 *
 * Throws when the date predates every rule — silently falling back to the
 * oldest one would compute balances from a schedule that was never agreed.
 */
export function ruleAt<T extends EffectiveDated>(rules: T[], date: ISODate): T {
  let current: T | undefined;

  for (const rule of rules) {
    if (rule.effectiveFrom > date) continue;
    if (!current || rule.effectiveFrom > current.effectiveFrom) current = rule;
  }

  if (current) return current;

  if (rules.length === 0) {
    throw new Error(`No rules exist, so none is effective on ${date}.`);
  }

  throw new Error(
    `No rule is effective on ${date}; the earliest starts on ${sortByEffectiveFrom(rules)[0]!.effectiveFrom}.`,
  );
}

/**
 * Add a rule, replacing any rule with the same `effectiveFrom` — one rule per
 * day keeps `ruleAt` unambiguous. Returns a new array, oldest first.
 */
export function upsertRule<T extends EffectiveDated>(rules: T[], rule: T): T[] {
  return sortByEffectiveFrom([
    ...rules.filter((existing) => existing.effectiveFrom !== rule.effectiveFrom),
    rule,
  ]);
}
