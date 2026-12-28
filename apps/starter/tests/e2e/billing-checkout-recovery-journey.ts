/** @aiPurpose Reuse the production staff journey after main creates a real provider-lost original Checkout. */
import { expect } from "vitest";
import type { Page, Request, Route } from "playwright";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { clickHydratedLocator } from "./app-frame";
import { fillPromotionField, openPromotionPath } from "./promotion-workflow-helpers";
import { sqlStringLiteral } from "./local-wrangler-state";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { canonical, targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { checkoutLinkRecoverySchema, type CheckoutLinkRecoveryCommand } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";
import { checkoutRecoveryStorageKey, readCheckoutRecoveryDraft } from "@xsaas/saas-server/modules/administration/billing/checkout-recovery/draft.ts";
import { isCheckoutLinkRecoveryRequest, checkoutLinkRecoveryArgument } from "./billing-checkout-recovery-request";

const copy = DEFAULT_MESSAGES.Client.Admin.Billing.CommerceConsole.checkoutRecovery;
const timeout = scaleE2ETimeout(10_000);
const REASON = "Recover the verified original Checkout association";
const count = z.number().int().nonnegative();
const evidenceSchema = z.strictObject({ purchaseCount: count, admissionCount: count,
  purchaseSession: checkoutLinkRecoverySchema.shape.sessionId.nullable(), admissionSession: checkoutLinkRecoverySchema.shape.sessionId.nullable(),
  commands: count, exactCommand: z.string().max(16_384).nullable(), audits: count, exactAudit: count,
  money: count, facts: count, effects: count, sources: count, grants: count, ledger: count,
});

/** Main calls this after isolated native startCheckout + real Stripe create + deliberate provider-reply loss.
 * No seeded links or mocked browser success can satisfy its independent original-pair evidence checks.
 * SOURCE ONLY: real Sandbox setup/runner integration and browser execution belong to main. */
// oxlint-disable-next-line project/no-unused-module-exports -- main imports this journey from its isolated Sandbox runner SOURCE.
export async function runOriginalCheckoutRecoveryJourney({ page, original, querySql, loseSuccessfulReply = false }: {
  page: Page; original: OriginalCheckoutRecovery; querySql: SqlReader; loseSuccessfulReply?: boolean;
}) {
  await assertOriginalEvidence({ original, querySql, linked: false });
  const calls: string[] = [];
  const capture = (request: Request) => {
    const action = request.headers()["next-action"];
    if (action?.endsWith("#inspectCheckoutRecoveryAction") || action?.endsWith("#recoverCheckoutLinkAction")) {
      calls.push(action);
    }
  };
  page.on("request", capture);
  let dropReply: ((route: Route) => Promise<void>) | undefined;
  try {
    await openPromotionPath({ page, pathname: `/admin/billing/purchases/${encodeURIComponent(original.purchaseId)}` });
    const block = recoveryBlock({ page, purchaseId: original.purchaseId });
    await expect.poll(() => block.getByText(copy.links.unlinked, { exact: true }).count(), { timeout }).toBe(1);
    await block.getByText(copy.verifiedOnly, { exact: true }).waitFor({ state: "visible", timeout });
    expect(calls).toEqual([]);
    const localReply = page.waitForResponse((response) => response.request().headers()["next-action"]?.endsWith("#readCheckoutRecoveryAction") === true);
    await clickHydratedLocator(block.getByRole("button", { name: copy.refreshLocal, exact: true }));
    await localReply;
    expect(calls).toEqual([]);
    await clickHydratedLocator(block.getByRole("button", { name: copy.inspect, exact: true }));
    await block.locator('[data-checkout-recovery-resolution="verified_original"]').waitFor({ state: "visible", timeout });
    await expect.poll(() => block.getByText(original.sessionId, { exact: true }).count(), { timeout }).toBeGreaterThan(0);
    await fillPromotionField({ scope: block, label: copy.reasonLabel, value: REASON });
    let dropped: CheckoutLinkRecoveryCommand | null = null;
    const pathname = new URL(page.url()).pathname;
    const origin = new URL(page.url()).origin;
    if (loseSuccessfulReply) {
      dropReply = async (route) => {
        const request = route.request();
        if (!isCheckoutLinkRecoveryRequest({ method: request.method(), url: request.url(), headers: request.headers(), origin, pathname })) {
          await route.continue();
          return;
        }
        const command = checkoutLinkRecoveryArgument(request.postDataJSON());
        const saved = await savedCommand({ page, original });
        expect(command).toEqual(saved);
        expect(command).toMatchObject({ purchaseId: original.purchaseId, target: original.target, sessionId: original.sessionId, reason: REASON });
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        if (!command) {
          throw new Error("recovery_original_command_missing");
        }
        await assertOriginalEvidence({ original, querySql, linked: true, command });
        dropped = command;
        await route.abort("failed");
      };
      await page.route("**/*", dropReply);
    }
    await clickHydratedLocator(block.getByRole("button", { name: copy.recover, exact: true }));
    await block.locator('[data-checkout-recovery-command="saved"]').waitFor({ state: "attached", timeout });
    const command = await savedCommand({ page, original });
    if (loseSuccessfulReply) {
      await expect.poll(() => dropped, { timeout }).toEqual(command);
      await block.getByText(copy.unknown, { exact: true }).waitFor({ state: "visible", timeout });
      await page.unroute("**/*", dropReply);
      dropReply = undefined;
      const beforeReload = calls.length;
      await page.reload();
      await block.getByRole("button", { name: copy.replay, exact: true }).waitFor({ state: "visible", timeout });
      expect(await savedCommand({ page, original })).toEqual(command);
      expect(calls).toHaveLength(beforeReload);
      await clickHydratedLocator(block.getByRole("button", { name: copy.replay, exact: true }));
      await block.getByText(copy.replayed, { exact: true }).waitFor({ state: "visible", timeout });
    }
    await block.getByText(copy.recorded, { exact: true }).waitFor({ state: "visible", timeout });
    await block.getByText(copy.localConfirmed, { exact: true }).waitFor({ state: "visible", timeout });
    const receiptEvidence = await assertOriginalEvidence({ original, querySql, linked: true, command });
    expect(await savedCommand({ page, original })).toEqual(command);
    return { command, receiptEvidence };
  } finally {
    if (dropReply) {
      await page.unroute("**/*", dropReply);
    }
    page.off("request", capture);
  }
}

export interface OriginalCheckoutRecovery {
  purchaseId: string; target: BillingTarget; sessionId: string; admissionId: string | null; staffUserId: string;
}
type SqlReader = (input: { sql: string }) => Promise<string>;

export function recoveryBlock({ page, purchaseId }: { page: Page; purchaseId: string }) {
  return page.locator(`[data-checkout-recovery-purchase="${purchaseId}"]`);
}

export async function savedCommand({ page, original }: { page: Page; original: OriginalCheckoutRecovery }): Promise<CheckoutLinkRecoveryCommand> {
  const scope = { installation: new URL(page.url()).origin, staffUserId: original.staffUserId, purchaseId: original.purchaseId, target: original.target };
  const raw = await page.evaluate((key) => window.sessionStorage.getItem(key), checkoutRecoveryStorageKey(scope));
  const loaded = readCheckoutRecoveryDraft({ scope, storage: { getItem: () => raw, setItem() {
    throw new Error("read_only");
  } } });
  if (loaded.kind !== "saved") {
    throw new Error("recovery_saved_command_missing_or_invalid");
  }
  return loaded.command;
}

async function assertOriginalEvidence({ original, querySql, linked, command }: {
  original: OriginalCheckoutRecovery; querySql: SqlReader; linked: boolean; command?: CheckoutLinkRecoveryCommand;
}) {
  const purchase = sqlStringLiteral(original.purchaseId);
  const scope = sqlStringLiteral(targetKey(original.target));
  const session = sqlStringLiteral(original.sessionId);
  const admission = original.admissionId ? sqlStringLiteral(original.admissionId) : "NULL";
  const key = command ? sqlStringLiteral(canonical([original.staffUserId, command.requestKey])) : "NULL";
  const raw = await querySql({ sql: `SELECT json_object(
    'purchaseCount',(SELECT count(*) FROM billing_purchase WHERE id=${purchase} AND scopeKey=${scope}),
    'admissionCount',(SELECT count(*) FROM promotion_checkout_admission WHERE admissionId=${admission} AND scopeKey=${scope}),
    'purchaseSession',(SELECT checkoutSessionId FROM billing_purchase WHERE id=${purchase} AND scopeKey=${scope}),
    'admissionSession',(SELECT providerObjectId FROM promotion_checkout_admission WHERE admissionId=${admission}),
    'commands',(SELECT count(*) FROM billing_commerce_request WHERE scopeKey='checkout-link-recovery' AND requestKey=${key}),
    'exactCommand',(SELECT parameters FROM billing_commerce_request WHERE scopeKey='checkout-link-recovery' AND requestKey=${key}),
    'audits',(SELECT count(*) FROM billing_event WHERE correlationId=${purchase} AND type='checkout.link_recovered'),
    'exactAudit',(SELECT count(*) FROM billing_event WHERE correlationId=${purchase} AND type='checkout.link_recovered' AND actorId=${sqlStringLiteral(original.staffUserId)} AND json_extract(change,'$.sessionId')=${session}),
    'money',(SELECT count(*) FROM commerce_payment_snapshot WHERE workspaceId=${sqlStringLiteral(original.target.workspaceId)}),
    'facts',(SELECT count(*) FROM billing_payment_fact WHERE purchaseId=${purchase}),
    'effects',(SELECT count(*) FROM billing_fulfillment WHERE scopeKey=${scope}),
    'sources',(SELECT count(*) FROM billing_source WHERE scopeKey=${scope}),
    'grants',(SELECT count(*) FROM billing_grant WHERE scopeKey=${scope}),
    'ledger',(SELECT count(*) FROM billing_ledger WHERE scopeKey=${scope}))` });
  const evidence = evidenceSchema.parse(JSON.parse(raw));
  expect(evidence.purchaseCount).toBe(1);
  expect(evidence.admissionCount).toBe(original.admissionId ? 1 : 0);
  expect(evidence.purchaseSession).toBe(linked ? original.sessionId : null);
  expect(evidence.admissionSession).toBe(linked && original.admissionId ? original.sessionId : null);
  expect(evidence.commands).toBe(linked ? 1 : 0);
  expect(evidence.audits).toBe(linked ? 1 : 0);
  expect(evidence.exactAudit).toBe(linked ? 1 : 0);
  expect([evidence.money, evidence.facts, evidence.effects, evidence.sources, evidence.grants, evidence.ledger]).toEqual([0, 0, 0, 0, 0, 0]);
  if (linked && command) {
    if (!evidence.exactCommand) {
      throw new Error("recovery_original_receipt_missing");
    }
    expect(JSON.parse(evidence.exactCommand)).toEqual({ admissionId: original.admissionId,
      command: canonical({ method: "checkout-link-recovery", input: command, actorId: original.staffUserId }) });
  }
  return evidence;
}
