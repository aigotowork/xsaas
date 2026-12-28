/** @aiPurpose Exercise Markdown copying, refusal, retry and native machine links. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { CopyDocsMarkdownButton } from "./copy-docs-markdown-button";

const meta = {
  title: "Public site/Docs/Markdown actions",
  component: CopyDocsMarkdownButton,
  args: { markdown: "# Reading\n\nPublished documentation.", rawMarkdownUrl: "/markdown/docs/reading", downloadUrl: "/markdown/docs/reading?download=1" },
  parameters: { docs: { description: { component: "Production Markdown actions use a replaced clipboard with teardown. Success, refusal and retry use observable button feedback. The native resource menu stays open for a11y; links are inspected without opening windows or downloading files." } } },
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
  decorators: [(Story) => <div className="p-6"><Story /></div>],
} satisfies Meta<typeof CopyDocsMarkdownButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Copy: Story = {
  async play({ args, canvasElement }) {
    const button = within(canvasElement).getAllByRole("button")[0];
    const name = button.textContent;
    await userEvent.click(button);
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(args.markdown);
    await expect(button).not.toHaveTextContent(name);
  },
};

export const RefusedThenRetried: Story = {
  async play({ args, canvasElement }) {
    const writeText = fn().mockRejectedValueOnce(new DOMException("Preview clipboard denied", "NotAllowedError")).mockResolvedValue(undefined);
    Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: writeText });
    const button = within(canvasElement).getAllByRole("button")[0];
    const name = button.textContent;
    await userEvent.click(button);
    await expect(writeText).toHaveBeenCalledTimes(1);
    await expect(button).toHaveTextContent(name);
    await userEvent.click(button);
    await expect(writeText).toHaveBeenLastCalledWith(args.markdown);
    await expect(button).not.toHaveTextContent(name);
  },
};

export const ResourceMenu: Story = {
  async play({ args, canvasElement }) {
    await userEvent.click(within(canvasElement).getAllByRole("button")[1]);
    const menu = await within(canvasElement.ownerDocument.body).findByRole("menu");
    await expect(within(menu).getAllByRole("menuitem")).toHaveLength(3);
    await expect(within(menu).getAllByRole("menuitem")[0]).toHaveAttribute("href", args.rawMarkdownUrl);
    await expect(within(menu).getAllByRole("menuitem")[2]).toHaveAttribute("href", args.downloadUrl);
  },
};
