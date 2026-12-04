<script setup lang="ts">
import { computed, ref, watch } from "vue";

import TextInput from "./TextInput.vue";

const model = defineModel<string>({ default: "#0f766e" });

const props = withDefaults(
  defineProps<{
    id?: string;
    name?: string;
    disabled?: boolean;
    invalid?: boolean;
  }>(),
  { id: undefined, name: undefined, disabled: false, invalid: false },
);

const HEX = /^#[0-9a-fA-F]{6}$/;
const FALLBACK = "#000000";

const text = ref(model.value);
const problem = ref("");

watch(model, (value) => {
  const typed = text.value.trim();
  if (typed.toLowerCase() === value.toLowerCase()) return;
  text.value = value;
  problem.value = "";
});

const swatch = computed(() => (HEX.test(model.value) ? model.value : FALLBACK));
const showProblem = computed(() => problem.value || (props.invalid ? " " : ""));

function emitColour(value: string) {
  const trimmed = value.trim();

  if (!HEX.test(trimmed)) {
    problem.value = "Use a #rrggbb colour";
    return;
  }

  problem.value = "";
  text.value = trimmed;
  model.value = trimmed;
}

function onText(value: string) {
  text.value = value;
  emitColour(value);
}

function onPicker(event: Event) {
  emitColour((event.target as HTMLInputElement).value);
}
</script>

<template>
  <div class="flex flex-col gap-1">
    <div class="flex items-center gap-2">
      <input
        type="color"
        :value="swatch"
        :disabled="disabled"
        aria-label="Pick a colour"
        class="h-10 w-12 shrink-0 cursor-pointer rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-[var(--ui-surface)] p-1 disabled:cursor-not-allowed disabled:opacity-60"
        @input="onPicker"
      />
      <TextInput
        :id="id"
        :name="name"
        :model-value="text"
        :disabled="disabled"
        :invalid="Boolean(showProblem)"
        placeholder="#0f766e"
        @update:model-value="onText"
      />
    </div>
    <p v-if="problem" class="text-xs text-[var(--ui-danger)]" role="alert">{{ problem }}</p>
  </div>
</template>
