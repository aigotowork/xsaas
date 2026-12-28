/** @aiPurpose Verify real typed Promotion forms render localized controls and units without payload editors. */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { AdminConsoleProvider } from "@xsaas/saas-admin/features/_components/console/console-provider.tsx";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { PromotionCampaign, PromotionRule } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { CampaignEditor } from "../_components/campaign-editor";
import { StripeResourceForm } from "../_components/stripe-resource-form";
import { CodeBatchForm, IssuanceProposalComparison } from "../_components/code-batch-form";
import { RewardRecovery } from "../_components/reward-recovery";
import { PromotionWorkspace } from "../_components/workspace";

vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@xsaas/app/generated/browser/admin-promotions.ts", () => Object.fromEntries([
  "createPromotionDraftAction", "updatePromotionDraftAction", "previewPromotionDraftAction", "listPromotionResourcesAction",
  "preparePromotionResourceAction", "createPromotionResourceAction", "importPromotionResourceAction", "createPromotionCodeBatchAction",
  "listPromotionRewardsAction", "retryPromotionRewardAction", "listPromotionCampaignsAction", "publishPromotionAction", "setPromotionStateAction",
  "getPromotionResourceAction", "disablePromotionResourceAction", "syncPromotionResourceAction", "recoverPromotionResourceAction",
  "readPromotionResourceContextAction",
  "listPromotionCodeBatchesAction", "listPromotionCodesAction", "getPromotionCodeBatchAction", "getPromotionCodeAction", "disablePromotionCodeBatchAction", "disablePromotionCodeAction",
].map((name) => [name, vi.fn()])));

test.each(ENABLED_LOCALES)("staff forms render catalog labels, units and real actions in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Promotion.Admin;
  const markup = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><AdminConsoleProvider>
    <CampaignEditor campaign={null} onSaved={() => {}} />
    <StripeResourceForm onStored={() => {}} />
    <CodeBatchForm staffUserId="staff" initialCampaignId="campaign" onCreated={() => {}} />
    <RewardRecovery />
  </AdminConsoleProvider></AppIntlProvider>);
  for (const label of [copy.startsUtc, copy.endsUtc, copy.budgetUnits, copy.packageRevision, copy.basisPoints, copy.batchMaximumClaims, copy.maximumUserClaims, copy.retryHelp, copy.intendedRevision, copy.eligibleProducts, copy.accountId, copy.mode, copy.registeredAfter, copy.registeredBefore, copy.productConditionsUnavailable]) {
    expect(markup).toContain(label);
  }
  expect(markup.match(/<form\b/g)).toHaveLength(4);
  expect(markup).not.toContain("<textarea");
  expect(markup).toContain('type="datetime-local"');
  expect(markup).toContain(copy.saveDraft);
  expect(markup).toContain(copy.prepare);
  expect(markup).toContain(copy.generateCodes);
  expect(markup).not.toContain('name="scope.accountId"');
  expect(markup).not.toContain('name="scope.mode"');
  expect(markup).not.toContain('name="terms.couponResourceId"');
});

test("checkout and amount-ratio referral rules expose native fields", async () => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const copy = messages.Client.Promotion.Admin;
  const base = { key: "rule", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false };
  const rules: PromotionRule[] = [
    { ...base, kind: "checkout_discount", conditions: { ...base.conditions, productRefs: [{ id: "checkout-product", revision: 1 }] }, checkoutDiscount: { resourceOperationId: "operation", sessionGraceSeconds: 1800 } },
    { ...base, key: "referral", kind: "referral_payment", referralPayment: { firstPayments: 3, waitingSeconds: 60, paymentWindowSeconds: 7776000, combinesWithDiscount: false,
      productRefs: [{ id: "product", revision: 1 }], reward: { kind: "amount_ratio", packageRef: { id: "package", revision: 1 }, currency: "usd", quantityNumerator: 10, minorDenominator: 100, maximumQuantity: 100, budgetUnitsPerQuantity: 1 } } },
  ];
  const campaign: PromotionCampaign = { campaignId: "campaign", state: "draft", draftVersion: 1, activeRevision: null, createdAt: 1000, updatedAt: 1000,
    draft: { name: "Campaign", startsAt: 1000, endsAt: 100000, limits: { campaignClaims: 100, userClaims: 3, userPeriodClaims: 3, budgetUnits: 100 }, rules } };
  const markup = renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><AdminConsoleProvider><CampaignEditor campaign={campaign} onSaved={() => {}} /></AdminConsoleProvider></AppIntlProvider>);
  for (const label of [copy.resourceOperationId, copy.sessionGraceSeconds, copy.firstPayments, copy.waitingSeconds, copy.quantityNumerator, copy.minorDenominator, copy.maximumQuantity]) {
    expect(markup).toContain(label);
  }
  expect(markup).not.toContain("<textarea");
  expect(markup).toContain('name="rules.0.conditions.productRefs.0.id"');
  expect(markup).toContain('name="rules.1.referralPayment.productRefs.0.id"');
  expect(markup.split(copy.addProduct)).toHaveLength(3);
});

test.each(["onboarding", "referral_registration", "check_in", "redeem_package"] as const)("%s keeps registration fields and makes legacy products explicitly removable", async (kind) => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const copy = messages.Client.Promotion.Admin;
  const rule: PromotionRule = { key: "rule", kind, conditions: { verifiedOnly: true, personalOnly: true, registeredAfter: 0 }, combinesWithReferral: false,
    reward: { packageRef: { id: "package", revision: 1 }, quantity: 1, budgetUnits: 1, delaySeconds: 0 },
    ...(kind === "check_in" ? { checkIn: { kind: "calendar_day", timeZone: "UTC" } as const } : {}) };
  const campaign: PromotionCampaign = { campaignId: "campaign", state: "draft", draftVersion: 1, activeRevision: 1, createdAt: 1000, updatedAt: 1000,
    draft: { name: "Campaign", startsAt: 1000, endsAt: 100000, limits: { campaignClaims: 100, userClaims: 3, userPeriodClaims: 3, budgetUnits: 100 }, rules: [rule] } };
  const render = () => renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><AdminConsoleProvider><CampaignEditor campaign={campaign} onSaved={() => {}} /></AdminConsoleProvider></AppIntlProvider>);
  const empty = render();
  expect(empty).toContain(copy.registeredAfter);
  expect(empty).toContain(copy.registeredBefore);
  expect(empty).toContain(copy.productConditionsUnavailable);
  expect(empty).not.toContain(copy.addProduct);
  rule.conditions.productRefs = [{ id: "legacy-product", revision: 1 }];
  const legacy = render();
  expect(legacy).toContain('value="legacy-product"');
  expect(legacy).toContain(copy.productConditionsUnavailable);
  expect(legacy).not.toContain(copy.addProduct);
  const productAt = legacy.indexOf('value="legacy-product"');
  expect(legacy.slice(productAt, legacy.indexOf("</button>", productAt))).toContain(copy.remove);
});

test("workspace uses localized subject tabs around the initial campaign collection", async () => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const copy = messages.Client.Promotion.Admin;
  const markup = renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><AdminConsoleProvider><PromotionWorkspace staffUserId="staff" campaigns={{ items: [], nextCursor: null }} /></AdminConsoleProvider></AppIntlProvider>);
  for (const label of [copy.campaigns, copy.codes, copy.stripe, copy.rewards, copy.newCampaign]) {
    expect(markup).toContain(label);
  }
});

test("resource writes remain blocked until verified context is loaded and campaign binding is readonly", async () => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const copy = messages.Client.Promotion.Admin;
  const markup = renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><AdminConsoleProvider>
    <StripeResourceForm binding={{ campaignId: "bound-campaign", revision: 3, ruleKey: "discount" }} onStored={() => {}} />
  </AdminConsoleProvider></AppIntlProvider>);
  for (const label of [copy.prepare, copy.create]) {
    const labelAt = markup.indexOf(label);
    expect(labelAt).toBeGreaterThan(0);
    expect(markup.slice(markup.lastIndexOf("<button", labelAt), labelAt)).toContain("disabled");
  }
  expect(markup).toContain("bound-campaign");
  expect(markup).not.toContain('name="campaignId"');
  expect(markup).not.toContain('name="scope.accountId"');
});

test("same-key correction displays actual original winner and parameter differences without claiming correction applied", async () => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const copy = messages.Client.Promotion.Admin;
  const command = { requestKey: "original-key", campaignId: "campaign", ruleKey: "redeem", label: "Original winner label", count: 1,
    batchMaximumClaims: 1, maximumClaims: 1, maximumUserClaims: 1, startsAt: 1000, endsAt: 100000 };
  const draft = { kind: "saved", command, correction: { ...command, label: "Proposed correction label", maximumClaims: 2 },
    phase: "dispatched", attemptId: "corrected-attempt", refusalCode: "not_eligible" } as const;
  const receipt = { batch: { batchId: "original-batch", campaignId: command.campaignId, ruleKey: command.ruleKey, label: command.label,
    count: 1, maximumClaims: 1, disabledAt: null, createdAt: 1000 }, codes: [{ codeId: "original-code", code: "original-secret", batchId: "original-batch",
    campaignId: command.campaignId, ruleKey: command.ruleKey, maximumClaims: 1, maximumUserClaims: 1, startsAt: command.startsAt,
    endsAt: command.endsAt, disabledAt: null, createdAt: 1000 }] };
  const render = (value: typeof receipt) => renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><AdminConsoleProvider>
    <IssuanceProposalComparison draft={draft} receipt={value} />
  </AdminConsoleProvider></AppIntlProvider>);
  const markup = render(receipt);
  for (const label of [copy.issuanceCorrectionLost, copy.issuanceOriginalTerms, copy.issuanceCorrectedTerms, copy.issuanceCommittedTerms, command.label, draft.correction.label]) {
    expect(markup).toContain(label);
  }
  expect(markup).not.toContain("original-secret");
  const correctedReceipt = { ...receipt, batch: { ...receipt.batch, label: draft.correction.label }, codes: receipt.codes.map((code) => ({ ...code, maximumClaims: 2 })) };
  expect(render(correctedReceipt)).not.toContain(copy.issuanceCorrectionLost);
});
