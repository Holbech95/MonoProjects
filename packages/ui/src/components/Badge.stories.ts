import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Badge from "./Badge.vue";

const meta = {
  title: "Primitives/Badge",
  component: Badge,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** A short status on a row or in the header: `MOCK DATA`, a planned day, a lot that is about to expire. Colour comes from tokens only, so it reads in both modes.\n\n**When not to.** Never for anything the user must act on — a badge is not a button and not an alert. Long text belongs in a `Field` hint.",
      },
    },
  },
  argTypes: {
    tone: {
      control: "inline-radio",
      options: ["neutral", "accent", "success", "warning", "danger"],
    },
  },
  args: { tone: "neutral" },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Badge },
    setup: () => ({ args }),
    template: `<Badge v-bind="args">Draft</Badge>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { Badge },
    template: `
      <div class="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">Neutral</Badge>
        <Badge tone="accent">Planned</Badge>
        <Badge tone="success">Logged</Badge>
        <Badge tone="warning">Mock data</Badge>
        <Badge tone="danger">Expiring</Badge>
      </div>
    `,
  }),
};
