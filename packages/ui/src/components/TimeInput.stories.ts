import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import TimeInput from "./TimeInput.vue";

const meta = {
  title: "Primitives/TimeInput",
  component: TimeInput,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          '**When to use.** The grid\'s start and end columns. `v-model` is `"08:00" | null` — the browser normalises what the user types, so the app never parses free text.\n\n**When not to.** A duration is a `NumberInput` in minutes; a clock value that is only a duration is `WorkSegment.minutes`, not a second time field.',
      },
    },
  },
  argTypes: {
    id: { control: "text" },
    name: { control: "text" },
    disabled: { control: "boolean" },
    invalid: { control: "boolean" },
    dense: { control: "boolean" },
  },
  args: { disabled: false, invalid: false, dense: false },
} satisfies Meta<typeof TimeInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { TimeInput },
    setup() {
      const value = ref<string | null>("08:00");
      return { args, value };
    },
    template: `<div class="max-w-32"><TimeInput v-bind="args" v-model="value" /></div>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { TimeInput },
    setup() {
      const empty = ref<string | null>(null);
      const evening = ref<string | null>("16:30");
      return { empty, evening };
    },
    template: `
      <div class="flex max-w-32 flex-col gap-3">
        <TimeInput v-model="empty" />
        <TimeInput v-model="evening" />
        <TimeInput :model-value="null" disabled />
        <TimeInput v-model="evening" dense />
      </div>
    `,
  }),
};
