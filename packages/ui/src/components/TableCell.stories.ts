import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Table from "./Table.vue";
import TableCell from "./TableCell.vue";
import TableRow from "./TableRow.vue";

const meta = {
  title: "Primitives/TableCell",
  component: TableCell,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** Every `<td>`. `numeric` right-aligns and applies tabular figures so a column of hours lines up.\n\n**When not to.** A header cell is `TableHeader`, not a `TableCell` with bold text — the element carries the semantics.",
      },
    },
  },
  argTypes: {
    numeric: { control: "boolean" },
    colspan: { control: "number" },
    dense: { control: "boolean" },
  },
  args: { numeric: false, dense: false },
} satisfies Meta<typeof TableCell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Table, TableRow, TableCell },
    setup: () => ({ args }),
    template: `<Table><tbody><TableRow><TableCell v-bind="args">7 h 30</TableCell></TableRow></tbody></Table>`,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { Table, TableRow, TableCell },
    template: `
      <Table>
        <tbody>
          <TableRow><TableCell>Primary office</TableCell><TableCell numeric>7:30</TableCell><TableCell numeric>−0:30</TableCell></TableRow>
          <TableRow><TableCell colspan="3">Spans all three columns</TableCell></TableRow>
          <TableRow><TableCell dense>Dense cell</TableCell><TableCell dense numeric>7:30</TableCell><TableCell dense>One line high</TableCell></TableRow>
        </tbody>
      </Table>
    `,
  }),
};
