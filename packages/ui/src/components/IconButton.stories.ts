import type { Meta, StoryObj } from "@storybook/vue3-vite";

import IconButton from "./IconButton.vue";

const meta = {
  title: "Primitives/IconButton",
  component: IconButton,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** A toolbar-shaped action with no room for text: add a segment, delete a row, close a panel. `label` is required and becomes both `aria-label` and the tooltip.\n\n**When not to.** Never for an action whose meaning only the glyph conveys — if you cannot write the label in three words, use `Button`.",
      },
    },
  },
  argTypes: {
    label: { control: "text" },
    variant: { control: "inline-radio", options: ["ghost", "secondary"] },
    size: { control: "inline-radio", options: ["sm", "md"] },
    type: { control: "inline-radio", options: ["button", "submit", "reset"] },
    disabled: { control: "boolean" },
  },
  args: { label: "Add segment", variant: "ghost", size: "md", disabled: false },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

const plus = `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2v10M2 7h10" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>`;

export const Default: Story = {
  render: (args) => ({
    components: { IconButton },
    setup: () => ({ args, plus }),
    template: `<IconButton v-bind="args"><span v-html="plus" /></IconButton>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { IconButton },
    setup: () => ({ plus }),
    template: `
      <div class="flex items-center gap-3">
        <IconButton label="Add segment" variant="ghost"><span v-html="plus" /></IconButton>
        <IconButton label="Add segment" variant="secondary"><span v-html="plus" /></IconButton>
        <IconButton label="Add segment" size="sm" variant="secondary"><span v-html="plus" /></IconButton>
      </div>
    `,
  }),
};
