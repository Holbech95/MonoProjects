import { ref } from "vue";

export interface RowFeedback {
  tone: "success" | "danger";
  message: string;
}

/**
 * Per-row save feedback and the two-step delete confirmation shared by the
 * catalogue tabs. A destroy that cannot be undone gets a second click, and the
 * server's refusal (409 with a count) lands on the row that caused it.
 */
export function useRowFeedback() {
  const feedback = ref<Record<string, RowFeedback>>({});
  const pending = ref<string | null>(null);

  function report(id: string, tone: RowFeedback["tone"], message: string): void {
    feedback.value = { ...feedback.value, [id]: { tone, message } };
  }

  async function attempt(
    id: string,
    action: () => Promise<unknown>,
    success = "Saved.",
  ): Promise<boolean> {
    try {
      await action();
      report(id, "success", success);
      return true;
    } catch (error) {
      report(id, "danger", (error as Error).message);
      return false;
    }
  }

  function armed(id: string): boolean {
    return pending.value === id;
  }

  /** First call arms the row; the next call on the same row clears it and returns true. */
  function arm(id: string): boolean {
    if (pending.value === id) {
      pending.value = null;
      return true;
    }

    pending.value = id;
    return false;
  }

  return { feedback, report, attempt, armed, arm };
}
