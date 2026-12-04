import type { EntryInput, ISODate } from "@monoprojects/tid-schema";
import { computed, reactive, ref, type Ref } from "vue";

import { t } from "../i18n";
import { sameInput, toEntryInput } from "../lib/grid";
import { useDatabaseStore } from "../stores/db";

/**
 * The month grid's editing session.
 *
 * The server is the record, the draft map is what the table renders, and every
 * change is one debounced `PATCH`/`POST` per day (spec ticket 03 §1). Undo and
 * redo replay the *snapshots* they recorded, through the same write path, so an
 * undone edit lands in `db.json` exactly like the edit did — and so the change
 * log shows both, which is the truth about what happened.
 */

const DEBOUNCE_MS = 400;
const HISTORY_LIMIT = 50;

interface Op {
  date: ISODate;
  before: EntryInput | null;
  after: EntryInput | null;
}

interface Step {
  label: string;
  ops: Op[];
}

export type DaySession = ReturnType<typeof useDaySession>;

export function useDaySession() {
  const store = useDatabaseStore();

  /** Only dates touched in this session; everything else reads from the server. */
  const drafts = reactive(new Map<ISODate, EntryInput | null>());
  const undoStack = ref<Step[]>([]);
  const redoStack = ref<Step[]>([]);
  const error = ref("");
  const saving = ref(false);

  // Bookkeeping, deliberately not reactive: a render must not depend on them.
  const pending = new Map<ISODate, Step>();
  const timers = new Map<ISODate, number>();
  let chain: Promise<unknown> = Promise.resolve();
  let inFlight = 0;

  /** Serialises every write, so an undo can never overtake the edit it undoes. */
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = chain.then(task, task);
    chain = run.catch(() => undefined);
    return run;
  }

  function serverInput(date: ISODate): EntryInput | null {
    const entry = store.liveEntry(date);
    return entry ? toEntryInput(entry) : null;
  }

  function entryFor(date: ISODate): EntryInput | null {
    return drafts.has(date) ? (drafts.get(date) ?? null) : serverInput(date);
  }

  function clearTimer(date: ISODate): void {
    const timer = timers.get(date);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.delete(date);
    }
  }

  function refreshSaving(): void {
    saving.value = inFlight > 0 || pending.size > 0;
  }

  async function writeDay(date: ISODate, desired: EntryInput | null): Promise<void> {
    const entry = store.liveEntry(date);

    if (desired === null) {
      if (!entry) return;
      await store.deleteEntry(entry.id);
      return;
    }

    if (entry) {
      await store.patchEntry(date, desired);
      return;
    }

    await store.createEntry(desired);
  }

  function fail(step: Step, message: string): void {
    error.value = message;

    for (const op of step.ops) {
      clearTimer(op.date);
      pending.delete(op.date);
      drafts.delete(op.date);
    }

    refreshSaving();
  }

  interface Commit {
    side: "before" | "after";
    /** The stack the finished step is pushed onto (undo, or redo when undoing). */
    offer: Ref<Step[]>;
    /** An undo step also kills the redo branch; a replay must not. */
    clearRedo: boolean;
  }

  /**
   * The one write path. `persist`, a bulk fill and an undo/redo replay all come
   * here, so failure cleanup (timers, pending steps, drafts) exists in exactly
   * one place instead of three that drift.
   */
  async function commit(step: Step, options: Commit): Promise<void> {
    const ops = options.side === "before" ? [...step.ops].reverse() : [...step.ops];

    // The server refuses a work segment with no project (`projectId` min 1). A
    // fresh database has no projects, so a clicked "+" or a typed start would
    // otherwise come back as a zod path in a banner; say what to do instead.
    const missingProject = ops.some((op) => {
      const target = op[options.side];
      return target?.kind === "work" && target.segments.some((segment) => !segment.projectId);
    });

    if (missingProject) {
      fail(step, t("grid.needsProject"));
      return;
    }

    inFlight += 1;
    refreshSaving();

    try {
      for (const op of ops) {
        const target = op[options.side];

        if (sameInput(serverInput(op.date), target)) {
          drafts.set(op.date, target);
          continue;
        }

        await writeDay(op.date, target);
        drafts.set(op.date, target);
      }

      options.offer.value = [...options.offer.value, step].slice(-HISTORY_LIMIT);
      if (options.clearRedo) redoStack.value = [];
    } catch (cause) {
      fail(step, (cause as Error).message);
    } finally {
      inFlight -= 1;
      refreshSaving();
    }
  }

  function persist(step: Step): Promise<void> {
    return commit(step, { side: "after", offer: undoStack, clearRedo: true });
  }

  function flushDay(date: ISODate): void {
    clearTimer(date);

    const step = pending.get(date);
    if (!step) return;

    pending.delete(date);
    refreshSaving();
    void enqueue(() => persist(step));
  }

  function flush(): void {
    for (const date of [...pending.keys()]) flushDay(date);
  }

  function schedule(date: ISODate): void {
    clearTimer(date);
    timers.set(
      date,
      window.setTimeout(() => {
        timers.delete(date);
        flushDay(date);
      }, DEBOUNCE_MS),
    );
    refreshSaving();
  }

  /** Replace one day's entry. Consecutive edits inside one debounce are one step. */
  function edit(date: ISODate, next: EntryInput | null): void {
    const before = entryFor(date);

    if (sameInput(before, next)) return;

    drafts.set(date, next);
    error.value = "";

    const open = pending.get(date);

    if (open) {
      open.ops[0]!.after = next;
    } else {
      pending.set(date, { label: `Edit ${date}`, ops: [{ date, before, after: next }] });
    }

    schedule(date);
  }

  /** One action across many days — a fill — is one undo step. */
  function editMany(label: string, changes: Map<ISODate, EntryInput | null>): void {
    const ops: Op[] = [];

    for (const [date, after] of changes) {
      const before = entryFor(date);
      if (sameInput(before, after)) continue;

      clearTimer(date);
      pending.delete(date);
      drafts.set(date, after);
      ops.push({ date, before, after });
    }

    if (ops.length === 0) return;

    error.value = "";
    void enqueue(() => persist({ label, ops }));
  }

  /**
   * Undo must act on the finished stack: a debounced edit that is still queued
   * has not pushed its step yet, so popping first would undo the *previous*
   * edit and leave the newer one in place.
   */
  async function settled(): Promise<void> {
    flush();
    await chain;
  }

  async function undo(): Promise<void> {
    await settled();

    const step = undoStack.value.at(-1);
    if (!step) return;

    undoStack.value = undoStack.value.slice(0, -1);
    await enqueue(() => commit(step, { side: "before", offer: redoStack, clearRedo: false }));
  }

  async function redo(): Promise<void> {
    await settled();

    const step = redoStack.value.at(-1);
    if (!step) return;

    redoStack.value = redoStack.value.slice(0, -1);
    await enqueue(() => commit(step, { side: "after", offer: undoStack, clearRedo: false }));
  }

  /** Stop tracking a date, so the next render reads the server's row again. */
  function forget(date: ISODate): void {
    clearTimer(date);
    pending.delete(date);
    drafts.delete(date);
    refreshSaving();
  }

  const canUndo = computed(() => undoStack.value.length > 0);
  const canRedo = computed(() => redoStack.value.length > 0);

  return {
    entryFor,
    edit,
    editMany,
    undo,
    redo,
    flush,
    forget,
    canUndo,
    canRedo,
    saving,
    error,
  };
}
