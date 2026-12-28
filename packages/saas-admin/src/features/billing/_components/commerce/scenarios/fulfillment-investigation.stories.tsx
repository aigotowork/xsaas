/** @aiPurpose Render the authorized investigation page, contextual navigation and distinct read/filter failures. */
import { useEffect, useState, type ReactNode } from "react";
import { Alert, Skeleton } from "antd";
import { useLocale } from "@xsaas/i18n/client.ts";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminBillingCommerceConsoleMessages, clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { adminScene } from "../../../../_components/scenarios/admin-scene.preview.tsx";
import { sceneUserId } from "../../../../_components/scenarios/admin-data.fixture.ts";
import { loadFulfillmentInvestigation } from "../fulfillment-investigation";
import { fulfillment, queryPage } from "../../scenarios/billing.fixture.ts";
import { browserActionClient, resetFulfillmentInvestigationPreview } from "./fulfillment-investigation.preview.ts";

const returnTo = "/admin/billing/fulfillments?status=retry_wait";
const billingResource: ExternalResource = {
  id: "investigation-stripe-preview", kind: "stripe", provider: "stripe", category: "billing", areas: ["billing"],
  configurationKeys: [], bindings: [], target: { name: "acct_investigation_preview", accountId: "acct_investigation_preview", mode: "test" },
  actions: [{ id: "overview", href: "https://dashboard.stripe.com/test/dashboard", scope: "service", missingKeys: [] }],
};

const meta = {
  title: "Admin/Billing/Fulfillment investigation page",
  component: FulfillmentInvestigationScene,
  decorators: [adminScene],
  args: {
    fulfillmentId: fulfillment.id,
    pathname: `/admin/billing/fulfillments/${fulfillment.id}`,
    searchParams: { returnTo, attemptCursor: "investigation-attempt-page" },
  },
  beforeEach() {
    resetFulfillmentInvestigationPreview();
    browserActionClient.readConsoleFulfillment.mockResolvedValue(fulfillment);
    browserActionClient.readConsoleAttempts.mockResolvedValue(queryPage([]));
    browserActionClient.getAdminResources.mockResolvedValue([billingResource]);
    return resetFulfillmentInvestigationPreview;
  },
  parameters: { docs: { description: { component: "Real native HTTP investigation loader, AdminPage and resource shortcuts with typed preview reads. Scoped attempts, navigation and error composition run; no D1 or Stripe request is made." } } },
} satisfies Meta<typeof FulfillmentInvestigationScene>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ContextualFulfillmentPage: Story = {
  async play({ args, canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const t = await getMessages({ locale, module: clientAdminBillingCommerceConsoleMessages });
    const resources = await getMessages({ locale, module: clientAdminResourcesMessages });
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("heading", { level: 1, name: t.fulfillmentDetail() })).toBeVisible();
    await expect(canvas.getAllByText(args.fulfillmentId)[0]).toBeVisible();
    await expect(canvas.getByRole("link", { name: t.backToResults() })).toHaveAttribute("href", localizedPathname({ pathname: returnTo, locale }));
    await expect(canvas.getByRole("link", { name: t.fulfillments() })).toHaveAttribute("href", localizedPathname({ pathname: "/admin/billing/fulfillments", locale }));
    const resource = await canvas.findByRole("link", { name: resources.openAction({ resource: resources.kinds.stripe.name(), action: resources.actions.overview() }) });
    await expect(resource).toHaveAttribute("href", billingResource.actions[0]?.href);
    await expect(resource).toHaveAttribute("rel", "noopener noreferrer");
    await expect(canvas.getByText(t.attempts())).toBeVisible();
    await expect(browserActionClient.readConsoleFulfillment).toHaveBeenCalledTimes(1);
    await expect(browserActionClient.readConsoleFulfillment).toHaveBeenCalledWith({ fulfillmentId: args.fulfillmentId, scope: { kind: "platform" } }, { signal: expect.any(AbortSignal) });
    await expect(browserActionClient.readConsoleAttempts).toHaveBeenCalledTimes(1);
    await expect(browserActionClient.readConsoleAttempts).toHaveBeenCalledWith({ scope: { kind: "target", target: fulfillment.target }, fulfillmentId: args.fulfillmentId, time: undefined, page: { cursor: args.searchParams.attemptCursor } }, { signal: expect.any(AbortSignal) });
    await expect(browserActionClient.readConsoleFulfillment.mock.invocationCallOrder[0]).toBeLessThan(browserActionClient.readConsoleAttempts.mock.invocationCallOrder[0]);
    await expect(browserActionClient.getAdminResources).toHaveBeenCalledWith({ resolveStripeIdentity: true }, { signal: expect.any(AbortSignal) });
  },
};

export const ReadFailureRetainsInvestigationContext: Story = {
  beforeEach() {
    browserActionClient.readConsoleFulfillment.mockRejectedValue(new Error("Preview fulfillment reader unavailable"));
  },
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const t = await getMessages({ locale, module: clientAdminBillingCommerceConsoleMessages });
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("heading", { level: 1, name: t.fulfillmentDetail() })).toBeVisible();
    await expect(canvas.getByRole("alert")).toHaveTextContent(t.readFailed());
    await expect(canvas.getByRole("link", { name: t.backToResults() })).toHaveAttribute("href", localizedPathname({ pathname: returnTo, locale }));
    await expect(canvas.queryByRole("form", { name: t.retry() })).not.toBeInTheDocument();
    await expect(browserActionClient.readConsoleFulfillment).toHaveBeenCalledOnce();
    await expect(browserActionClient.readConsoleAttempts).not.toHaveBeenCalled();
  },
};

export const InvalidScopeRetainsInvestigationContext: Story = {
  args: { searchParams: { returnTo, scope: "target", workspaceId: fulfillment.workspaceId, resourceKind: "project" } },
  async play({ args, canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const t = await getMessages({ locale, module: clientAdminBillingCommerceConsoleMessages });
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("heading", { level: 1, name: t.fulfillmentDetail() })).toBeVisible();
    await expect(canvas.getByRole("alert")).toHaveTextContent(t.invalidFilters());
    await expect(canvas.getByText(args.fulfillmentId)).toBeVisible();
    await expect(canvas.getByRole("link", { name: t.backToResults() })).toHaveAttribute("href", localizedPathname({ pathname: returnTo, locale }));
    await expect(browserActionClient.readConsoleFulfillment).not.toHaveBeenCalled();
    await expect(browserActionClient.readConsoleAttempts).not.toHaveBeenCalled();
  },
};

/** @aiPurpose Mount the explicit async route loader result as a regular React screen. @aiUsage Storybook supplies arguments and typed native reads; the component cancels its loader on unmount. */
function FulfillmentInvestigationScene(args: Pick<Parameters<typeof loadFulfillmentInvestigation>[0], "fulfillmentId" | "searchParams" | "pathname">) {
  const locale = useLocale();
  const [content, setContent] = useState<ReactNode>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void loadFulfillmentInvestigation({ ...args, locale, actor: { userId: sceneUserId }, signal: controller.signal }).then((node) => {
      if (!controller.signal.aborted) {
        setContent(node);
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setFailed(true);
      }
    });
    return () => controller.abort();
  }, [args.fulfillmentId, args.pathname, args.searchParams, locale]);
  return failed ? <Alert type="error" message="Investigation preview loader failed" /> : content ?? <Skeleton active />;
}
