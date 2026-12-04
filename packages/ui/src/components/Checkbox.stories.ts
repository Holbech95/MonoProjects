import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import Checkbox from "./Checkbox.vue";

const meta = {
  title: "Primitives/Checkbox",
  component: Checkbox,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** A single boolean the user toggles — `breakTaken` is the canonical one. Reka UI supplies the tri-state-safe accessible markup.\n\n**When not to.** Do not use it as a radio group (that is a `Select` or a real radio group) and never for a value that is not on/off.",
      },
    },
  },
  argTypes: {
    label: { control: "text" },
    disabled: { control: "boolean" },
    id: { control: "text" },
    ariaLabel: { control: "text" },
  },
  args: { label: "Break taken", disabled: false },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Checkbox },
    setup() {
      const value = ref(false);
      return { args, value };
    },
    template: `<Checkbox v-bind="args" v-model="value" />`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { Checkbox },
    setup() {
      const checked = ref(true);
      const unchecked = ref(false);
      return { checked, unchecked };
    },
    template: `
      <div class="flex flex-col gap-3">
        <Checkbox v-model="checked" label="Break taken" />
        <Checkbox v-model="unchecked" label="Travel relevant" />
        <Checkbox :model-value="false" label="Disabled" disabled />
        <Checkbox :model-value="true" />
        <Checkbox :model-value="true" aria-label="Break taken on 1 September" />
      </div>
    `,
  }),
};
