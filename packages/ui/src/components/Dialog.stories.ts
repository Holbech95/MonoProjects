import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { ref } from "vue";

import Button from "./Button.vue";
import Dialog from "./Dialog.vue";

const meta = {
  title: "Primitives/Dialog",
  component: Dialog,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** A confirmation the user must acknowledge — deleting an entry, closing a vacation year — where the consequence needs to be read before it happens. Reka UI handles focus trapping, escape and scroll locking. `v-model:open` is a boolean.\n\n**When not to.** Not for a form that can live inline, and never for a message that needs no answer (that is a status line or `Badge`).",
      },
    },
  },
  argTypes: {
    title: { control: "text" },
    description: { control: "text" },
    closeLabel: { control: "text" },
  },
  args: {
    title: "Delete entry?",
    description: "The entry is soft deleted, so it can be restored from its history drawer.",
    closeLabel: "Cancel",
  },
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Dialog, Button },
    setup() {
      const open = ref(true);
      return { args, open };
    },
    template: `
      <Dialog v-bind="args" v-model:open="open">
        <p class="text-sm">Thursday 24 September · 7 h 30 · project 2412.</p>
      </Dialog>
    `,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { Dialog, Button },
    setup() {
      const plain = ref(false);
      const withFooter = ref(false);
      return { plain, withFooter };
    },
    template: `
      <div class="flex gap-3">
        <Button variant="secondary" @click="plain = true">Open simple</Button>
        <Button variant="danger" @click="withFooter = true">Open with actions</Button>
        <Dialog v-model:open="plain" title="Nothing to confirm" description="A dialog with only the default close button.">
          <p class="text-sm">Body text.</p>
        </Dialog>
        <Dialog v-model:open="withFooter" title="Close vacation year?" description="Carry 3 days into 2027/28 and record 2 forfeited.">
          <p class="text-sm">Nothing is destroyed silently.</p>
          <template #footer><Button>Close year</Button></template>
        </Dialog>
      </div>
    `,
  }),
};
