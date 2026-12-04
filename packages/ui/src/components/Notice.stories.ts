import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Notice from "./Notice.vue";

const meta = {
  title: "Primitives/Notice",
  component: Notice,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          '**When to use.** One line of feedback or context attached to a form or a row: "Saved", a validation failure, "past rule — balances change". `danger` renders `role="alert"`; every other tone is a polite `status`.\\n\\n**When not to.** A short label (`Badge`), a whole-page empty state (`EmptyState`), or a blocking confirmation (`Dialog`).',
      },
    },
  },
  argTypes: {
    tone: { control: "inline-radio", options: ["neutral", "success", "warning", "danger"] },
    message: { control: "text" },
  },
  args: { tone: "neutral", message: "Nothing saved yet." },
} satisfies Meta<typeof Notice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Notice },
    setup() {
      return { args };
    },
    template: `<div class="max-w-md"><Notice v-bind="args" /></div>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { Notice },
    template: `
      <div class="flex max-w-md flex-col gap-2">
        <Notice tone="neutral" message="Three offices, one travel relevant." />
        <Notice tone="success" message="Saved." />
        <Notice tone="warning" message="This rule starts in the past, so historical balances will change." />
        <Notice tone="danger" message="Project number 2412 already exists." />
        <Notice tone="neutral">A notice can also take a slot with <strong>markup</strong>.</Notice>
      </div>
    `,
  }),
};
