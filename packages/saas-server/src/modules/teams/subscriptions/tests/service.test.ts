/** @aiPurpose Preserve existing subscription behavior through explicit native collaborators. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Stripe from "stripe";

import { SITE_URL, TEAMS_DASHBOARD_PATH } from "@xsaas/app/config/constants.ts";
import { AVAILABLE_BILLING_INTERVALS, PAID_PLAN_IDS, TEAM_PLANS } from "@xsaas/app/config/constants/plans.ts";
import { REVENUE_PRESERVING_CANCEL_PARAMS, STRIPE_SUBSCRIPTION_TRANSITION_POLICY } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";
import { ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import { TEAM_ADDONS, TEAM_ADDON_IDS } from "@xsaas/app/config/constants/addons.ts";
import { isWorkspaceAddonAvailable } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";

import { createTeamSubscriptionCommands } from "../service";
import type { TeamSubscriptionDependencies, TeamSubscriptionProvider } from "../contracts";
import { classifySubscriptionItems } from "@xsaas/saas-server/modules/billing/subscriptions/items.ts";
import type { CheckoutDiscountAdmission } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import { workspace } from "../../tests/fixture";

const TEAM = workspace({ id: "team-1", slug: "acme", stripeCustomerId: "cus_123", stripeSubscriptionId: "sub_123" });
const [PLAN_ID] = PAID_PLAN_IDS;
const TRIAL_PLAN_ID = PAID_PLAN_IDS.find((planId) => (TEAM_PLANS[planId].trialDays ?? 0) > 0);
const [INTERVAL] = AVAILABLE_BILLING_INTERVALS;
const SUBSCRIPTION_POLICY_ENTRIES = Object.entries(STRIPE_SUBSCRIPTION_TRANSITION_POLICY);
const CLEARED_STATUSES = SUBSCRIPTION_POLICY_ENTRIES
  .filter(([, policy]) => policy.subscription === "clear")
  .map(([status]) => status);
const RETAINED_NO_ACCESS_STATUSES = SUBSCRIPTION_POLICY_ENTRIES
  .filter(([, policy]) => policy.subscription === "retain" && !policy.grantsPaidAccess)
  .map(([status]) => status);
const INVOICE_SUBSCRIPTION = {
  id: "sub_123",
  status: "incomplete",
  latest_invoice: { confirmation_secret: { client_secret: "pi_123_secret_abc" } },
};

function admission(overrides: Partial<CheckoutDiscountAdmission> = {}): CheckoutDiscountAdmission {
  return { admissionId: "checkout-admission", scopeKey: "scope", requestKey: "request", requestPayload: "payload",
    checkoutContext: null, snapshot: null, providerObjectId: null, createdAt: 0, ...overrides };
}

const {
  cancelSubscriptionMock, completeTrialSubscriptionMock, createPortalSessionMock, createSetupIntentMock,
  createSubscriptionMock, findTeamMock, isBillingEnabledMock, isBillingCheckoutEnabledMock,
  retrieveSubscriptionMock, updateSubscriptionMock, resolveSubscriptionPriceIdMock, getAdmissionMock, linkProviderMock,
} = vi.hoisted(() => ({
  cancelSubscriptionMock: vi.fn().mockImplementation(async (id: string) => ({ id, status: "canceled" })),
  completeTrialSubscriptionMock: vi.fn(),
  createPortalSessionMock: vi.fn(async () => ({ url: "https://billing.stripe.test/session" })),
  createSetupIntentMock: vi.fn(async () => ({ client_secret: "seti_123_secret_abc" })),
  createSubscriptionMock: vi.fn(), findTeamMock: vi.fn(),
  isBillingEnabledMock: vi.fn(() => true), isBillingCheckoutEnabledMock: vi.fn(() => true),
  retrieveSubscriptionMock: vi.fn(),
  updateSubscriptionMock: vi.fn().mockImplementation(async (id: string) => ({ id, status: "active", cancel_at_period_end: true })),
  resolveSubscriptionPriceIdMock: vi.fn(),
  getAdmissionMock: vi.fn<() => Promise<CheckoutDiscountAdmission | null>>(async () => null), linkProviderMock: vi.fn(),
}));
vi.mock("server-only", () => ({}));
// The real classifier is retained; only the deployment's price lookup is a fixture.
vi.mock("@xsaas/saas-server/modules/billing/subscriptions/prices.ts", () => ({ resolveSubscriptionPriceId: resolveSubscriptionPriceIdMock }));

const provider: TeamSubscriptionProvider = {
  subscriptions: { cancel: cancelSubscriptionMock, retrieve: retrieveSubscriptionMock, update: updateSubscriptionMock },
  setupIntents: { create: createSetupIntentMock }, billingPortal: { sessions: { create: createPortalSessionMock } },
};
const reconcileTeamFromSubscription = vi.fn();
const dependencies: TeamSubscriptionDependencies<TeamSubscriptionProvider> = {
  access: { requireTeamPermission: vi.fn(async () => ({ userId: "user-1", user: {
    id: "user-1", email: "owner@example.com", firstName: null, lastName: null,
  } })) },
  repo: { getTeam: findTeamMock }, getProvider: vi.fn(async () => provider),
  createDiscounts: () => ({ getAdmission: getAdmissionMock, linkProvider: linkProviderMock }),
  legacyCheckout: { admit: vi.fn(async () => admission()), createSubscription: createSubscriptionMock, verifyScope: vi.fn() },
  billing: { ensureCustomer: vi.fn(async () => "cus_123"), claimSubscription: vi.fn(async () => true),
    isTrialEligible: vi.fn(async () => true), reconcileSubscription: reconcileTeamFromSubscription, settleRecordedSubscription: vi.fn() },
  trials: { completeTrialSubscription: completeTrialSubscriptionMock },
  availability: { isBillingEnabled: isBillingEnabledMock, isCheckoutEnabled: isBillingCheckoutEnabledMock },
  prices: { getAddonPriceId: () => "price_addon", getPlanPriceId: () => "price_123" },
  classifyItems: classifySubscriptionItems, getPortalConfigurationId: () => undefined,
};
const { cancelSubscription, completeTrial, createBillingPortalSession, createSubscription,
  resumePayment, startTrialSetup, updateAddonQuantity } = createTeamSubscriptionCommands(dependencies);

function expectedReturnUrl({ locale, baseUrl }: { locale: Locale; baseUrl?: string }): string {
  return absoluteLocalizedUrl({ pathname: `${TEAMS_DASHBOARD_PATH}/${TEAM.slug}/billing`, locale, baseUrl });
}

describe("createBillingPortalSession", () => {
  beforeEach(() => {
    findTeamMock.mockResolvedValue(TEAM);
  });

  afterEach(() => {
    vi.clearAllMocks();
    isBillingEnabledMock.mockReturnValue(true);
  });

  // Stripe sends the user back to this URL; a bare path would let the proxy pick another locale.
  test.each(ENABLED_LOCALES)("returns to the team billing page in the request locale (%s)", async (locale) => {
    await createBillingPortalSession({ teamId: TEAM.id, getReturnContext: async () => ({ locale, baseUrl: SITE_URL }) });

    expect(createPortalSessionMock).toHaveBeenCalledWith(
      expect.objectContaining({ customer: TEAM.stripeCustomerId, locale, return_url: expectedReturnUrl({ locale }) }),
    );
  });

  test("returns to the host that served the request", async () => {
    const [locale] = ENABLED_LOCALES;
    const previewOrigin = "https://preview-123.example-preview.test";

    await createBillingPortalSession({ teamId: TEAM.id, getReturnContext: async () => ({ locale, baseUrl: previewOrigin }) });

    const returnUrl = expectedReturnUrl({ locale, baseUrl: previewOrigin });
    expect(returnUrl.startsWith(`${previewOrigin}/`)).toBe(true);
    expect(createPortalSessionMock).toHaveBeenCalledWith(expect.objectContaining({ return_url: returnUrl }));
  });

  test.each(ENABLED_LOCALES)("returns a personal owner to generic billing (%s)", async (locale) => {
    const previewOrigin = "https://personal-preview.example.test";
    findTeamMock.mockResolvedValue({ ...TEAM, personalOwnerId: "owner-id" });

    await createBillingPortalSession({ teamId: TEAM.id, getReturnContext: async () => ({ locale, baseUrl: previewOrigin }) });

    expect(createPortalSessionMock).toHaveBeenCalledWith(expect.objectContaining({
      return_url: absoluteLocalizedUrl({ pathname: "/dashboard/billing", locale, baseUrl: previewOrigin }),
      locale,
    }));
  });

  test("refuses without a portal session when billing is disabled", async () => {
    isBillingEnabledMock.mockReturnValue(false);

    await expect(createBillingPortalSession({ teamId: TEAM.id, getReturnContext: async () => ({ locale: ENABLED_LOCALES[0], baseUrl: SITE_URL }) })).rejects.toThrow();
    expect(createPortalSessionMock).not.toHaveBeenCalled();
  });
});

describe("workspace add-on availability", () => {
  const seatOnlyAddonId = TEAM_ADDON_IDS.find((id) => !isWorkspaceAddonAvailable({
    kind: "personal", limits: TEAM_ADDONS[id].limits,
  }));
  const resourceAddonId = TEAM_ADDON_IDS.find((id) => isWorkspaceAddonAvailable({
    kind: "personal", limits: TEAM_ADDONS[id].limits,
  }));

  beforeEach(() => {
    findTeamMock.mockResolvedValue({ ...TEAM, personalOwnerId: "owner-id" });
    retrieveSubscriptionMock.mockResolvedValue({ id: TEAM.stripeSubscriptionId, status: "active" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  test.skipIf(!seatOnlyAddonId)("refuses seat-only personal purchases before contacting Stripe", async () => {
    await expect(updateAddonQuantity({ teamId: TEAM.id, addonId: seatOnlyAddonId!, quantity: 1 }))
      .rejects.toMatchObject({ code: "PRECONDITION_FAILED", messageKey: "Client.Dashboard.Billing.errorAddonUnavailable" });
    expect(retrieveSubscriptionMock).not.toHaveBeenCalled();
    expect(updateSubscriptionMock).not.toHaveBeenCalled();
  });

  test.skipIf(!seatOnlyAddonId)("allows a personal owner to remove a historical seat add-on", async () => {
    retrieveSubscriptionMock.mockResolvedValue({
      id: TEAM.stripeSubscriptionId, status: "active",
      items: { data: [{ id: "si_seats", price: { id: "price_seats" }, quantity: 3 }] },
    });
    resolveSubscriptionPriceIdMock.mockReturnValue({ kind: "addon", addonId: seatOnlyAddonId });

    await expect(updateAddonQuantity({ teamId: TEAM.id, addonId: seatOnlyAddonId!, quantity: 0 }))
      .resolves.toEqual({ success: true });
    expect(updateSubscriptionMock).toHaveBeenCalledWith(TEAM.stripeSubscriptionId, {
      items: [{ id: "si_seats", deleted: true }], proration_behavior: "create_prorations",
    });
  });

  test.skipIf(!seatOnlyAddonId)("preserves shared seat add-on purchases", async () => {
    findTeamMock.mockResolvedValue(TEAM);
    await expect(updateAddonQuantity({ teamId: TEAM.id, addonId: seatOnlyAddonId!, quantity: 1 }))
      .resolves.toEqual({ success: true });
    expect(updateSubscriptionMock).toHaveBeenCalledOnce();
  });

  test.skipIf(!resourceAddonId)("preserves personal resource add-on purchases", async () => {
    await expect(updateAddonQuantity({ teamId: TEAM.id, addonId: resourceAddonId!, quantity: 1 }))
      .resolves.toEqual({ success: true });
    expect(updateSubscriptionMock).toHaveBeenCalledOnce();
  });
});

// The browser builds the Payment Element's return_url (see buildPaymentReturnUrl), so these
// actions hand out only the client secret.
describe("checkout actions", () => {
  beforeEach(() => {
    findTeamMock.mockResolvedValue(TEAM);
    getAdmissionMock.mockResolvedValue(null);
    createSubscriptionMock.mockResolvedValue(INVOICE_SUBSCRIPTION);
    retrieveSubscriptionMock.mockResolvedValue(INVOICE_SUBSCRIPTION);
  });

  afterEach(() => {
    vi.clearAllMocks();
    isBillingEnabledMock.mockReturnValue(true);
    isBillingCheckoutEnabledMock.mockReturnValue(true);
  });

  describe.skipIf(!PLAN_ID)("createSubscription", () => {
    test("refuses new purchases while keeping existing billing available", async () => {
      isBillingCheckoutEnabledMock.mockReturnValue(false);

      await expect(createSubscription({ teamId: TEAM.id, planId: PLAN_ID, interval: INTERVAL, requestKey: "checkout-request" }))
        .rejects.toMatchObject({ code: "PRECONDITION_FAILED", messageKey: "Client.Dashboard.Billing.checkoutDisabledNotice" });
      expect(createSubscriptionMock).not.toHaveBeenCalled();

      await createBillingPortalSession({ teamId: TEAM.id, getReturnContext: async () => ({ locale: ENABLED_LOCALES[0], baseUrl: SITE_URL }) });
      expect(createPortalSessionMock).toHaveBeenCalledOnce();
    });

    test("returns the invoice client secret", async () => {
      const result = await createSubscription({ teamId: TEAM.id, planId: PLAN_ID, interval: INTERVAL, requestKey: "checkout-request" });

      expect(result).toMatchObject({
        success: true,
        clientSecret: INVOICE_SUBSCRIPTION.latest_invoice.confirmation_secret.client_secret,
        subscriptionId: INVOICE_SUBSCRIPTION.id,
      });
    });

    test("replays a linked admitted subscription after new checkout is disabled", async () => {
      getAdmissionMock.mockResolvedValue(admission({ admissionId: "admitted", providerObjectId: INVOICE_SUBSCRIPTION.id }));
      isBillingCheckoutEnabledMock.mockReturnValue(false);
      const result = await createSubscription({ teamId: TEAM.id, planId: PLAN_ID, interval: INTERVAL, requestKey: "checkout-request" });
      expect(result).toMatchObject({ subscriptionId: INVOICE_SUBSCRIPTION.id });
      expect(createSubscriptionMock).not.toHaveBeenCalled();
      expect(retrieveSubscriptionMock).toHaveBeenCalledWith(INVOICE_SUBSCRIPTION.id, expect.any(Object));
    });

    test.each([
      { error: new Error("provider_unavailable"), code: "INTERNAL_SERVER_ERROR", messageKey: "Client.Dashboard.Billing.errorPaymentProvider" },
      { error: new ActionError("billing_provider_unavailable", "scope_unavailable"), code: "billing_provider_unavailable", messageKey: "Client.Dashboard.Billing.errorStartCheckout" },
    ])("preserves checkout error feedback when linked replay fails ($code)", async ({ error, code, messageKey }) => {
      getAdmissionMock.mockResolvedValue(admission({ providerObjectId: INVOICE_SUBSCRIPTION.id }));
      retrieveSubscriptionMock.mockRejectedValueOnce(error);
      await expect(createSubscription({ teamId: TEAM.id, planId: PLAN_ID, interval: INTERVAL, requestKey: "checkout-request" }))
        .rejects.toMatchObject({ code, messageKey });
      expect(createSubscriptionMock).not.toHaveBeenCalled();
      expect(reconcileTeamFromSubscription).not.toHaveBeenCalled();
    });

    test("completes a paid zero invoice without a Payment Element client secret", async () => {
      createSubscriptionMock.mockResolvedValue({ id: INVOICE_SUBSCRIPTION.id, status: "active",
        latest_invoice: { status: "paid", amount_remaining: 0, amount_due: 0, currency: "usd" } });
      const result = await createSubscription({ teamId: TEAM.id, planId: PLAN_ID, interval: INTERVAL, requestKey: "checkout-request" });
      expect(result).toMatchObject({ success: true, clientSecret: null, paymentComplete: true, initialAmountMinor: 0 });
      expect(reconcileTeamFromSubscription).toHaveBeenCalledOnce();
    });

    test("refuses without a subscription when billing is disabled", async () => {
      isBillingEnabledMock.mockReturnValue(false);

      await expect(createSubscription({ teamId: TEAM.id, planId: PLAN_ID, interval: INTERVAL, requestKey: "checkout-request" })).rejects.toThrow();
      expect(createSubscriptionMock).not.toHaveBeenCalled();
    });
  });

  describe.skipIf(!TRIAL_PLAN_ID)("startTrialSetup", () => {
    test("refuses a new trial when checkout is disabled", async () => {
      isBillingCheckoutEnabledMock.mockReturnValue(false);

      await expect(startTrialSetup({ teamId: TEAM.id, planId: TRIAL_PLAN_ID!, interval: INTERVAL })).rejects.toThrow();
      expect(createSetupIntentMock).not.toHaveBeenCalled();
    });

    // completeTrialSubscription reads the plan and interval back from this metadata.
    test("stamps the team, plan, and interval on the SetupIntent", async () => {
      const trial = { planId: TRIAL_PLAN_ID!, interval: INTERVAL };

      const result = await startTrialSetup({ teamId: TEAM.id, ...trial });

      expect(createSetupIntentMock).toHaveBeenCalledWith(
        expect.objectContaining({ metadata: { teamId: TEAM.id, ...trial } }),
      );
      expect(result).toEqual({ success: true, clientSecret: "seti_123_secret_abc" });
    });

    test("refuses without a SetupIntent when billing is disabled", async () => {
      isBillingEnabledMock.mockReturnValue(false);

      await expect(startTrialSetup({ teamId: TEAM.id, planId: TRIAL_PLAN_ID!, interval: INTERVAL })).rejects.toThrow();
      expect(createSetupIntentMock).not.toHaveBeenCalled();
    });
  });

  describe("resumePayment", () => {
    test("returns the open invoice client secret", async () => {
      const result = await resumePayment({ teamId: TEAM.id });

      expect(result).toEqual({
        success: true,
        clientSecret: INVOICE_SUBSCRIPTION.latest_invoice.confirmation_secret.client_secret,
      });
    });

    test("refuses without a Stripe read when billing is disabled", async () => {
      isBillingEnabledMock.mockReturnValue(false);

      await expect(resumePayment({ teamId: TEAM.id })).rejects.toThrow();
      expect(retrieveSubscriptionMock).not.toHaveBeenCalled();
    });

    // A paid invoice still has a client secret, but the Payment Element cannot load it.
    test("saves the live status and refuses when nothing is due", async () => {
      const paid = { ...INVOICE_SUBSCRIPTION, status: "active" };
      retrieveSubscriptionMock.mockResolvedValue(paid);

      await expect(resumePayment({ teamId: TEAM.id })).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
        messageKey: "Client.Dashboard.Billing.errorNoOpenPayment",
      });
      expect(reconcileTeamFromSubscription).toHaveBeenCalledWith({ subscription: paid });
    });
  });
});

describe("cancelSubscription", () => {
  beforeEach(() => {
    findTeamMock.mockResolvedValue(TEAM);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  test("cancels a past_due subscription now", async () => {
    retrieveSubscriptionMock.mockResolvedValue({ id: TEAM.stripeSubscriptionId, status: "past_due" });

    const result = await cancelSubscription({ teamId: TEAM.id, atPeriodEnd: false });

    expect(result).toEqual({ success: true, canceledNow: true });
    expect(cancelSubscriptionMock).toHaveBeenCalledWith(TEAM.stripeSubscriptionId, expect.anything());
    expect(updateSubscriptionMock).not.toHaveBeenCalled();
  });

  // A lost webhook can leave past_due on the page while Stripe already says active.
  test("cancels at period end when Stripe says the subscription is active", async () => {
    retrieveSubscriptionMock.mockResolvedValue({ id: TEAM.stripeSubscriptionId, status: "active" });

    const result = await cancelSubscription({ teamId: TEAM.id, atPeriodEnd: false });

    expect(result).toEqual({ success: true, canceledNow: false });
    expect(cancelSubscriptionMock).not.toHaveBeenCalled();
    expect(updateSubscriptionMock).toHaveBeenCalledWith(TEAM.stripeSubscriptionId, { cancel_at_period_end: true });
  });

  // Stripe refuses an update on an ended subscription, so the action only syncs the stale row.
  test.each(CLEARED_STATUSES)("syncs the row without a Stripe write when Stripe says %s", async (status) => {
    const current = { id: TEAM.stripeSubscriptionId, status };
    retrieveSubscriptionMock.mockResolvedValue(current);

    const result = await cancelSubscription({ teamId: TEAM.id, atPeriodEnd: false });

    expect(result).toEqual({ success: true, canceledNow: true });
    expect(cancelSubscriptionMock).not.toHaveBeenCalled();
    expect(updateSubscriptionMock).not.toHaveBeenCalled();
    expect(reconcileTeamFromSubscription).toHaveBeenCalledWith({ subscription: current });
  });

  test.each(RETAINED_NO_ACCESS_STATUSES)("cancels now when Stripe says %s", async (status) => {
    retrieveSubscriptionMock.mockResolvedValue({ id: TEAM.stripeSubscriptionId, status });

    const result = await cancelSubscription({ teamId: TEAM.id, atPeriodEnd: false });

    expect(result).toEqual({ success: true, canceledNow: true });
    expect(cancelSubscriptionMock).toHaveBeenCalledWith(TEAM.stripeSubscriptionId, REVENUE_PRESERVING_CANCEL_PARAMS);
    expect(updateSubscriptionMock).not.toHaveBeenCalled();
  });
});

// The client keeps the return query only for a retryable code (see classifyTrialCompletionFailure).
describe("completeTrial", () => {
  const TRIAL_INPUT = { teamId: TEAM.id, setupIntentId: "seti_123" };

  afterEach(() => {
    vi.restoreAllMocks();
    completeTrialSubscriptionMock.mockReset();
  });

  test("returns success once the service starts the trial", async () => {
    completeTrialSubscriptionMock.mockResolvedValue(undefined);

    await expect(completeTrial(TRIAL_INPUT)).resolves.toEqual({ success: true });
  });

  // The service maps a Stripe rejection of the payment method to this final refusal.
  test("passes the payment method refusal through unchanged", async () => {
    const refusal = new ActionError("PRECONDITION_FAILED", {
      key: "Client.Dashboard.Billing.errorTrialPaymentMethodUnsupported",
    });
    completeTrialSubscriptionMock.mockRejectedValue(refusal);

    await expect(completeTrial(TRIAL_INPUT)).rejects.toBe(refusal);
  });

  // Stripe may still have created the subscription, so the client must be able to retry.
  test.each([
    ["StripeConnectionError", Stripe.errors.StripeConnectionError],
    ["StripeAPIError", Stripe.errors.StripeAPIError],
    ["StripeRateLimitError", Stripe.errors.StripeRateLimitError],
  ])("keeps an ambiguous %s retryable", async (_name, ErrorClass) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    completeTrialSubscriptionMock.mockRejectedValue(new ErrorClass({ message: "test" }));

    await expect(completeTrial(TRIAL_INPUT)).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      messageKey: "Client.Dashboard.Billing.errorPaymentProvider",
    });
  });
});

describe("native dependency boundaries", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  test("construction performs no identity, provider or team read", () => {
    const access = { requireTeamPermission: vi.fn() };
    const repo = { getTeam: vi.fn() };
    const getProvider = vi.fn();
    createTeamSubscriptionCommands({ ...dependencies, access, repo, getProvider });
    expect(access.requireTeamPermission).not.toHaveBeenCalled();
    expect(repo.getTeam).not.toHaveBeenCalled();
    expect(getProvider).not.toHaveBeenCalled();
  });

  test("permission refusal precedes provider, team and browser return-context reads", async () => {
    const refusal = new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
    const repo = { getTeam: vi.fn() };
    const getProvider = vi.fn();
    const getReturnContext = vi.fn();
    const commands = createTeamSubscriptionCommands({ ...dependencies,
      availability: { isBillingEnabled: () => true, isCheckoutEnabled: () => true },
      access: { requireTeamPermission: async () => { throw refusal; } }, repo, getProvider });
    await expect(commands.createBillingPortalSession({ teamId: TEAM.id, getReturnContext })).rejects.toBe(refusal);
    expect(repo.getTeam).not.toHaveBeenCalled();
    expect(getProvider).not.toHaveBeenCalled();
    expect(getReturnContext).not.toHaveBeenCalled();
  });

  test("independent instances use their supplied provider", async () => {
    const availability = { isBillingEnabled: () => true, isCheckoutEnabled: () => true };
    const repo = { getTeam: async () => TEAM };
    const firstCreate = vi.fn(async () => ({ url: "https://first.example.test" }));
    const secondCreate = vi.fn(async () => ({ url: "https://second.example.test" }));
    const first = createTeamSubscriptionCommands({ ...dependencies, availability, repo,
      getProvider: async () => ({ ...provider, billingPortal: { sessions: { create: firstCreate } } }) });
    const second = createTeamSubscriptionCommands({ ...dependencies, availability, repo,
      getProvider: async () => ({ ...provider, billingPortal: { sessions: { create: secondCreate } } }) });
    const input = { teamId: TEAM.id, getReturnContext: async () => ({ locale: ENABLED_LOCALES[0], baseUrl: SITE_URL }) };
    await expect(first.createBillingPortalSession(input)).resolves.toMatchObject({ url: "https://first.example.test" });
    await expect(second.createBillingPortalSession(input)).resolves.toMatchObject({ url: "https://second.example.test" });
    expect(firstCreate).toHaveBeenCalledOnce();
    expect(secondCreate).toHaveBeenCalledOnce();
  });

  test.skipIf(!PLAN_ID)("plan changes require paid access before any proration write", async () => {
    findTeamMock.mockResolvedValue(TEAM);
    retrieveSubscriptionMock.mockResolvedValue({ id: TEAM.stripeSubscriptionId, status: "past_due" });
    const commands = createTeamSubscriptionCommands({ ...dependencies,
      availability: { isBillingEnabled: () => true, isCheckoutEnabled: () => true } });
    await expect(commands.changePlan({ teamId: TEAM.id, planId: PLAN_ID, interval: INTERVAL }))
      .rejects.toMatchObject({ code: "PRECONDITION_FAILED", messageKey: "Client.Dashboard.Billing.errorPlanChangeRequiresPaidAccess" });
    expect(updateSubscriptionMock).not.toHaveBeenCalled();
  });
});
