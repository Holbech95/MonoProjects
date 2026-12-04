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
          '**When to use.** The `<tr>` of a `Table`: a bottom border, plus a hover tint on a data row. `variant="summary"` marks a subtotal line (the week rows under a month) and `variant="muted"` a collapsed weekend or holiday.\n\n**When not to.** Outside a `Table` — the element is a real `tr` and will be dropped by the parser anywhere else.',
      },
    },
  },
  argTypes: {
    variant: { control: "inline-radio", options: ["default", "summary", "muted"] },
  },
  args: { variant: "default" },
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

export const Variants: Story = {
  render: () => ({
    components: { Table, TableRow, TableCell },
    template: `
      <Table>
        <tbody>
          <TableRow><TableCell>2026-09-04 · Primary office</TableCell><TableCell>7:30</TableCell></TableRow>
          <TableRow variant="muted"><TableCell>2026-09-05 · Weekend</TableCell><TableCell></TableCell></TableRow>
          <TableRow variant="summary"><TableCell>Week 36</TableCell><TableCell>37:30</TableCell></TableRow>
        </tbody>
      </Table>
    `,
  }),
};
