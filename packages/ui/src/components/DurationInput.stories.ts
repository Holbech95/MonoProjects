import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import DurationInput from "./DurationInput.vue";

const meta = {
  title: "Primitives/DurationInput",
  component: DurationInput,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** A span of minutes edited as `h:mm` — norms, breaks, a flex target. `v-model` is `number | null` (minutes), never a string. Type `7:30` or bare hours (`7`); anything else is rejected with a message rather than guessed, because `7.30` could mean 7 h 30 min or 7.5 h. `min` defaults to 0; pass a negative `min` for a signed balance (flex target, −1:30).\\n\\n**When not to.** A clock position in a day (`TimeInput`), or a plain count of minutes (`NumberInput`).",
      },
    },
  },
  argTypes: {
    id: { control: "text" },
    name: { control: "text" },
    min: { control: "number" },
    max: { control: "number" },
    placeholder: { control: "text" },
    disabled: { control: "boolean" },
    invalid: { control: "boolean" },
    dense: { control: "boolean" },
    ariaLabel: { control: "text" },
  },
  args: {
    min: 0,
    max: 1440,
    placeholder: "7:30",
    disabled: false,
    invalid: false,
    dense: false,
    ariaLabel: undefined,
  },
} satisfies Meta<typeof DurationInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { DurationInput },
    setup() {
      const minutes = ref<number | null>(450);
      return { args, minutes };
    },
    template: `<div class="max-w-32"><DurationInput v-bind="args" v-model="minutes" /></div>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { DurationInput },
    setup() {
      const norm = ref<number | null>(450);
      const halfDay = ref<number | null>(180);
      const owed = ref<number | null>(-90);
      const empty = ref<number | null>(null);
      return { norm, halfDay, owed, empty };
    },
    template: `
      <div class="flex max-w-40 flex-col gap-3">
        <DurationInput v-model="norm" />
        <DurationInput v-model="halfDay" />
        <DurationInput v-model="owed" :min="-1440" />
        <DurationInput v-model="empty" />
        <DurationInput :model-value="450" :invalid="true" />
        <DurationInput :model-value="450" disabled />
        <DurationInput :model-value="30" dense />
      </div>
    `,
  }),
};
