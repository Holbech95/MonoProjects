import { ref, watch } from "vue";

export type ColourMode = "light" | "dark" | "system";

const STORAGE_KEY = "example-app:mode";
const ORDER: ColourMode[] = ["system", "light", "dark"];

function initialMode(): ColourMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    /* storage unavailable */
  }

  return "system";
}

export const colourMode = ref<ColourMode>(initialMode());

watch(
  colourMode,
  (mode) => {
    document.documentElement.dataset.mode = mode;

    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      /* storage unavailable */
    }
  },
  { flush: "sync" },
);

export function cycleColourMode(): void {
  const next = ORDER[(ORDER.indexOf(colourMode.value) + 1) % ORDER.length];
  colourMode.value = next ?? "system";
}
