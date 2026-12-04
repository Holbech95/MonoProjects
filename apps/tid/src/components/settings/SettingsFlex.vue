<script setup lang="ts">
import { computed, ref } from "vue";

import type { FlexReset } from "@monoprojects/tid-schema";
import { Button, Card, Checkbox, DurationInput, Field, Notice, Select } from "@monoprojects/ui";

import { useWriteStatus } from "../../composables/useWriteStatus";
import { t } from "../../i18n";
import { useDatabaseStore } from "../../stores/db";

const store = useDatabaseStore();
const settings = store.database!.settings;

const reset = ref<FlexReset>(settings.flex.reset);
const carryOver = ref(settings.flex.carryOver);
const target = ref<number | null>(settings.flex.targetMinutes);

const { message, tone, run } = useWriteStatus();

const resetOptions = computed(() => [
  { value: "never", label: t("flexReset.never") },
  { value: "monthly", label: t("flexReset.monthly") },
  { value: "quarterly", label: t("flexReset.quarterly") },
  { value: "calendar_year", label: t("flexReset.calendar_year") },
  { value: "vacation_year", label: t("flexReset.vacation_year") },
]);

async function save() {
  await run(
    () =>
      store.saveSettings({
        flex: {
          reset: reset.value,
          carryOver: carryOver.value,
          targetMinutes: target.value,
        },
      }),
    t("flexSettings.saved"),
  );
}
</script>

<template>
  <Card :title="t('flexSettings.card')">
    <p class="mb-4 text-sm text-[var(--ui-muted)]">{{ t("flexSettings.intro") }}</p>

    <div class="grid gap-4 sm:grid-cols-2">
      <Field :label="t('flexSettings.reset')" html-for="flex-reset">
        <Select id="flex-reset" v-model="reset" :options="resetOptions" />
      </Field>

      <Field
        :label="t('flexSettings.target')"
        :hint="t('flexSettings.targetHint')"
        html-for="flex-target"
      >
        <DurationInput id="flex-target" v-model="target" :min="-1440" />
      </Field>

      <div class="flex items-end">
        <Checkbox v-model="carryOver" :label="t('flexSettings.carry')" />
      </div>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center gap-3">
        <Button @click="save">{{ t("flexSettings.save") }}</Button>
        <Notice v-if="message" :tone="tone" :message="message" />
      </div>
    </template>
  </Card>
</template>
