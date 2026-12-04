import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import ColourInput from "./ColourInput.vue";

const meta = {
  title: "Primitives/ColourInput",
  component: ColourInput,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** Picking a project colour: a native picker plus a pasteable `#rrggbb` field, both bound to one `v-model` string.\\n\\n**When not to.** Any colour that is not user data — surfaces, text and accents come from the palette tokens in `tokens.css`, never from a picker.",
      },
    },
  },
  argTypes: {
    id: { control: "text" },
    name: { control: "text" },
    disabled: { control: "boolean" },
    invalid: { control: "boolean" },
  },
  args: { modelValue: "#0f766e", disabled: false, invalid: false },
} satisfies Meta<typeof ColourInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { ColourInput },
    setup() {
      const colour = ref("#0f766e");
      return { args, colour };
    },
    template: `<div class="max-w-64"><ColourInput v-bind="args" v-model="colour" /></div>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { ColourInput },
    setup() {
      const teal = ref("#0f766e");
      const sand = ref("#9a3412");
      return { teal, sand };
    },
    template: `
      <div class="flex max-w-64 flex-col gap-3">
        <ColourInput v-model="teal" />
        <ColourInput v-model="sand" />
        <ColourInput :model-value="'#0f766e'" :invalid="true" />
        <ColourInput :model-value="'#0f766e'" disabled />
      </div>
    `,
  }),
};
