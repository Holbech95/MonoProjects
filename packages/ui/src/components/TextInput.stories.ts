import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import TextInput from "./TextInput.vue";

const meta = {
  title: "Primitives/TextInput",
  component: TextInput,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** Free text: a note, a project name, a reason. `v-model` is a string.\n\n**When not to.** Numbers belong in `NumberInput` (a real `number` or `null`), clock values in `TimeInput` (always `HH:mm`), and anything with a fixed set of answers in `Select`.",
      },
    },
  },
  argTypes: {
    type: { control: "text" },
    id: { control: "text" },
    name: { control: "text" },
    placeholder: { control: "text" },
    autocomplete: { control: "text" },
    disabled: { control: "boolean" },
    invalid: { control: "boolean" },
    dense: { control: "boolean" },
  },
  args: { placeholder: "Add a note", disabled: false, invalid: false, dense: false },
} satisfies Meta<typeof TextInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { TextInput },
    setup() {
      const value = ref("");
      return { args, value };
    },
    template: `<div class="max-w-sm"><TextInput v-bind="args" v-model="value" /></div>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { TextInput },
    setup() {
      const filled = ref("Colleague pickup");
      const invalid = ref("24");
      return { filled, invalid };
    },
    template: `
      <div class="flex max-w-sm flex-col gap-3">
        <TextInput v-model="filled" />
        <TextInput v-model="invalid" invalid />
        <TextInput model-value="Read only" disabled />
        <TextInput model-value="Dense" dense />
      </div>
    `,
  }),
};
