/**
 * Fractional-day formatting with nothing browser-specific, so the hand-check
 * script can print a lot's days without loading the app's i18n layer.
 */

/** `2.08`, `5`, `0.5` — days are fractional, never a clock string. */
export function formatDays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}
