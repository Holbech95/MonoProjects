import { computed } from "vue";

import { locale, setLocale, t, type Locale } from "../i18n";
import { useDatabaseStore } from "../stores/db";

/**
 * The one switch both the header and Settings use. The browser override is
 * written first, so the flip is instant and survives a reload even if the
 * settings write is refused; the server copy is what a fresh browser adopts.
 */
export function useLocale() {
  const store = useDatabaseStore();

  const current = computed(() => locale.value);
  const next = computed<Locale>(() => (locale.value === "en" ? "da" : "en"));

  async function switchTo(target: Locale): Promise<void> {
    setLocale(target);

    try {
      await store.saveSettings({ locale: target });
    } catch {
      // The switch already happened in this browser; the stored setting is the
      // fallback for a browser without the override, not the source of truth.
    }
  }

  function toggle(): Promise<void> {
    return switchTo(next.value);
  }

  return { locale: current, next, switchTo, toggle, t };
}
