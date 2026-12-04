<script setup lang="ts">
import { ref } from "vue";

import type { FlexReset } from "@monoprojects/tid-schema";
import { Button, Card, Checkbox, DurationInput, Field, Notice, Select } from "@monoprojects/ui";

import { useWriteStatus } from "../../composables/useWriteStatus";
import { useDatabaseStore } from "../../stores/db";

const store = useDatabaseStore();
const settings = store.database!.settings;

const reset = ref<FlexReset>(settings.flex.reset);
const carryOver = ref(settings.flex.carryOver);
const target = ref<number | null>(settings.flex.targetMinutes);

const { message, tone, run } = useWriteStatus();

const resetOptions = [
  { value: "never", label: "Never" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "calendar_year", label: "Calendar year" },
  { value: "vacation_year", label: "Vacation year" },
];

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
    "Flex settings saved.",
  );
}
</script>

<template>
  <Card title="Flex">
    <p class="mb-4 text-sm text-[var(--ui-muted)]">
      Flex is worked minus norm. A reset only zeroes the running balance at the period boundary;
      corrections stay dated in the history.
    </p>

    <div class="grid gap-4 sm:grid-cols-2">
      <Field label="Reset period" html-for="flex-reset">
        <Select id="flex-reset" v-model="reset" :options="resetOptions" />
      </Field>

      <Field
        label="Target balance"
        hint="Optional target in h:mm. Leave empty for no target."
        html-for="flex-target"
      >
        <DurationInput id="flex-target" v-model="target" :min="-1440" />
      </Field>

      <div class="flex items-end">
        <Checkbox v-model="carryOver" label="Carry the balance across resets" />
      </div>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center gap-3">
        <Button @click="save">Save flex</Button>
        <Notice v-if="message" :tone="tone" :message="message" />
      </div>
    </template>
  </Card>
</template>
