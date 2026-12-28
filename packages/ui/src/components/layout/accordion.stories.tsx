/** @aiPurpose Verify cohesive disclosure and keyboard scrolling with real layout primitives. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../actions/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";
import { ScrollArea } from "./scroll-area";
import { Separator } from "./separator";

const entries = Array.from({ length: 18 }, (_, index) => `Review entry ${index + 1}: changes retained for the workspace accessibility review.`);
const meta = {
  title: "Design system/Layout/Review disclosure",
  component: ReviewDisclosure,
  subcomponents: { Accordion, Collapsible, ScrollArea, Separator },
  args: { multiple: false },
  parameters: { docs: { description: { component: "Production disclosure and scroll primitives around a bounded local review. The existing Accordion wrapper accepts single/string and multiple/array values. The collapsible holds secondary detail; long review history scrolls inside its own region. No data is loaded or retained outside the fixture." } } },
} satisfies Meta<typeof ReviewDisclosure>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify single selection, native Tab order and a separate collapsible. @aiUsage Leaves both useful content regions open for the native scan. */
export const SingleDisclosure: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const summary = canvas.getByRole("button", { name: "Review summary" });
    const history = canvas.getByRole("button", { name: "Review history" });
    await userEvent.tab();
    await expect(summary).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(summary).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText("The current review includes keyboard navigation and accessible names.")).toBeVisible();
    await userEvent.tab();
    await expect(history).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect(summary).toHaveFocus();
    await userEvent.tab();
    await expect(history).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(summary).toHaveAttribute("aria-expanded", "false");
    await expect(history).toHaveAttribute("aria-expanded", "true");
    const detail = canvas.getByRole("button", { name: "Show review notes" });
    await userEvent.click(detail);
    await expect(detail).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText("Retain the selected workspace when opening supporting details.")).toBeVisible();
    await userEvent.keyboard(" ");
    await expect(detail).toHaveAttribute("aria-expanded", "false");
    await userEvent.keyboard(" ");
    await expect(detail).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByRole("button", { name: "Archived review" })).toBeDisabled();
  },
};

/** @aiPurpose Exercise multiple expanded panels and keyboard access to overflow content. @aiUsage Uses dark tokens; tabbing to the final link brings it into the native scroll viewport. */
export const MultipleAndScrollable: Story = {
  args: { multiple: true },
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Review summary" }));
    await userEvent.click(canvas.getByRole("button", { name: "Review history" }));
    await expect(canvas.getByRole("button", { name: "Review summary" })).toHaveAttribute("aria-expanded", "true");
    const region = canvas.getByRole("region", { name: "Review entries" });
    await waitFor(() => expect(region.querySelector("[tabindex='0']")).not.toBeNull());
    const viewport = region.querySelector<HTMLElement>("[tabindex='0']");
    if (!viewport) {
      throw new Error("The production ScrollArea must expose its keyboard-scrollable viewport.");
    }
    await userEvent.tab();
    await expect(viewport).toHaveFocus();
    await expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);
    await userEvent.tab();
    await expect(within(region).getByRole("link", { name: "Return to summary" })).toHaveFocus();
    await waitFor(() => expect(viewport.scrollTop).toBeGreaterThan(0));
    await expect(within(region).getByRole("link", { name: "Return to summary" }).getBoundingClientRect().bottom).toBeLessThanOrEqual(viewport.getBoundingClientRect().bottom);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth);
  },
};

function ReviewDisclosure({ multiple }: { multiple: boolean }) {
  return (
    <section aria-label="Review details" className="mx-auto flex max-w-xl flex-col gap-4 p-4">
      <h2 id="review-heading" className="text-lg font-semibold">Workspace review</h2>
      <Accordion type={multiple ? "multiple" : "single"} collapsible>
        <AccordionItem value="summary">
          <AccordionTrigger>Review summary</AccordionTrigger>
          <AccordionContent>The current review includes keyboard navigation and accessible names.</AccordionContent>
        </AccordionItem>
        <AccordionItem value="history">
          <AccordionTrigger>Review history</AccordionTrigger>
          <AccordionContent>
            <ScrollArea role="region" aria-label="Review entries" className="h-48 rounded-md border">
              <ol className="flex flex-col gap-3 p-4">{entries.map((entry) => <li key={entry}>{entry}</li>)}</ol>
              <a href="#review-heading" className="m-4 inline-block underline">Return to summary</a>
            </ScrollArea>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="archive" disabled>
          <AccordionTrigger>Archived review</AccordionTrigger>
          <AccordionContent>Archived details are unavailable in this fixture.</AccordionContent>
        </AccordionItem>
      </Accordion>
      <Separator />
      <Collapsible>
        <CollapsibleTrigger render={<Button variant="outline" />}>Show review notes</CollapsibleTrigger>
        <CollapsibleContent className="pt-3 text-sm">Retain the selected workspace when opening supporting details.</CollapsibleContent>
      </Collapsible>
    </section>
  );
}
