import type { AbsenceKind, ChangeRecord, VacationLot } from "@monoprojects/tid-schema";
import { ref } from "vue";

import da from "./da";
import en, { type MessageKey } from "./en";

export type Locale = "en" | "da";
export type { MessageKey };

/** A plural key is called without its suffix: `home.unlogged` covers `.one`/`.other`. */
type PluralKey<K> = K extends `${infer Base}.one` ? Base : never;
export type MessageKeyOrPlural = MessageKey | PluralKey<MessageKey>;

const DICTIONARIES: Record<Locale, Record<string, string>> = { en, da };
const STORAGE_KEY = "tid:locale";

/**
 * One exhaustive map per domain union, so a new absence kind or lot kind is a
 * compile error here instead of a `type.` prefix leaking onto the page.
 */
const TYPE_KEYS: Record<AbsenceKind | "work", MessageKey> = {
  work: "type.work",
  vacation: "type.vacation",
  special_leave: "type.special_leave",
  sick: "type.sick",
  flex_off: "type.flex_off",
};

const ACTION_KEYS: Record<ChangeRecord["action"], MessageKey> = {
  create: "history.action.create",
  update: "history.action.update",
  delete: "history.action.delete",
};

const LOT_KEYS: Record<VacationLot["kind"], MessageKey> = {
  statutory: "lotKind.statutory",
  special: "lotKind.special",
  carried: "lotKind.carried",
};

function isLocale(value: string | null): value is Locale {
  return value === "en" || value === "da";
}

/** The browser's own override, if it has one. Private mode throws, so guard. */
function storedLocale(): Locale | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

export const locale = ref<Locale>(storedLocale() ?? "en");

export function setLocale(next: Locale, persist = true): void {
  locale.value = next;

  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* private mode: the choice lasts this session */
    }
  }

  if (typeof document !== "undefined") document.documentElement.lang = next;
}

/**
 * The stored preference wins over `settings.locale` — but only when the browser
 * has one. Otherwise the setting is adopted so a fresh browser starts in the
 * language the file was saved with.
 */
export function adoptSettingsLocale(settingsLocale: Locale): void {
  if (storedLocale() === null) setLocale(settingsLocale, false);
}

/**
 * `t("home.unlogged", { count })` picks `home.unlogged.one` / `.other` when the
 * dictionary has them, then fills `{placeholders}`. A missing key returns the
 * key itself and warns in dev, so a gap is visible rather than silently English.
 */
export function t(key: MessageKeyOrPlural, params?: Record<string, string | number>): string {
  const dictionary = DICTIONARIES[locale.value];
  const plural =
    params && typeof params.count === "number"
      ? `${key}.${params.count === 1 ? "one" : "other"}`
      : null;
  const template =
    (plural !== null ? dictionary[plural] : undefined) ??
    dictionary[key] ??
    (en as Record<string, string>)[key];

  if (template === undefined) {
    if (import.meta.env.DEV) console.warn(`i18n: missing key "${key}"`);
    return key;
  }

  if (!params) return template;

  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}

/** The kinds a row can be, in the order the type picker offers them. */
export const absenceKinds = Object.keys(TYPE_KEYS) as (AbsenceKind | "work")[];

/** One lookup for every domain union: unknown values read as themselves. */
function tLookup(map: Record<string, MessageKey>, value: string): string {
  const key = (map as Record<string, MessageKey | undefined>)[value];
  return key === undefined ? value : t(key);
}

/** `t("type.work")` for a row kind. */
export function tKind(kind: string): string {
  return tLookup(TYPE_KEYS, kind);
}

/** `t("history.action.update")` for a change-log action. */
export function tAction(action: string): string {
  return tLookup(ACTION_KEYS, action);
}

/** `t("lotKind.special")` for a vacation lot kind. */
export function tLotKind(kind: string): string {
  return tLookup(LOT_KEYS, kind);
}

// Set on load as well as on switch, so the document language matches the
// dictionary the first paint uses.
if (typeof document !== "undefined") document.documentElement.lang = locale.value;

/** Locale-aware `Intl` tag: dates and plurals follow the switch too. */
export function localeTag(): string {
  return locale.value === "da" ? "da-DK" : "en-GB";
}
