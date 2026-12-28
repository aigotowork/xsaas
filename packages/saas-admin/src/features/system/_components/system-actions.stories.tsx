/** @aiPurpose Exercise maintenance confirmation, partial results and retained failure without purging any provider. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminOperationsSystemMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { SystemActions } from "./system-actions";
import { adminScene } from "../../_components/scenarios/admin-scene.preview.tsx";
import { runSystemAction } from "../../_components/scenarios/admin-actions.preview.ts";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminOperationsSystemMessages });
const meta = {
  title: "Admin/Operations/System actions", component: SystemActions,
  decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { availability: { purgeCloudflareCdnCache: false } },
  parameters: { docs: { description: { component: "The real grouped commands and confirmation/feedback run against a typed generated Action fixture. No rebuild, KV delete, CDN purge or Cloudflare provider is invoked." } } },
} satisfies Meta<typeof SystemActions>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ZonePurgeUnavailable: Story = {};
export const ZonePurgeConfigured: Story = { args: { availability: { purgeCloudflareCdnCache: true } }, globals: { theme: "dark" } };
export const CancelBeforeDispatch: Story = {
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getAllByRole("button", { name: t.run() })[0]);
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t.cancel() }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
    await expect(runSystemAction).not.toHaveBeenCalled();
  },
};
export const PartialOutcome: Story = {
  beforeEach() { runSystemAction.mockResolvedValue({ data: { success: false, partial: true, message: t.completed() } }); },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole("button", { name: t.run() })[0]);
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t.confirm() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(t.completed());
    await expect(runSystemAction).toHaveBeenCalledWith({ type: "rebuild-search-index" });
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
  },
};
export const FailureRetainsConfirmation: Story = {
  beforeEach() { runSystemAction.mockResolvedValue({ serverError: { code: "FORBIDDEN", message: t.failed() } }); },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getAllByRole("button", { name: t.run() })[0]);
    const dialog = await within(document.body).findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: t.confirm() });
    await userEvent.click(confirm);
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent(t.failed());
    await expect(runSystemAction).toHaveBeenCalledOnce();
    await expect(runSystemAction).toHaveBeenCalledWith({ type: "rebuild-search-index" });
    await expect(runSystemAction.mock.settledResults).toMatchObject([{ type: "fulfilled", value: { serverError: { code: "FORBIDDEN", message: t.failed() } } }]);
    await expect(dialog).toHaveAccessibleName(t.format("Actions.rebuildAll.confirmTitle"));
    await expect(dialog).toHaveTextContent(t.format("Actions.rebuildAll.confirmDescription"));
    await expect(confirm).toBeInTheDocument();
    await expect(confirm).toHaveTextContent(t.confirm());
    await waitFor(() => expect(confirm).toBeEnabled());
  },
};
