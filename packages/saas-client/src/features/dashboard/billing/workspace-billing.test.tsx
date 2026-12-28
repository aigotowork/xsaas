/** @aiPurpose Keep authorized local history reachable while preserving native billing admission. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PLAN_ID, TEAM_PLANS } from "@xsaas/app/config/constants/plans.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { clientDashboardBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("@xsaas/saas-client/features/dashboard/components/page-header.tsx", () => ({ PageHeader: () => <header /> }));
vi.mock("@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/plan-cards.tsx", () => ({ PlanCards: ({ canManage }: { canManage: boolean }) => <div data-plan-manage={canManage}>subscription-controls</div> }));
vi.mock("@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/addon-cards.tsx", () => ({ AddonCards: () => <div>addon-controls</div> }));
vi.mock("@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/customer-portal-button.tsx", () => ({ CustomerPortalButton: () => <button type="button">provider-portal</button> }));

const { WorkspaceBilling } = await import("./workspace-billing");
const messages = await loadCatalog(DEFAULT_LOCALE);
const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientDashboardBillingMessages });
const snapshot: Parameters<typeof WorkspaceBilling>[0] = {
  team: { id: "personal", name: "Personal", slug: "personal-slug", personalOwnerId: "owner", kind: "personal", stripeCustomerId: "existing-customer" },
  canManage: true, billingEnabled: true, trialEligible: false,
  subscription: { planId: DEFAULT_PLAN_ID, plan: TEAM_PLANS[DEFAULT_PLAN_ID], interval: "month", status: "active", planExpiresAt: null, stripeSubscriptionId: "existing-subscription", cancelAtPeriodEnd: false, needsPaymentAction: false, addons: {} },
};

function renderBilling(overrides: Partial<typeof snapshot> = {}) {
  return renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><WorkspaceBilling {...snapshot} {...overrides} /></AppIntlProvider>);
}

describe("billing collection configuration", () => {
  it("retains disabled notice and authorized local history without provider controls", () => {
    const markup = renderBilling({ billingEnabled: false, subscription: null });
    expect(markup).toContain(t.billingDisabledNotice());
    expect(markup).toContain("/dashboard/billing/history?workspaceId=personal");
    expect(markup).not.toMatch(/subscription-controls|addon-controls|provider-portal/);
  });

  it("preserves the configured subscription and portal without a checkout flag gate", () => {
    const markup = renderBilling();
    expect(markup).toContain("subscription-controls");
    expect(markup).toContain("addon-controls");
    expect(markup).toContain("provider-portal");
    expect(markup).not.toContain(t.billingDisabledNotice());
  });

  it("does not expose history or portal without live billing permission", () => {
    const markup = renderBilling({ canManage: false });
    expect(markup).not.toContain("/dashboard/billing/history?");
    expect(markup).not.toContain("provider-portal");
    expect(markup).toContain('data-plan-manage="false"');
  });
});
