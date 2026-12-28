/** @aiPurpose Exercise docs search with a controlled generated Action and real command dialog. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { searchDocsAction } from "@xsaas/app/generated/actions/content.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { clientDocsSearchMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DocsSearch } from "./docs-search";
import { MIN_QUERY_LENGTH } from "./docs-search-highlighting";

const result = { entryId: "setup", title: "Workspace setup", slug: "setup", seoDescription: null, resolvedPath: "/docs/setup", snippet: "Set up your workspace and invite a team." };
const messages = await getMessages({ locale: DEFAULT_LOCALE, module: clientDocsSearchMessages });
const meta = {
  title: "Public site/Docs/Search",
  component: DocsSearch,
  args: { registerHotkeys: true },
  parameters: { docs: { description: { component: "Search uses the real dialog, debounce, highlighting and generated Action boundary. The Storybook host aliases only that Action module to a typed stub; no content store is queried. Matching, empty, rejected request and short-query states remain mounted for native a11y scanning. Real search ranking and route transitions need application verification." } } },
  beforeEach() {
    mocked(searchDocsAction).mockReset().mockResolvedValue({ data: { results: [] } });
  },
  decorators: [(Story) => <div className="p-6"><Story /></div>],
} satisfies Meta<typeof DocsSearch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MinimumQuery: Story = {
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await expect(dialog).toHaveAccessibleName();
    await userEvent.type(within(dialog).getByRole("combobox"), "a");
    await expect(searchDocsAction).not.toHaveBeenCalled();
    const list = within(dialog).getByRole("listbox");
    const status = within(dialog).getByRole("status");
    await expect(list).toHaveAccessibleName();
    await expect(list).not.toContainElement(status);
    await expect(status).toHaveTextContent(messages.minChars({ count: MIN_QUERY_LENGTH }));
  },
};

export const MatchingResult: Story = {
  beforeEach() {
    mocked(searchDocsAction).mockResolvedValue({ data: { results: [result] } });
  },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("combobox"), "workspace");
    await expect(await within(dialog).findByRole("option")).toHaveTextContent(result.title);
    await expect(searchDocsAction).toHaveBeenCalledWith(expect.objectContaining({ q: "workspace" }));
    await expect(within(dialog).getByRole("status")).toBeEmptyDOMElement();
  },
};

export const NoResults: Story = {
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("combobox"), "missing");
    await waitFor(() => expect(searchDocsAction).toHaveBeenCalled());
    await waitFor(() => expect(within(dialog).getByRole("status")).toHaveTextContent(messages.noResults()));
    await expect(within(dialog).queryByRole("option")).not.toBeInTheDocument();
  },
};

export const RejectedRequest: Story = {
  beforeEach() {
    mocked(searchDocsAction).mockRejectedValue(new Error("Preview search unavailable"));
  },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("combobox"), "workspace");
    await waitFor(() => expect(searchDocsAction).toHaveBeenCalled());
    await expect(within(dialog).getByRole("combobox")).toHaveValue("workspace");
    await waitFor(() => expect(within(dialog).getByRole("status")).toHaveTextContent(messages.noResults()));
    await expect(within(dialog).queryByRole("option")).not.toBeInTheDocument();
  },
};

export const EscapeAndFocus: Story = {
  async play({ canvasElement }) {
    const trigger = within(canvasElement).getByRole("button");
    await userEvent.click(trigger);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await waitFor(() => expect(dialog).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
