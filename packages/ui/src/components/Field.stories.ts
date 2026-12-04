import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Field from "./Field.vue";
import TextInput from "./TextInput.vue";

const meta = {
  title: "Primitives/Field",
  component: Field,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** Around every form control: it owns the label, the hint, and the error message so a form never invents its own spacing. Pass `htmlFor` matching the control's `id`.\n\n**When not to.** Not a layout container — for grouping unrelated fields use `Card` or a plain `fieldset`.",
      },
    },
  },
  argTypes: {
    label: { control: "text" },
    hint: { control: "text" },
    error: { control: "text" },
    htmlFor: { control: "text" },
    required: { control: "boolean" },
  },
  args: { label: "Project number", hint: "What you type in the grid", required: false },
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Field, TextInput },
    setup: () => ({ args }),
    template: `
      <div class="max-w-sm">
        <Field v-bind="args" html-for="project"><TextInput id="project" model-value="" placeholder="2412" /></Field>
      </div>
    `,
  }),
};

export const WithError: Story = {
  args: { error: "Use four digits, e.g. 2412", hint: "" },
  render: (args) => ({
    components: { Field, TextInput },
    setup: () => ({ args }),
    template: `
      <div class="max-w-sm">
        <Field v-bind="args" html-for="project"><TextInput id="project" invalid model-value="24" /></Field>
      </div>
    `,
  }),
};
