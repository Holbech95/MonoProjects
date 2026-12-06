import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { GRID_HEADER, type GridHeaderColumn } from "../components/month/columns";

/**
 * The month grid's column order exists twice: as prose in the spec and as
 * `GRID_HEADER`. This file is where the two are compared, so a swap in either
 * one fails a test instead of waiting for a reviewer to notice.
 *
 * The spec speaks the labels a reader sees — "ISO week", "Location" — and the
 * code speaks the ids its cells use — `week`, `office`. The labels stay in the
 * spec and the bridge stays in `LABEL_TO_COLUMN`, so the translation has one
 * home and the product document still reads like one. Spelling the spec row in
 * code ids was the other option; it would have made the spec a schema table.
 *
 * `SPEC` is resolved from this file's location rather than `process.cwd()`: the
 * path then holds whether the suite is started from the repo root, from
 * `apps/tid`, or one file at a time.
 */

const SPEC = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.scratch/tid/spec.md");
const ROW_START = "| `/month/:year/:month` Month grid |";

/** §5's prose labels → the column each names. The two that differ are the bridge. */
const LABEL_TO_COLUMN: Record<string, GridHeaderColumn> = {
  Date: "date",
  "ISO week": "week",
  Type: "type",
  Start: "start",
  End: "end",
  Break: "break",
  Hours: "hours",
  Project: "project",
  Task: "task",
  Location: "office",
  Transport: "transport",
  Note: "note",
};

function specColumnLabels(): string[] {
  const line = readFileSync(SPEC, "utf8")
    .split("\n")
    .find((candidate) => candidate.startsWith(ROW_START));

  if (line === undefined) {
    throw new Error(
      `spec §5 has no row starting "${ROW_START}"; the month screen moved or was renamed`,
    );
  }

  // The list is the clause between "last day: " and the next sentence. Both
  // anchors live in this row, so a reworded neighbour fails with the line
  // quoted rather than quietly parsing an empty list.
  const clause = /last day: (.+?)\. Week subtotal/.exec(line)?.[1];

  if (clause === undefined) {
    throw new Error(`spec §5's month row lost its "last day: … . Week subtotal" clause:\n${line}`);
  }

  return clause.split(" · ");
}

describe("spec §5 column order", () => {
  it("matches GRID_HEADER, label for label", () => {
    const labels = specColumnLabels();
    const unknown = labels.filter((label) => !(label in LABEL_TO_COLUMN));

    expect(
      unknown,
      `spec §5 labels with no column in LABEL_TO_COLUMN: ${unknown.join(", ")}`,
    ).toEqual([]);

    const specColumns = labels.map((label) => LABEL_TO_COLUMN[label]);
    const codeColumns = GRID_HEADER.map((cell) => cell.column);
    const both = [
      `spec §5 labels:  ${labels.join(" · ")}`,
      `spec §5 columns: ${specColumns.join(" · ")}`,
      `GRID_HEADER:     ${codeColumns.join(" · ")}`,
    ].join("\n");

    expect(specColumns, both).toEqual(codeColumns);
  });
});
