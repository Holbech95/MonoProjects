<script setup lang="ts">
import { computed, onMounted, watchEffect } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";

import { Badge, Button } from "@monoprojects/ui";

import { useLocale } from "./composables/useLocale";
import { adoptSettingsLocale, localeTag, t } from "./i18n";
import { useDatabaseStore } from "./stores/db";
import { colourMode, cycleColourMode } from "./theme";

const store = useDatabaseStore();
const route = useRoute();
const { locale, next, toggle } = useLocale();

const now = new Date();
const monthLink = `/month/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}`;
const yearLink = `/year/${now.getFullYear()}`;

const isMock = computed(() => store.mode === "mock");
// The month grid is thirteen columns wide; the other screens stay a column.
const wide = computed(() => route.meta.wide === true);

const modeLabel = computed(
  () =>
    ({
      system: t("theme.system"),
      light: t("theme.light"),
      dark: t("theme.dark"),
    })[colourMode.value],
);

const links = computed(() => [
  { to: "/", label: t("nav.home") },
  { to: monthLink, label: t("nav.month") },
  { to: yearLink, label: t("nav.year") },
  { to: "/vacation", label: t("nav.vacation") },
  { to: "/flex", label: t("nav.flex") },
  { to: "/skat", label: t("nav.skat") },
  { to: "/settings", label: t("nav.settings") },
]);

/** The button names the language you would get, not the one you are in. */
const switchLabel = computed(() =>
  t("app.switchLanguage", {
    language: next.value === "da" ? t("language.da") : t("language.en"),
  }),
);
const switchText = computed(() => (next.value === "da" ? "DA" : "EN"));

// The tab title is a string like any other, so it flips with the switch.
watchEffect(() => {
  document.title = t("app.title");
});

onMounted(async () => {
  await store.load();

  // `settings.locale` is the fallback: a browser with its own override keeps it.
  if (store.database) adoptSettingsLocale(store.database.settings.locale);
});
</script>

<template>
  <div class="min-h-screen" :lang="localeTag()">
    <header
      class="border-b border-[var(--ui-border)] bg-[var(--ui-surface)]"
      :class="isMock ? 'border-t-4 border-t-[var(--ui-warning)]' : ''"
    >
      <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-6 py-3">
        <RouterLink to="/" class="text-lg font-bold tracking-tight text-[var(--ui-fg)]">
          tid
        </RouterLink>
        <Badge v-if="isMock" tone="warning">{{ t("app.mockBadge") }}</Badge>
        <nav :aria-label="t('app.mainNav')" class="flex flex-wrap gap-1">
          <RouterLink
            v-for="link in links"
            :key="link.to"
            :to="link.to"
            class="rounded-[var(--ui-radius)] px-3 py-2 text-sm font-medium text-[var(--ui-muted)] hover:bg-[var(--ui-bg)] hover:text-[var(--ui-fg)]"
            active-class="bg-[var(--ui-bg)] text-[var(--ui-fg)]"
          >
            {{ link.label }}
          </RouterLink>
        </nav>
        <div class="ml-auto flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            :title="switchLabel"
            :aria-label="switchLabel"
            @click="toggle()"
          >
            {{ switchText }}
          </Button>
          <Button variant="secondary" size="sm" @click="cycleColourMode()">
            {{ modeLabel }}
          </Button>
        </div>
      </div>
    </header>
    <main class="mx-auto px-6 py-8" :class="wide ? 'max-w-[1600px]' : 'max-w-5xl'">
      <RouterView />
    </main>
  </div>
</template>
