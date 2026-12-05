import type { MessageKey } from "../../i18n";
import type { GridColumn } from "../../lib/grid";

/**
 * The month table's column model: the order the header prints, the index every
 * cell's `data-c` and the keyboard navigation read, and the slots an absence
 * row borrows from a work row.
 *
 * It lives beside the grid because its labels are the table's own copy. The
 * cell model in `lib/grid.ts` knows what a cell holds, not what it is called.
 */

/** A column that renders a cell. `fraction` and `reason` reuse another column's slot. */
export type GridCellColumn = Exclude<GridColumn, "fraction" | "reason">;

export interface GridHeaderCell {
  column: "date" | "week" | GridCellColumn;
  label: MessageKey;
  numeric: boolean;
}

/**
 * One row's columns in the order they render. The header prints this list in
 * order, and every cell's `data-c` and the keyboard's index→column map take
 * their index from it, so a column's header and its cells cannot disagree. The
 * cells themselves are still written in template order: this list fixes the
 * index each one uses, not the number of `<TableCell>`s a row renders.
 *
 * `Type` comes before the times because it decides what the rest of the row
 * means: switching it re-shapes only the cells to its right.
 */
export const GRID_HEADER = [
  { column: "date", label: "grid.date", numeric: false },
  { column: "week", label: "grid.week", numeric: true },
  { column: "type", label: "grid.chipType", numeric: false },
  { column: "start", label: "grid.start", numeric: false },
  { column: "end", label: "grid.end", numeric: false },
  { column: "break", label: "grid.break", numeric: false },
  { column: "hours", label: "grid.hours", numeric: true },
  { column: "project", label: "grid.project", numeric: false },
  { column: "task", label: "grid.task", numeric: false },
  { column: "office", label: "grid.location", numeric: false },
  { column: "transport", label: "grid.transport", numeric: false },
  { column: "note", label: "grid.note", numeric: false },
] as const satisfies readonly GridHeaderCell[];

/** The columns the table renders, taken from the list that orders them. */
export type GridHeaderColumn = (typeof GRID_HEADER)[number]["column"];

/** The header's columns per column; a cell and its header share an index. */
export const GRID_COLUMN = Object.fromEntries(
  GRID_HEADER.map((cell, index) => [cell.column, index]),
) as Record<GridHeaderColumn, number>;

/** Data columns, excluding the unlabelled actions column. */
export const GRID_COLUMN_COUNT = GRID_HEADER.length;

/** Date and Wk print no cell: they are read, never edited. */
function isReadOnly(column: GridHeaderColumn): column is "date" | "week" {
  return column === "date" || column === "week";
}

/** The leading read-only columns a week band's label spans. */
export const GRID_READONLY_COUNT = GRID_HEADER.filter((cell) => isReadOnly(cell.column)).length;

/**
 * An absence row keeps the work row's slots, named for what they hold there:
 * the type in the Type column, the fraction where Start is, the reason across
 * End and Break, the note where it always was.
 */
export const ABSENCE_COLUMN: Record<"type" | "fraction" | "reason" | "note", number> = {
  type: GRID_COLUMN.type,
  fraction: GRID_COLUMN.start,
  reason: GRID_COLUMN.end,
  note: GRID_COLUMN.note,
};

/** `ABSENCE_COLUMN` reversed: the column an absence row renders at an index. */
const ABSENCE_COLUMN_AT = Object.fromEntries(
  Object.entries(ABSENCE_COLUMN).map(([column, index]) => [index, column]),
) as Partial<Record<number, GridColumn>>;

export function cellColumn(index: number, kind: "work" | "absence" | null): GridColumn | null {
  if (kind === "absence") return ABSENCE_COLUMN_AT[index] ?? null;

  const cell = GRID_HEADER.at(index);
  if (cell === undefined || isReadOnly(cell.column)) return null;

  return cell.column;
}
