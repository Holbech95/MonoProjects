import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import Tabs from "./Tabs.vue";

const TABS = [
  { value: "general", label: "General" },
  { value: "offices", label: "Offices" },
  { value: "norms", label: "Norms & break" },
];

const meta = {
  title: "Primitives/Tabs",
  component: Tabs,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** Sections of one screen that share a save action — the settings page is the reason this exists. Named slots match tab values: `<template #general>`.\n\n**When not to.** Never for navigation between routes, and not for a linear flow (that is a stepper or separate pages).",
      },
    },
  },
  argTypes: {
    tabs: { control: "object" },
    ariaLabel: { control: "text" },
  },
  args: { tabs: TABS, ariaLabel: "Settings sections" },
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { modelValue: "general" },
  render: (args) => ({
    components: { Tabs },
    setup() {
      const tab = ref((args as { modelValue?: string }).modelValue ?? "general");
      return { args, tab };
    },
    template: `
      <Tabs v-bind="args" v-model="tab" class="max-w-md">
        <template #general><p class="text-sm">Language, defaults, vacation config.</p></template>
        <template #offices><p class="text-sm">Three offices, one of them travel relevant.</p></template>
        <template #norms><p class="text-sm">Mon–Thu 7 h 30, Fri 7 h 00, effective dated.</p></template>
      </Tabs>
    `,
  }),
};

export const SecondTabActive: Story = {
  args: { modelValue: "offices" },
  render: (args) => ({
    components: { Tabs },
    setup() {
      const tab = ref((args as { modelValue?: string }).modelValue ?? "general");
      return { args, tab };
    },
    template: `
      <Tabs v-bind="args" v-model="tab" class="max-w-md">
        <template #general><p class="text-sm">Language, defaults, vacation config.</p></template>
        <template #offices><p class="text-sm">Three offices, one of them travel relevant.</p></template>
        <template #norms><p class="text-sm">Mon–Thu 7 h 30, Fri 7 h 00, effective dated.</p></template>
      </Tabs>
    `,
  }),
};
