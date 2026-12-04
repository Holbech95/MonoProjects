import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import NumberInput from "./NumberInput.vue";

const meta = {
  title: "Primitives/NumberInput",
  component: NumberInput,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          '**When to use.** Numeric input where empty is meaningful — minutes, km, a day fraction. `v-model` is `number | null`, never `""`.\n\n**When not to.** Clock values (`TimeInput`), fixed answer sets (`Select`), or money — v1 has no DKK amounts.',
      },
    },
  },
  argTypes: {
    id: { control: "text" },
    name: { control: "text" },
    min: { control: "number" },
    max: { control: "number" },
    step: { control: "number" },
    placeholder: { control: "text" },
    disabled: { control: "boolean" },
    invalid: { control: "boolean" },
    dense: { control: "boolean" },
  },
  args: { step: 1, disabled: false, invalid: false, dense: false },
} satisfies Meta<typeof NumberInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { NumberInput },
    setup() {
      const value = ref<number | null>(null);
      return { args, value };
    },
    template: `<div class="max-w-32"><NumberInput v-bind="args" v-model="value" /></div>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { NumberInput },
    setup() {
      const minutes = ref<number | null>(450);
      const km = ref<number | null>(46);
      const denseKm = ref<number | null>(12.5);
      return { minutes, km, denseKm };
    },
    template: `
      <div class="flex max-w-32 flex-col gap-3">
        <NumberInput v-model="minutes" :step="15" />
        <NumberInput v-model="km" :min="0" :max="300" />
        <NumberInput :model-value="null" disabled />
        <NumberInput v-model="denseKm" dense :min="0" :max="300" :step="0.1" />
      </div>
    `,
  }),
};
