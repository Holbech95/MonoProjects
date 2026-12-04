import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Table from "./Table.vue";
import TableCell from "./TableCell.vue";
import TableHeader from "./TableHeader.vue";
import TableRow from "./TableRow.vue";

const meta = {
  title: "Primitives/TableHeader",
  component: TableHeader,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          '**When to use.** Every `<th>`. Defaults to `scope="col"`; pass `scope="row"` for a leading label cell (a month name in the year view). `numeric` right-aligns to match its cells.\n\n**When not to.** Do not fake a header with a `TableCell` — screen readers navigate by the `th`/`scope` pair.',
      },
    },
  },
  argTypes: {
    scope: { control: "inline-radio", options: ["col", "row"] },
    numeric: { control: "boolean" },
    colspan: { control: "number" },
    dense: { control: "boolean" },
  },
  args: { scope: "col", numeric: false, dense: false },
} satisfies Meta<typeof TableHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => ({
    components: { Table, TableRow, TableHeader, TableCell },
    setup: () => ({ args }),
    template: `
      <Table>
        <thead><TableRow><TableHeader v-bind="args">Date</TableHeader><TableHeader numeric>Hours</TableHeader></TableRow></thead>
        <tbody><TableRow><TableCell>2026-09-01</TableCell><TableCell numeric>7:30</TableCell></TableRow></tbody>
      </Table>
    `,
  }),
};

export const Variants: Story = {
  render: () => ({
    components: { Table, TableRow, TableHeader, TableCell },
    template: `
      <Table>
        <thead><TableRow><TableHeader>Month</TableHeader><TableHeader numeric>Worked</TableHeader><TableHeader numeric>Norm</TableHeader></TableRow></thead>
        <tbody>
          <TableRow><TableHeader scope="row">September</TableHeader><TableCell numeric>152:30</TableCell><TableCell numeric>155:00</TableCell></TableRow>
          <TableRow><TableHeader scope="row" dense>October</TableHeader><TableCell dense numeric>150:00</TableCell><TableCell dense numeric>155:00</TableCell></TableRow>
        </tbody>
      </Table>
    `,
  }),
};
