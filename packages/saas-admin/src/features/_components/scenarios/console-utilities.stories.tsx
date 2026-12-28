/** @aiPurpose Exercise real resource disclosure, clipboard feedback and missing-date presentation without providers. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminConfigMessages, clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { AdminHelpPopover } from "../console/admin-help-popover";
import { ExternalResourceLinks } from "../console/external-resource-links";
import { CopyActionsCell } from "../copy-actions-cell";
import { RelativeDateCell } from "../relative-date-cell";
import { adminScene, clipboardWrite, controlledClipboard } from "./admin-scene.preview.tsx";
import { sceneDate, sceneUserId } from "./admin-data.fixture.ts";

const resources: ExternalResource[] = [{
  id: "scene-d1", kind: "d1", provider: "cloudflare", category: "infrastructure", areas: ["database"],
  configurationKeys: [], bindings: ["DB"], target: { name: "support-db", accountId: null, mode: null },
  actions: [{ id: "overview", href: "https://dash.cloudflare.com/", scope: "service", missingKeys: ["CLOUDFLARE_ACCOUNT_ID"] }],
}];
const meta = {
  title: "Admin/Console/Utilities",
  component: ExternalResourceLinks,
  subcomponents: { AdminHelpPopover, CopyActionsCell, RelativeDateCell },
  decorators: [adminScene],
  args: { resources },
} satisfies Meta<typeof ExternalResourceLinks>;
export default meta;
type Story = StoryObj<typeof meta>;

export const DiscloseResource: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminResourcesMessages });
    const canvas = within(canvasElement);
    const summary = canvas.getByRole("button", { name: `${t.technicalDetails()}: ${t.kinds.d1.name()}` });
    summary.focus();
    await waitFor(() => expect(within(canvasElement.ownerDocument.body).getByText("CLOUDFLARE_ACCOUNT_ID")).toBeVisible());
    const link = canvas.getByRole("link");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toHaveAttribute("target", "_blank");
  },
};
export const DetailedResource: Story = { args: { variant: "detailed" }, globals: { theme: "dark", locale: "es" } };
export const NoResources: Story = {
  args: { resources: [] },
  async play({ canvasElement }) {
    await expect(within(canvasElement).queryByRole("link")).not.toBeInTheDocument();
  },
};
export const CopyAndDates: Story = {
  beforeEach: controlledClipboard,
  render: () => <div className="flex items-center gap-4">
    <CopyActionsCell actions={[{ label: sceneUserId, value: sceneUserId }]} />
    <RelativeDateCell value={sceneDate} /><RelativeDateCell value={null} />
  </div>,
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button"));
    await userEvent.click(await within(document.body).findByRole("menuitem", { name: sceneUserId }));
    await waitFor(() => expect(clipboardWrite).toHaveBeenCalledWith(sceneUserId));
  },
};

export const KeyboardHelpDisclosure: Story = {
  render: () => <HelpPopoverScenario />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminConfigMessages });
    const trigger = within(canvasElement).getByRole("button", { name: t.noticeTitle() });
    const portal = within(canvasElement.ownerDocument.body);
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    const guidance = await portal.findByText(t.updateHelp());
    await waitFor(() => expect(guidance).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
    await expect(trigger).toHaveFocus();
    await waitFor(() => expect(guidance).not.toBeVisible());
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "true"));
    const reopenedGuidance = await portal.findByText(t.updateHelp());
    await waitFor(() => expect(reopenedGuidance).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
    await expect(trigger).toHaveFocus();
    await waitFor(() => expect(reopenedGuidance).not.toBeVisible());
  },
};

function HelpPopoverScenario() {
  const t = useMessages(clientAdminConfigMessages);
  return <AdminHelpPopover title={t.noticeTitle()}><p>{t.updateHelp()}</p></AdminHelpPopover>;
}
