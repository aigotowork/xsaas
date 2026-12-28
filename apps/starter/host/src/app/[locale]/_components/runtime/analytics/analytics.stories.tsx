/** @aiPurpose Demonstrate production consent/collector coordination with only Google's tag and server Actions replaced. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { syncAnalyticsContextAction, revokeAnalyticsContextAction } from "@xsaas/app/generated/actions/analytics-context.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAnalyticsConsentMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { getAnalyticsConsentSnapshot } from "@xsaas/saas-server/modules/analytics/consent/index.ts";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { publicConfigFixture } from "../public-config.fixture.ts";
import { resetConsent } from "./consent/consent.preview.ts";
import { browserTagPreview, createBrowserTag } from "./browser/google-tag.preview.ts";
import { Analytics } from "./analytics";

const syncContext = mocked(syncAnalyticsContextAction);
const revokeContext = mocked(revokeAnalyticsContextAction);
const meta = {
  title: "Runtime/Analytics/Root composition",
  component: Analytics,
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: "/pricing" } },
    docs: { description: { component: "The real Analytics component, collector runtime and consent controls. Only the Google-tag module and generated context Actions use typed Storybook spies: no tag script, telemetry request or cookie mutation occurs. The scene proves local policy/commands and visible feedback; it does not prove Google ingestion, Worker admission or cross-tab behavior." } },
  },
  beforeEach() {
    const previousConfig = usePublicConfigStore.getState();
    const previousSession = useSessionStore.getState();
    const restoreConsent = resetConsent();
    useSessionStore.setState({ session: null, isLoading: false });
    usePublicConfigStore.setState({ publicConfig: {
      ...publicConfigFixture,
      analytics: { enabled: true, state: "configured-to-attempt", measurementId: "G-PREVIEW123" },
    } });
    browserTagPreview.isReady.mockReturnValue(true);
    browserTagPreview.readContext.mockImplementation((onContext) => onContext({ clientId: "1234.5678", sessionId: "1730000000" }));
    syncContext.mockResolvedValue({ data: { contextId: "preview-context" } });
    revokeContext.mockResolvedValue({ data: { revoked: true } });
    return () => {
      usePublicConfigStore.setState(previousConfig);
      useSessionStore.setState(previousSession);
      restoreConsent();
    };
  },
} satisfies Meta<typeof Analytics>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Trace a real grant to one safe page command and immediate withdrawal. @aiUsage Keep the denied preference popover open for the native accessibility gate. */
export const ExplicitGrantAndWithdrawal: Story = {
  async play({ canvasElement, globals, step }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const msg = await getMessages({ locale, module: clientAnalyticsConsentMessages });
    const body = within(canvasElement.ownerDocument.body);
    await step("Unknown consent never installs the transport", async () => {
      await userEvent.click(await within(canvasElement).findByRole("button", { name: msg.preferences() }));
      await expect(await body.findByRole("status")).toHaveTextContent(msg.status.unknown());
      await expect(createBrowserTag).not.toHaveBeenCalled();
      await expect(syncContext).not.toHaveBeenCalled();
    });
    await step("Explicit grant emits a safe public page through the inert transport", async () => {
      await userEvent.click(body.getByRole("button", { name: msg.allow() }));
      await waitFor(() => expect(createBrowserTag).toHaveBeenCalledTimes(1));
      await expect(browserTagPreview.send).toHaveBeenCalledTimes(1);
      await expect(browserTagPreview.send).toHaveBeenCalledWith(expect.objectContaining({ event: expect.objectContaining({ name: "page_view" }) }));
      await expect(syncContext).toHaveBeenCalledWith(expect.objectContaining({
        clientId: "1234.5678", sessionId: "1730000000", consentRevision: getAnalyticsConsentSnapshot().revision,
      }));
    });
    await step("Withdrawal synchronously stops the tag and revokes its context", async () => {
      await userEvent.click(body.getByRole("button", { name: msg.withdraw() }));
      await expect(browserTagPreview.stop).toHaveBeenCalledTimes(1);
      await expect(revokeContext).toHaveBeenCalledWith({ contextToken: expect.any(String) });
      await expect(body.getByRole("status")).toHaveTextContent(msg.status.denied());
      await expect(browserTagPreview.send).toHaveBeenCalledTimes(1);
    });
  },
};

/** @aiPurpose Check root consent/collector feedback against the shared dark theme. @aiUsage Reuses all actual grant and withdrawal assertions. */
export const DarkComposition: Story = { ...ExplicitGrantAndWithdrawal, globals: { theme: "dark" } };
