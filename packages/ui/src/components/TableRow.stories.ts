import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Table from "./Table.vue";
import TableCell from "./TableCell.vue";
import TableRow from "./TableRow.vue";

const meta = {
  title: "Primitives/TableRow",
  component: TableRow,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** The `<tr>` of a `Table`: a bottom border, hover tint, and nothing else, so a week-subtotal row and a day row look related.\n\n**When not to.** Outside a `Table` — the element is a real `tr` and will be dropped by the parser anywhere else.",
      },
    },
  },
} satisfies Meta<typeof TableRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => ({
    components: { Table, TableRow, TableCell },
    template: `
      <Table>
        <tbody>
          <TableRow><TableCell>2026-09-01 · Primary office</TableCell><TableCell>7:30</TableCell></TableRow>
          <TableRow><TableCell>2026-09-02 · Head office</TableCell><TableCell>7:30</TableCell></TableRow>
        </tbody>
      </Table>
    `,
  }),
};

export const Hovered: Story = {
  render: () => ({
    components: { Table, TableRow, TableCell },
    template: `
      <Table>
        <tbody>
          <TableRow class="bg-[var(--ui-bg)]"><TableCell>Hover tint applied</TableCell><TableCell>7:30</TableCell></TableRow>
        </tbody>
      </Table>
    `,
  }),
};
