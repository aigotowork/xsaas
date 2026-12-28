/** @aiPurpose Present real card, identity, status and semantic table slots with long and empty data. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { Avatar, AvatarFallback, AvatarImage } from "./avatar";
import { Badge } from "./badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./card";
import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./table";

const records = [
  { name: "Mina Torres", initials: "MT", access: "Active", variant: "secondary" },
  { name: "Alexandria Chen — research and accessibility working group", initials: "AC", access: "Pending", variant: "outline" },
  { name: "Sam Okafor", initials: "SO", access: "Revoked", variant: "destructive" },
] as const;

const meta = {
  title: "Design system/Data display/Connection records",
  component: ConnectionRecords,
  subcomponents: { Card, Avatar, Badge, Table },
  args: { empty: false },
  parameters: { docs: { description: { component: "Production Card, Table, Avatar and Badge composition with caller-owned fixture data. A deliberately invalid data image exercises the avatar fallback without a network request. Status meaning is present in text. This scene does not fetch, sort or mutate records." } } },
} satisfies Meta<typeof ConnectionRecords>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify table naming, column semantics, identity fallback and long text containment. @aiUsage Runs against both native viewport projects. */
export const LongRecords: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const table = canvas.getByRole("table", { name: "Workspace connections" });
    await expect(within(table).getAllByRole("columnheader")).toHaveLength(2);
    await expect(within(table).getAllByRole("row")).toHaveLength(records.length + 2);
    await expect(canvas.getByText(records[1].name)).toBeVisible();
    await expect(canvas.getByText(records[0].initials)).toBeVisible();
    await expect(canvas.getByText("Revoked")).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth);
  },
};

/** @aiPurpose Retain an empty table with its headers and caption rather than inventing a result. @aiUsage Uses the same real composition under dark tokens. */
export const EmptyRecords: Story = {
  args: { empty: true },
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    const table = within(canvasElement).getByRole("table", { name: "Workspace connections" });
    await expect(within(table).getByRole("cell", { name: "No connections match this view." })).toHaveAttribute("colspan", "2");
    await expect(within(table).getAllByRole("columnheader")).toHaveLength(2);
    await expect(within(canvasElement).getByText("0 connections")).toBeVisible();
  },
};

function ConnectionRecords({ empty }: { empty: boolean }) {
  const visible = empty ? [] : records;
  return (
    <div className="mx-auto max-w-2xl p-4">
      <Card>
        <CardHeader>
          <CardTitle><h2>Connections</h2></CardTitle>
          <CardDescription>Identities and access in this workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableCaption>Workspace connections</TableCaption>
            <TableHeader><TableRow><TableHead scope="col">Identity</TableHead><TableHead scope="col">Access</TableHead></TableRow></TableHeader>
            <TableBody>
              {visible.map((record) => (
                <TableRow key={record.name}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar aria-hidden="true">
                        <AvatarImage src="data:image/png;base64,invalid" alt="" />
                        <AvatarFallback>{record.initials}</AvatarFallback>
                      </Avatar>
                      <span className="break-words">{record.name}</span>
                    </div>
                  </TableCell>
                  <TableCell><Badge variant={record.variant}>{record.access}</Badge></TableCell>
                </TableRow>
              ))}
              {empty && <TableRow><TableCell colSpan={2}>No connections match this view.</TableCell></TableRow>}
            </TableBody>
            <TableFooter><TableRow><TableCell colSpan={2}>{visible.length} connections</TableCell></TableRow></TableFooter>
          </Table>
        </CardContent>
        <CardFooter><p className="text-sm text-muted-foreground">Access changes are managed by the workspace owner.</p></CardFooter>
      </Card>
    </div>
  );
}
