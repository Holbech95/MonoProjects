import { ref } from "vue";

export type WriteTone = "success" | "danger";

/**
 * One save action, one visible outcome. Every settings form reports through
 * this so a failed write always shows the server's own message instead of a
 * generic "something went wrong".
 */
export function useWriteStatus() {
  const message = ref("");
  const tone = ref<WriteTone>("success");

  async function run(action: () => Promise<unknown>, success = "Saved."): Promise<boolean> {
    try {
      await action();
      tone.value = "success";
      message.value = success;
      return true;
    } catch (error) {
      tone.value = "danger";
      message.value = (error as Error).message;
      return false;
    }
  }

  return { message, tone, run };
}
