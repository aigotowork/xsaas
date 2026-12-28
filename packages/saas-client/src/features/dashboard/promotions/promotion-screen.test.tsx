/** @aiPurpose Verify localized server output uses real referral ingress and exposes native state distinctions. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { getPathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { PromotionScreen as PromotionScreenComponent } from "./promotion-screen";
type CustomerPromotionOverview = Parameters<typeof PromotionScreenComponent>[0]["data"];

const serverLocale = vi.hoisted(() => ({ failures: {} as Record<string, string> }));
vi.mock("@xsaas/saas-client/features/dashboard/promotions/promotion-controls.tsx", () => ({
  PromotionShareButton: ({ url }: { url: string }) => <button type="button" data-share={url}>Copy</button>,
  PromotionCheckInButton: () => <button type="button">Check in</button>,
  PromotionRedemptionForm: ({ labels }: { labels: { failures: Record<string, string> } }) => {
    serverLocale.failures = labels.failures;
    return <form method="post" />;
  },
}));

const { PromotionScreen } = await import("@xsaas/saas-client/features/dashboard/promotions/promotion-screen.tsx");

async function renderScreen({ data, locale }: { data: CustomerPromotionOverview; locale: Locale }) {
  return renderToStaticMarkup(<AppIntlProvider locale={locale} messages={await loadCatalog(locale)}><PromotionScreen data={data} page={{}} locale={locale} /></AppIntlProvider>);
}


describe("customer promotion HTTP presentation", () => {
  it.each(LOCALES)("links to credits and benefits from the top-level header in %s", async (locale) => {
    const data: CustomerPromotionOverview = {
      referral: { ok: false, error: { code: "disabled" } },
      referrals: { items: [], nextCursor: null },
      onboarding: [], checkIns: { items: [], nextCursor: null }, rewards: { items: [], nextCursor: null },
    };
    const markup = await renderScreen({ data, locale });
    const header = markup.split("</header>")[0];
    const t = await getTranslator({ locale, namespace: "Client.Promotion.Customer" });
    expect(header).toContain(`href="${getPathname({ href: "/dashboard/billing/history", locale })}"`);
    expect(header).toContain(t("viewCreditsAndBenefits"));
    expect(header).not.toContain("workspaceId");
    expect(serverLocale.failures).toEqual((await loadCatalog(locale)).Client.Promotion.Customer.failures);
  });

  it("keeps revoked referral statistics and history while hiding code sharing", async () => {
    const data: CustomerPromotionOverview = {
      referral: { ok: true, value: { code: "Revoked-AbC", codeActive: false, registered: 42, verified: 17 } },
      referrals: { items: [{ displayName: "A***", registeredAt: new Date(1000).toISOString(), verifiedAt: new Date(2000).toISOString() }], nextCursor: null },
      onboarding: [], checkIns: { items: [], nextCursor: null }, rewards: { items: [], nextCursor: null },
    };
    const markup = await renderScreen({ data, locale: "en" });
    expect(markup).toContain("42");
    expect(markup).toContain("17");
    expect(markup).toContain("A***");
    expect(markup).not.toContain("Revoked-AbC");
    expect(markup).not.toContain("data-share");
  });

  it.each(LOCALES)("localizes native read refusals and uses readable fallback for unknown transport codes in %s", async (locale) => {
    const data: CustomerPromotionOverview = {
      referral: { ok: false, error: { code: "not_active" } },
      referrals: { items: [], nextCursor: null }, onboarding: [], rewards: { items: [], nextCursor: null },
      checkIns: { items: [{
        campaignId: "check-in", ruleKey: "daily", name: "Daily reward",
        status: { ok: false, error: { code: "new_transport_reason" } },
      }], nextCursor: null },
    };
    const markup = await renderScreen({ data, locale });
    const messages = (await loadCatalog(locale)).Client.Promotion.Customer;
    expect(markup).toContain(messages.failures.not_active);
    expect(markup).toContain(messages.failed);
    expect(markup).not.toContain("new_transport_reason");
    expect(markup).not.toContain("failures.not_active");
  });

  describe.each(LOCALES)("newcomer feedback in %s", (locale) => {
    it.each([
      { admission: "rejected", rejectionCode: "budget_exhausted", expected: "failures.budget_exhausted" },
      { admission: "rejected", rejectionCode: "not_ready", expected: "failures.not_ready" },
      { admission: "rejected", expected: "admissionRejected" },
      { admission: "accepted", expected: "admissionAccepted" },
      { admission: "pending", expected: "admissionPending" },
    ] as const)("renders $expected from the safe customer projection", async ({ expected, ...admission }) => {
      const data: CustomerPromotionOverview = {
        referral: { ok: false, error: { code: "disabled" } }, referrals: { items: [], nextCursor: null },
        onboarding: [{
          campaignId: "welcome", campaignRevision: 1, ruleKey: "gift", startsAt: new Date(1000).toISOString(),
          planned: 0, succeeded: 0, pending: 0, blocked: 0, canceled: 0, nextStartsAt: null, endsAt: null,
          ...admission,
        }],
        checkIns: { items: [], nextCursor: null }, rewards: { items: [], nextCursor: null },
      };
      const markup = await renderScreen({ data, locale });
      const t = await getTranslator({ locale, namespace: "Client.Promotion.Customer" });
      expect(markup).toContain(t(expected));
      expect(markup).toContain(t("progress", { succeeded: 0, planned: 0 }));
      expect(markup).not.toMatch(/budget_exhausted|not_ready|rejectionCode|retryable|workspaceId|sourceId/);
    });
  });

  it("shares through actual localized capture and keeps partial reversal/expiry distinct", async () => {
    const data: CustomerPromotionOverview = {
      referral: { ok: true, value: { code: "Share_AbC", codeActive: true, registered: 3, verified: 2 } },
      referrals: { items: [], nextCursor: null },
      onboarding: [{ campaignId: "welcome", campaignRevision: 1, ruleKey: "gift", startsAt: new Date(1000).toISOString(), planned: 7, succeeded: 2, pending: 5, blocked: 0, canceled: 0, admission: "accepted", nextStartsAt: new Date(2000).toISOString(), endsAt: new Date(9000).toISOString() }],
      checkIns: { items: [], nextCursor: null },
      rewards: { items: ["partially_reversed", "expired"].map((state, index) => ({
        rewardId: `reward-${index}`, campaignId: "campaign", campaignRevision: 1, ruleKey: "gift", occurrence: index,
        packageRef: { id: "reward-package", revision: 1 }, quantity: 1, startsAt: new Date(1000).toISOString(), expiresAt: null,
        assetExpiresAt: new Date(9000).toISOString(), status: "succeeded" as const,
        displayState: state as "partially_reversed" | "expired", fulfillmentIds: ["original-fulfillment"],
      })), nextCursor: "next-page" },
    };
    const markup = await renderScreen({ data, locale: "es" });
    const t = await getTranslator({ locale: "es", namespace: "Client.Promotion.Customer" });
    const url = new URL(getPathname({ href: "/r/Share_AbC", locale: "es" }), SITE_URL).href;
    expect(markup).toContain(url);
    expect(markup).toContain(t("states.partially_reversed"));
    expect(markup).toContain(t("states.expired"));
    expect(markup).toContain(t("progress", { succeeded: 2, planned: 7 }));
    expect(markup).toContain(t("onboardingDescription"));
    expect(markup).toContain("original-fulfillment");
    expect(markup).toContain("rewardCursor=next-page");
    expect(markup).not.toContain("sign-up?ref=");
  });
});
