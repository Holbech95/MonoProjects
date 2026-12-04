<script setup lang="ts">
import { computed, ref, watch } from "vue";

const model = defineModel<number | null>({ default: null });

const props = withDefaults(
  defineProps<{
    id?: string;
    name?: string;
    min?: number;
    max?: number;
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    dense?: boolean;
    /** The input has no visible label in a dense cell; this names it. */
    ariaLabel?: string;
  }>(),
  {
    id: undefined,
    name: undefined,
    min: 0,
    max: 24 * 60,
    placeholder: "7:30",
    disabled: false,
    invalid: false,
    dense: false,
    ariaLabel: undefined,
  },
);

const HOURS = /^(-?)(\d{1,2})$/;
const CLOCK = /^(-?)(\d{1,2}):([0-5]\d)$/;
const ERROR = "Use h:mm, e.g. 7:30";

/** Minutes as `h:mm` — 450 → "7:30", 0 → "0:00", −90 → "-1:30". */
function format(minutes: number): string {
  const sign = minutes < 0 ? "-" : "";
  const absolute = Math.abs(minutes);
  const hours = Math.floor(absolute / 60);
  const rest = absolute % 60;
  return `${sign}${hours}:${String(rest).padStart(2, "0")}`;
}

/** Strictly `h:mm` (or bare hours), optionally negative. Null means "empty". */
function parse(text: string): number | null | undefined {
  const value = text.trim();

  if (value === "") return null;

  const clock = CLOCK.exec(value);
  if (clock) {
    const sign = clock[1] === "-" ? -1 : 1;
    return sign * (Number(clock[2]) * 60 + Number(clock[3]));
  }

  const hours = HOURS.exec(value);
  if (hours) {
    const sign = hours[1] === "-" ? -1 : 1;
    return sign * Number(hours[2]) * 60;
  }

  return undefined;
}

const text = ref(model.value === null ? "" : format(model.value));
const problem = ref("");

watch(model, (value) => {
  const typed = parse(text.value);
  if (typed === value) return;
  text.value = value === null ? "" : format(value);
  problem.value = "";
});

const showProblem = computed(() => problem.value || (props.invalid ? " " : ""));

function onInput(event: Event) {
  text.value = (event.target as HTMLInputElement).value;
  const minutes = parse(text.value);

  if (minutes === undefined) {
    problem.value = ERROR;
    return;
  }

  if (minutes !== null && (minutes < props.min || minutes > props.max)) {
    problem.value = `Must be between ${format(props.min)} and ${format(props.max)}`;
    return;
  }

  problem.value = "";
  model.value = minutes;
}

function onBlur() {
  if (parse(text.value) === undefined) {
    // Leave the bad text visible with its error rather than silently reverting.
    return;
  }

  text.value = model.value === null ? "" : format(model.value);
  problem.value = "";
}

const classes = computed(() => [
  "w-full rounded-[var(--ui-radius)] border bg-[var(--ui-surface)] text-sm text-[var(--ui-fg)] placeholder:text-[var(--ui-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] disabled:cursor-not-allowed disabled:opacity-60",
  props.dense ? "h-8 px-1.5" : "h-10 px-3",
  showProblem.value ? "border-[var(--ui-danger)]" : "border-[var(--ui-border)]",
]);
</script>

<template>
  <div class="flex flex-col gap-1">
    <input
      :id="id"
      :name="name"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      :value="text"
      :placeholder="placeholder"
      :disabled="disabled"
      :aria-label="ariaLabel"
      :aria-invalid="showProblem ? true : undefined"
      :class="classes"
      @input="onInput"
      @blur="onBlur"
    />
    <p v-if="problem" class="text-xs text-[var(--ui-danger)]" role="alert">{{ problem }}</p>
  </div>
</template>
