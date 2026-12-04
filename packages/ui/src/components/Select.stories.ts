import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import Select from "./Select.vue";

const OFFICES = [
  { value: "home", label: "Home" },
  { value: "primary", label: "Primary office" },
  { value: "head", label: "Head office" },
];

const meta = {
  title: "Primitives/Select",
  component: Select,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** A fixed list of 4–15 answers: office, project, transport. Reka UI underneath, so keyboard and screen-reader behaviour comes for free. `v-model` is the option's `value` or `null`.\n\n**When not to.** More than ~15 options wants a search field, not a menu; a yes/no wants `Checkbox`.",
      },
    },
  },
  argTypes: {
    options: { control: "object" },
    id: { control: "text" },
    name: { control: "text" },
    placeholder: { control: "text" },
    disabled: { control: "boolean" },
    dense: { control: "boolean" },
    createLabel: { control: "text" },
    ariaLabel: { control: "text" },
  },
  args: {
    options: OFFICES,
    placeholder: "Select an office",
    disabled: false,
    dense: false,
    createLabel: undefined,
    ariaLabel: undefined,
  },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Select },
    setup() {
      const value = ref<string | null>("primary");
      return { args, value };
    },
    template: `<div class="max-w-64"><Select v-bind="args" v-model="value" /></div>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { Select },
    setup() {
      const empty = ref<string | null>(null);
      const office = ref<string | null>("head");
      return { empty, office, OFFICES };
    },
    template: `
      <div class="flex max-w-64 flex-col gap-3">
        <Select v-model="empty" :options="OFFICES" placeholder="Nothing selected" />
        <Select v-model="office" :options="OFFICES" />
        <Select :model-value="null" :options="OFFICES" disabled />
        <Select v-model="office" :options="OFFICES" dense />
      </div>
    `,
  }),
};

export const WithCreate: Story = {
  args: { createLabel: "New project", placeholder: "Project" },
  render: (args) => ({
    components: { Select },
    setup() {
      const value = ref<string | null>(null);
      const created = ref(0);
      return { args, value, created };
    },
    template: `
      <div class="flex max-w-64 flex-col gap-2">
        <Select v-bind="args" v-model="value" @create="created += 1" />
        <p class="text-sm text-[var(--ui-muted)]">create emitted {{ created }}×</p>
        <p class="text-xs text-[var(--ui-muted)]">
          The last row is a real option: arrows reach it, Enter fires <code>create</code>.
        </p>
      </div>
    `,
  }),
};
