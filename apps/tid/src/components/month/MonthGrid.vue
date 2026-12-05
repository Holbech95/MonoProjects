<script setup lang="ts">
import {
  dayNormMinutes,
  dayTotals,
  type EntryInput,
  formatMinutes,
  isoWeek,
  isWeekend,
  type ISODate,
  monthDates,
  sumTotals,
  toISODate,
} from "@monoprojects/tid-schema";
import { IconButton, Table, TableCell, TableHeader, TableRow } from "@monoprojects/ui";
import { computed, ref, watch } from "vue";

import type { DaySession } from "../../composables/useDaySession";
import { t } from "../../i18n";
import { breakRuleOn } from "../../lib/calc";
import { formatDay, formatShortDay } from "../../lib/format";
import {
  blankWorkEntry,
  gridDefaults,
  readCell,
  withBreakResolved,
  writeCell,
} from "../../lib/grid";
import { useDatabaseStore } from "../../stores/db";
import { cellColumn, GRID_COLUMN_COUNT, GRID_HEADER, GRID_READONLY_COUNT } from "./columns";
import DayHistory from "./DayHistory.vue";
import DayRow from "./DayRow.vue";

const props = defineProps<{
  year: number;
  month: number;
  session: DaySession;
}>();

const store = useDatabaseStore();

const days = computed(() => monthDates(props.year, props.month));

const settings = computed(() => store.database!.settings);
const holidays = computed(() => store.database!.holidays);
const holidayOf = (date: ISODate) => holidays.value.find((row) => row.date === date) ?? null;

/** Today in local time — `toISOString` would call 00:30 in Jutland yesterday. */
const today = toISODate(new Date(new Date().getTime() - new Date().getTimezoneOffset() * 60_000));

const normFor = (date: ISODate) => dayNormMinutes(settings.value, date, holidays.value);

const breakRuleFor = (date: ISODate) => breakRuleOn(settings.value, date);

const defaults = computed(() => gridDefaults(store.database!));
const offices = computed(() => store.database?.offices ?? []);

// ── layout state ───────────────────────────────────────────
const collapsedWeeks = ref(new Set<string>());
const expandedDays = ref(new Set<ISODate>());
const historyDate = ref<ISODate | null>(null);

function toggleWeek(key: string): void {
  const next = new Set(collapsedWeeks.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  collapsedWeeks.value = next;

  // The selection is stored as row numbers, so hiding or showing rows makes it
  // point at the wrong days.
  selection.value = null;
}

function toggleDay(date: ISODate): void {
  const next = new Set(expandedDays.value);
  if (next.has(date)) next.delete(date);
  else next.add(date);
  expandedDays.value = next;
  selection.value = null;
}

function openDay(date: ISODate): void {
  if (expandedDays.value.has(date)) return;

  const next = new Set(expandedDays.value);
  next.add(date);
  expandedDays.value = next;
  selection.value = null;
}

const weeks = computed(() => {
  const groups: {
    key: string;
    week: number;
    days: ISODate[];
    totals: ReturnType<typeof sumTotals>;
    label: string;
  }[] = [];

  for (const date of days.value) {
    const { year, week } = isoWeek(date);
    const key = `${year}-${week}`;
    const open = groups.at(-1);

    if (open?.key === key) open.days.push(date);
    else groups.push({ key, week, days: [date], totals: sumTotals([]), label: "" });
  }

  for (const group of groups) {
    group.totals = sumTotals(
      group.days.map((date) => {
        const entry = props.session.entryFor(date);

        // Rule 5: a future date with nothing on it does not count towards the
        // balance. Its norm is still what the band's days expect, so the Norm
        // column keeps it — the same way a vacation day keeps its norm while
        // contributing nothing to the balance.
        if (entry === null && date > today) {
          return { worked: 0, norm: normFor(date), balance: 0 };
        }

        return dayTotals(entry, normFor(date));
      }),
    );
    group.label = rangeLabel(group.days);
  }

  return groups;
});

interface RenderedDay {
  date: ISODate;
  mainRow: number;
}

/** Row numbers must match the `data-r` a `DayRow` renders, so both read this. */
const rendered = computed<RenderedDay[]>(() => {
  const rows: RenderedDay[] = [];
  let row = 0;

  for (const week of weeks.value) {
    if (collapsedWeeks.value.has(week.key)) continue;

    for (const date of week.days) {
      rows.push({ date, mainRow: row });
      row += 1;

      const entry = props.session.entryFor(date);
      if (expandedDays.value.has(date) && entry?.kind === "work") {
        row += entry.segments.length;
      }
    }
  }

  return rows;
});

const rowOf = computed(() => new Map(rendered.value.map((day) => [day.date, day.mainRow])));

/** The summary band: the label, then worked · norm · balance, then filler. */
const SUMMARY_FIGURES = 3;
const SUMMARY_FIGURE_SPAN = 2;
/** The rest of the row, through the unlabelled actions column. */
const SUMMARY_FILLER_SPAN =
  GRID_COLUMN_COUNT + 1 - GRID_READONLY_COUNT - SUMMARY_FIGURES * SUMMARY_FIGURE_SPAN;

function rangeLabel(range: ISODate[]): string {
  // A month that starts on a Sunday (or ends on a Monday) has a one-day edge
  // band; naming the same day twice reads like a bug.
  if (range.length === 1) return formatShortDay(range[0]!);

  return `${formatShortDay(range[0]!)} – ${formatShortDay(range.at(-1)!)}`;
}

const dayLabel = formatDay;

function isThin(date: ISODate): boolean {
  if (props.session.entryFor(date) !== null) return false;
  if (isWeekend(date)) return true;

  // A holiday with a norm of its own (a half day) is a working day: it gets a
  // full row so its norm can be met. Only a free day collapses.
  const holiday = holidayOf(date);
  return holiday !== null && holiday.normMinutes === 0;
}

function createDay(date: ISODate): void {
  props.session.edit(
    date,
    blankWorkEntry({
      date,
      norm: normFor(date),
      break: breakRuleFor(date),
      defaults: defaults.value,
      offices: offices.value,
    }),
  );
}

// ── keyboard: cells, ranges and fills ──────────────────────
const gridEl = ref<HTMLElement | null>(null);
const selection = ref<{ row: number; column: number; to: number } | null>(null);
let extending = false;

const rowPlan = computed(() => {
  const map = new Map<number, { date: ISODate; segment: number }>();

  for (const day of rendered.value) {
    map.set(day.mainRow, { date: day.date, segment: 0 });

    const entry = props.session.entryFor(day.date);
    if (expandedDays.value.has(day.date) && entry?.kind === "work") {
      entry.segments.forEach((_, index) =>
        map.set(day.mainRow + 1 + index, { date: day.date, segment: index }),
      );
    }
  }

  return map;
});

function cellAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof HTMLElement ? target.closest<HTMLElement>("[data-r][data-c]") : null;
}

function focusable(cell: HTMLElement): HTMLElement | null {
  return cell.querySelector<HTMLElement>("input, button, [tabindex]");
}

function cellOf(row: number, column: number): HTMLElement | null {
  return gridEl.value?.querySelector<HTMLElement>(`[data-r="${row}"][data-c="${column}"]`) ?? null;
}

function focusCell(row: number, column: number): boolean {
  const cell = cellOf(row, column);
  const target = cell ? focusable(cell) : null;

  if (!target) return false;

  target.focus();
  return true;
}

/** Walk rows in one column until a cell exists — sub-rows skip columns. */
function moveRows(row: number, column: number, delta: number): boolean {
  for (let step = 1; step <= 60; step += 1) {
    if (focusCell(row + delta * step, column)) return true;
  }

  return false;
}

function moveColumns(row: number, delta: number): boolean {
  const cells = [
    ...(gridEl.value?.querySelectorAll<HTMLElement>(`[data-r="${row}"][data-c]`) ?? []),
  ]
    .filter((cell) => focusable(cell) !== null)
    .sort((left, right) => Number(left.dataset.c) - Number(right.dataset.c));

  const active =
    document.activeElement instanceof HTMLElement ? cellAt(document.activeElement) : null;
  const current = Number(active?.dataset.c ?? Number.NaN);
  const next = cells[cells.findIndex((cell) => Number(cell.dataset.c) === current) + delta];

  if (!next) return false;

  focusable(next)?.focus();
  return true;
}

function caretAtEdge(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLInputElement)) return true;
  if (target.type === "time" || target.type === "color") return true;

  const start = target.selectionStart ?? 0;
  const end = target.selectionEnd ?? 0;

  return key === "ArrowLeft"
    ? start === 0 && end === 0
    : start === target.value.length && end === target.value.length;
}

/** A selection's rows, whichever end of it was clicked first. */
function bounds(range: { row: number; to: number }): { from: number; to: number } {
  return { from: Math.min(range.row, range.to), to: Math.max(range.row, range.to) };
}

function onFocusIn(event: FocusEvent): void {
  const cell = cellAt(event.target);
  if (!cell) return;

  const row = Number(cell.dataset.r);
  const column = Number(cell.dataset.c);

  if (extending && selection.value?.column === column) {
    selection.value = { ...selection.value, to: row };
    return;
  }

  // Focus inside the range keeps it: closing a Select puts focus back on its
  // trigger, and that focusin used to collapse the range the user had just
  // drawn — leaving Ctrl+Enter a single row to fill.
  const active = selection.value;
  if (active !== null && active.column === column) {
    const { from, to } = bounds(active);
    if (row >= from && row <= to) return;
  }

  selection.value = { row, column, to: row };
}

function onMousedown(event: MouseEvent): void {
  if (!event.shiftKey) return;

  const cell = cellAt(event.target);
  if (!cell || !selection.value || selection.value.column !== Number(cell.dataset.c)) return;

  extending = true;
  selection.value = { ...selection.value, to: Number(cell.dataset.r) };
  queueMicrotask(() => {
    extending = false;
  });
}

function extendSelection(row: number, column: number, delta: number): void {
  for (let step = 1; step <= 60; step += 1) {
    const cell = cellOf(row + delta * step, column);
    if (!cell) continue;

    selection.value = { row, column, to: row + delta * step };
    return;
  }
}

function onKeydown(event: KeyboardEvent): void {
  const cell = cellAt(event.target);
  if (!cell) return;

  const row = Number(cell.dataset.r);
  const column = Number(cell.dataset.c);

  // A select trigger or icon button owns its own Enter/Space/arrows.
  if (event.target instanceof HTMLElement && event.target.closest("button")) return;

  if (event.key === "Enter") {
    event.preventDefault();
    moveRows(row, column, event.shiftKey ? -1 : 1);
    return;
  }

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const delta = event.key === "ArrowDown" ? 1 : -1;

    if (event.shiftKey) {
      extendSelection(row, column, delta);
      extending = true;
    }

    moveRows(row, column, delta);
    extending = false;
    return;
  }

  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    if (!caretAtEdge(event.target, event.key)) return;

    event.preventDefault();
    moveColumns(row, event.key === "ArrowRight" ? 1 : -1);
  }
}

/**
 * The two grid-wide shortcuts, taken on the way down. A Select trigger opens
 * its menu on Enter, so the trigger must not see Ctrl+Enter before the grid
 * does: filling a range of Type cells is the grid's key, not the control's.
 */
function onShortcut(event: KeyboardEvent): void {
  const mod = event.ctrlKey || event.metaKey;
  if (!mod) return;

  // The grid's keys are its cells' keys: the week toggle, the thin rows' `＋`
  // and the history drawer live in this container too, and must not fill or
  // copy the table behind them.
  if (cellAt(event.target) === null) return;

  if (event.key === "Enter") {
    event.preventDefault();
    event.stopPropagation();
    fillSelection();
    return;
  }

  if (event.key.toLowerCase() === "d") {
    event.preventDefault();
    event.stopPropagation();
    copyPrevious();
  }
}

/** Ctrl+Enter: the anchor cell's value, written down the selected range. */
function fillSelection(): void {
  const anchor = selection.value;
  if (!anchor) return;

  const { from, to } = bounds(anchor);
  if (from === to) return;

  const source = rowPlan.value.get(anchor.row);
  if (!source) return;

  const column = cellColumn(anchor.column, kindOf(source.date));
  if (!column) return;

  // An empty day has nothing to spread — only an empty *value* is not the same
  // thing: "no task" and a duration-only Start read as null too, and filling
  // null down a range is how those cells are cleared.
  const entry = props.session.entryFor(source.date);
  if (entry === null) return;

  const value = readCell(entry, source.segment, column) as string | number | null;

  const working = new Map<ISODate, EntryInput | null>();

  for (let row = from; row <= to; row += 1) {
    const plan = rowPlan.value.get(row);
    if (!plan) continue;

    const current = working.has(plan.date)
      ? (working.get(plan.date) ?? null)
      : props.session.entryFor(plan.date);

    // Clearing a null down the range only clears rows that have something to
    // clear: `writeCell` would otherwise seed an empty day with a full
    // 08:00–16:00 row, and "no task" would book eight hours.
    if (current === null && value === null) continue;

    working.set(
      plan.date,
      writeCell(current, plan.segment, column, value, {
        date: plan.date,
        norm: normFor(plan.date),
        break: breakRuleFor(plan.date),
        defaults: defaults.value,
        offices: offices.value,
      }),
    );
  }

  props.session.editMany(`Fill ${column}`, working);
}

/** Ctrl+D: the previous day's row, kept on this date. */
function copyPrevious(): void {
  const anchor = selection.value;
  if (!anchor) return;

  // "This date" is the cell that has focus, not the range's anchor. A range is
  // kept while focus moves inside it (see `onFocusIn`), so the anchor can be
  // rows away from where the user is — and copying a whole day onto a date
  // nobody is looking at is a silent wrong write.
  const focused =
    document.activeElement instanceof HTMLElement ? cellAt(document.activeElement) : null;
  const row = focused ? Number(focused.dataset.r) : anchor.row;

  const source = rowPlan.value.get(row);
  if (!source) return;

  const index = rendered.value.findIndex((day) => day.date === source.date);
  const previous = rendered.value[index - 1];
  if (!previous) return;

  const entry = props.session.entryFor(previous.date);
  if (!entry) return;

  const copy = JSON.parse(JSON.stringify(entry)) as EntryInput;
  copy.date = source.date;

  // The copy lands on different times, so its break is resolved for those
  // times: copying a 08:00–16:00 day onto a 08:00–13:00 one must read 5:00,
  // not the 30-minute deduction the source carried.
  const settled =
    copy.kind === "work" ? withBreakResolved(copy, entry, breakRuleFor(copy.date)) : copy;

  props.session.edit(source.date, settled);
}

function kindOf(date: ISODate): "work" | "absence" | null {
  const entry = props.session.entryFor(date);
  if (!entry) return null;
  return entry.kind === "work" ? "work" : "absence";
}

watch(
  () => [props.year, props.month],
  () => {
    collapsedWeeks.value = new Set();
    expandedDays.value = new Set();
    selection.value = null;
  },
);
</script>

<template>
  <div ref="gridEl" data-grid class="flex flex-col gap-1" @keydown.capture="onShortcut">
    <Table>
      <thead>
        <tr>
          <TableHeader v-for="cell in GRID_HEADER" :key="cell.column" dense :numeric="cell.numeric">
            {{ t(cell.label) }}
          </TableHeader>
          <TableHeader dense><span class="sr-only">{{ t("common.actions") }}</span></TableHeader>
        </tr>
      </thead>
      <tbody @keydown="onKeydown" @focusin="onFocusIn" @mousedown="onMousedown">
        <template v-for="week in weeks" :key="week.key">
          <template v-if="!collapsedWeeks.has(week.key)">
            <template v-for="date in week.days" :key="date">
              <TableRow v-if="isThin(date)" variant="muted">
                <TableCell dense>
                  <span class="whitespace-nowrap font-medium">{{ dayLabel(date) }}</span>
                  <span v-if="holidayOf(date)" class="ml-1 text-xs">{{
                    holidayOf(date)?.name
                  }}</span>
                </TableCell>
                <TableCell dense numeric>
                  <span class="text-xs">{{ week.week }}</span>
                </TableCell>
                <TableCell dense :colspan="GRID_COLUMN_COUNT - GRID_READONLY_COUNT">
                  <span class="text-xs">{{
                    holidayOf(date) ? t("grid.holiday") : t("grid.weekend")
                  }}</span>
                </TableCell>
                <TableCell dense>
                  <div class="flex justify-end">
                    <IconButton :label="t('grid.logTime')" size="sm" @click="createDay(date)">
                      <span aria-hidden="true" class="text-sm leading-none">＋</span>
                    </IconButton>
                  </div>
                </TableCell>
              </TableRow>

              <DayRow
                v-else
                :date="date"
                :entry="session.entryFor(date)"
                :norm="normFor(date)"
                :break-rule="breakRuleFor(date)"
                :holiday-name="holidayOf(date)?.name ?? null"
                :today="today"
                :main-row="rowOf.get(date) ?? 0"
                :expanded="expandedDays.has(date)"
                :defaults="defaults"
                :selection="selection"
                @edit="session.edit(date, $event)"
                @toggle="toggleDay(date)"
                @expand="openDay(date)"
                @remove="session.edit(date, null)"
                @history="historyDate = date"
              />
            </template>
          </template>

          <TableRow variant="summary">
            <TableCell dense :colspan="GRID_READONLY_COUNT">
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded-[var(--ui-radius)] text-left text-xs font-semibold uppercase tracking-wide hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)]"
                :aria-expanded="!collapsedWeeks.has(week.key)"
                @click="toggleWeek(week.key)"
              >
                <span aria-hidden="true">{{ collapsedWeeks.has(week.key) ? "▸" : "▾" }}</span>
                {{ t("grid.weekLabel", { week: week.week, range: week.label }) }}
              </button>
            </TableCell>
            <TableCell dense :colspan="SUMMARY_FIGURE_SPAN" numeric>{{
              t("grid.weekWorked", { value: formatMinutes(week.totals.worked) })
            }}</TableCell>
            <TableCell dense :colspan="SUMMARY_FIGURE_SPAN" numeric>{{
              t("grid.weekNorm", { value: formatMinutes(week.totals.norm) })
            }}</TableCell>
            <TableCell
              dense
              :colspan="SUMMARY_FIGURE_SPAN"
              numeric
              :class="
                week.totals.balance < 0
                  ? 'text-[var(--ui-danger)]'
                  : week.totals.balance > 0
                    ? 'text-[var(--ui-success)]'
                    : 'text-[var(--ui-muted)]'
              "
            >
              {{
                t("grid.weekBalance", {
                  value: `${week.totals.balance > 0 ? "+" : ""}${formatMinutes(week.totals.balance)}`,
                })
              }}
            </TableCell>
            <TableCell dense :colspan="SUMMARY_FILLER_SPAN"></TableCell>
          </TableRow>
        </template>
      </tbody>
    </Table>

    <p class="text-xs text-[var(--ui-muted)]">{{ t("grid.help") }}</p>

    <DayHistory
      v-if="historyDate"
      :date="historyDate"
      @close="historyDate = null"
      @restore="session.edit(historyDate, $event)"
      @restored="session.forget(historyDate)"
    />
  </div>
</template>
