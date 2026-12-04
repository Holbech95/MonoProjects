import type { Meta, StoryObj } from "@storybook/vue3-vite";

import Table from "./Table.vue";
import TableCell from "./TableCell.vue";
import TableHeader from "./TableHeader.vue";
import TableRow from "./TableRow.vue";

const meta = {
  title: "Primitives/Table",
  component: Table,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "**When to use.** Tabular data with a stable column set: the month grid, the SKAT totals, the vacation lot list. It is a thin border/overflow shell around a real `<table>` — semantics stay with the browser.\n\n**When not to.** Never build a grid out of divs beside this one, and do not use it for a layout that has no header row (use `div` + flex).",
      },
    },
  },
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => ({
    components: { Table, TableRow, TableCell, TableHeader },
    template: `
      <Table>
        <thead>
          <TableRow>
            <TableHeader>Date</TableHeader>
            <TableHeader>Hours</TableHeader>
            <TableHeader numeric>Balance</TableHeader>
          </TableRow>
        </thead>
        <tbody>
          <TableRow>
            <TableCell>2026-09-01</TableCell>
            <TableCell>7:30</TableCell>
            <TableCell numeric>0:00</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>2026-09-02</TableCell>
            <TableCell>7:00</TableCell>
            <TableCell numeric>-0:30</TableCell>
          </TableRow>
        </tbody>
      </Table>
    `,
  }),
};

export const Empty: Story = {
  render: () => ({
    components: { Table, TableRow, TableCell, TableHeader },
    template: `
      <Table>
        <thead>
          <TableRow><TableHeader>Date</TableHeader><TableHeader>Hours</TableHeader></TableRow>
        </thead>
        <tbody>
          <TableRow><TableCell colspan="2">Nothing logged in this month.</TableCell></TableRow>
        </tbody>
      </Table>
    `,
  }),
};
