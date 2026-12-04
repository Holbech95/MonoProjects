<script setup lang="ts">
import { drivenKm, type Office, type Transport, type WorkSegment } from "@monoprojects/tid-schema";
import { NumberInput, Select } from "@monoprojects/ui";
import { computed } from "vue";

/**
 * The transport cell of a work row, rule 10 in one place: the mode selector is
 * revealed only at an office flagged for SKAT — an unflagged office is not a
 * trip — and a driven one gets the km beside it, filled from the office's
 * distance and editable per segment.
 *
 * App-local on purpose: it knows `WorkSegment` and the transport vocabulary, so
 * it is a domain composition (spec §5), not a package primitive.
 */
const props = defineProps<{
  segment: Pick<WorkSegment, "officeId" | "transport" | "km"> | null;
  offices: readonly Office[];
  /** Names both controls for assistive tech, e.g. "Transport for 2026-09-01". */
  label: string;
}>();

const emit = defineEmits<{
  transport: [transport: string];
  km: [km: number | null];
}>();

const TRANSPORT_OPTIONS: { value: Transport; label: string }[] = [
  { value: "none", label: "None" },
  { value: "drove", label: "Drove" },
  { value: "colleague", label: "Colleague" },
  { value: "bike", label: "Bike" },
  { value: "public", label: "Transit" },
  { value: "walk", label: "Walk" },
];

const office = computed(() => props.offices.find((row) => row.id === props.segment?.officeId));

const travelRelevant = computed(() => office.value?.travelRelevant === true);

const drove = computed(() => props.segment?.transport === "drove");

/** What the field shows: the stored override, else the office's distance. */
const km = computed(() => (props.segment ? drivenKm(office.value, props.segment) : null));
</script>

<template>
  <!-- One root, so a class or data- attribute on the cell is not dropped. -->
  <div>
    <div v-if="travelRelevant" class="flex items-center gap-1">
      <div class="min-w-0 flex-1">
        <Select
          dense
          :options="TRANSPORT_OPTIONS"
          :model-value="segment?.transport ?? 'none'"
          :aria-label="label"
          @update:model-value="emit('transport', $event ?? 'none')"
        />
      </div>
      <div v-if="drove" class="w-16 shrink-0">
        <NumberInput
          dense
          :model-value="km"
          :min="0"
          :max="10000"
          :step="0.1"
          placeholder="km"
          :aria-label="`${label} — km`"
          @update:model-value="emit('km', $event)"
        />
      </div>
    </div>
    <span
      v-else
      class="text-xs text-[var(--ui-muted)]"
      title="Transport is recorded at an office flagged for SKAT only"
      >—</span
    >
  </div>
</template>
