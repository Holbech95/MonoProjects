import { describe, expect, it } from "vitest";

import { FIXTURE_PORT, UNIT_PORT, resolvePort, unitPortNotes } from "./ports";

describe("resolvePort", () => {
  it("falls back for unset and blank, so a fixture can start without PORT", () => {
    expect(resolvePort(undefined, FIXTURE_PORT)).toBe(FIXTURE_PORT);
    expect(resolvePort("   ", FIXTURE_PORT)).toBe(FIXTURE_PORT);
  });

  it("refuses a value that is not a TCP port", () => {
    expect(() => resolvePort("abc", FIXTURE_PORT)).toThrow(/TCP port number/);
    expect(() => resolvePort("0", FIXTURE_PORT)).toThrow(/TCP port number/);
  });
});

describe("unitPortNotes", () => {
  it("is silent when PORT is unset or names the unit's port", () => {
    expect(unitPortNotes(undefined)).toEqual([]);
    expect(unitPortNotes(String(UNIT_PORT))).toEqual([]);
  });

  it("refuses a blank PORT instead of falling back", () => {
    expect(() => unitPortNotes("")).toThrow(/set but empty/);
  });

  it("refuses a PORT that is not a TCP port", () => {
    expect(() => unitPortNotes("abc")).toThrow(/TCP port number/);
  });

  it("ignores another port and says which one and why", () => {
    expect(unitPortNotes("4319")).toEqual([
      `PORT=4319 is ignored: this entry serves the unit's port ${UNIT_PORT} (one db.json, one writer).`,
    ]);
  });
});
