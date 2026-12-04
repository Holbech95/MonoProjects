import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Button from "./Button.vue";
import Card from "./Card.vue";

const meta = {
  title: "Primitives/Card",
  component: Card,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** A bordered surface for one idea: a summary block on the home screen, a settings group. Optional `title` plus `header`/`footer` slots.\n\n**When not to.** Not a page wrapper and not a modal — nested cards read as noise. Pass `padded: false` when the content is a table that should meet the border.",
      },
    },
  },
  argTypes: {
    title: { control: "text" },
    padded: { control: "boolean" },
  },
  args: { title: "September 2026", padded: true },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Card },
    setup: () => ({ args }),
    template: `
      <div class="max-w-md">
        <Card v-bind="args">
          <p class="text-sm text-[var(--ui-muted)]">Worked 152 h 30 · Norm 155 h 00 · Balance −2 h 30</p>
        </Card>
      </div>
    `,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { Card, Button },
    template: `
      <div class="flex max-w-md flex-col gap-4">
        <Card title="Balance">
          <p class="text-sm text-[var(--ui-muted)]">+4 h 15 this vacation year.</p>
          <template #footer><Button size="sm" variant="secondary">Open year view</Button></template>
        </Card>
        <Card :padded="false">
          <p class="p-4 text-sm text-[var(--ui-muted)]">Unpadded card — content owns its spacing.</p>
        </Card>
      </div>
    `,
  }),
};
