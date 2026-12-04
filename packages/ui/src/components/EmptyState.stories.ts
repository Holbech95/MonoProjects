import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Button from "./Button.vue";
import EmptyState from "./EmptyState.vue";

const meta = {
  title: "Primitives/EmptyState",
  component: EmptyState,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** A list or table with nothing in it, where the user can do something about it: no projects yet, no entries in this month, no travel logged. Says what is missing and what to do next.\n\n**When not to.** Not for errors (a field-level error is `Field`'s job) and not for a loading state.",
      },
    },
  },
  argTypes: {
    title: { control: "text" },
    description: { control: "text" },
  },
  args: {
    title: "No entries yet",
    description: "Log a day from the month grid and it will show up here.",
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { EmptyState },
    setup: () => ({ args }),
    template: `<div class="max-w-md"><EmptyState v-bind="args" /></div>`,
  }),
};

export const WithAction: Story = {
  render: () => ({
    components: { EmptyState, Button },
    template: `
      <div class="max-w-md">
        <EmptyState title="No projects yet" description="Projects are the numbers you type in the grid.">
          <Button size="sm">Add a project</Button>
        </EmptyState>
      </div>
    `,
  }),
};
