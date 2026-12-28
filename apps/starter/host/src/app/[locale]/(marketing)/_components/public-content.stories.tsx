/** @aiPurpose Exercise public information composition and copyable agent instructions. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { DocumentIcon } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { AgentCodeBlock } from "./agent-code-block";
import { PublicFeatureGrid, PublicResourceLinks, PublicSection, PublicSteps } from "./content-sections";

const snippet = 'curl /api/v1/openapi.json';
const meta = {
  title: "Public site/Content/Information and code",
  component: PublicSection,
  subcomponents: { PublicFeatureGrid, PublicSteps, PublicResourceLinks, AgentCodeBlock },
  args: { id: "reading-guides", title: "Read and connect", children: null },
  parameters: { docs: { description: { component: "Real public page blocks preserve section hierarchy, ordered instructions, internal and external destinations, and copyable public snippets. These are illustrative fixtures, not product claims. Clipboard writes are replaced and restored for the copy scenario." } } },
  decorators: [(Story) => <div className="mx-auto max-w-5xl p-6"><Story /></div>],
} satisfies Meta<typeof PublicSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Information: Story = {
  render: (args) => <PublicSection {...args}><PublicFeatureGrid items={[{ title: "Documentation", description: "Read the guide before connecting a client.", icon: DocumentIcon }]} /><PublicSteps steps={[{ title: "Review access", description: "Choose the permissions required by your workflow." }, { title: "Connect a client", description: "Use the documented endpoint with your own credential." }]} /><PublicResourceLinks links={[{ title: "API reference", description: "Inspect the published operations.", href: "/docs/api" }, { title: "OpenAPI document", description: "Read the machine contract.", href: "https://example.com/openapi.json" }]} /></PublicSection>,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("region", { name: "Read and connect" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: /OpenAPI document/ })).toHaveAttribute("href", "https://example.com/openapi.json");
    await expect(canvas.getAllByRole("listitem")).toHaveLength(4);
  },
};

export const CopyInstructions: Story = {
  beforeEach() {
    const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: fn().mockResolvedValue(undefined) } });
    return () => {
      if (descriptor) {
        Object.defineProperty(navigator, "clipboard", descriptor);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    };
  },
  render: () => <AgentCodeBlock value={snippet} label="Inspect the public contract" copyLabel="Copy inspection command" />,
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Copy inspection command" }));
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(snippet);
  },
};
