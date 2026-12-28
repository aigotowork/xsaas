/** @aiPurpose Recover bounded committed commerce sources with isolated failures and expiring cursors. */
import "server-only";
import { ANALYTICS_LIMITS } from "../../contracts";
import { commerceContextSourceKey } from "./producer";
import { parseCommerceRecoveryCursor } from "./selectors";
import type { CommerceAnalyticsRecovery, CommerceAnalyticsRecoveryDependencies, CommerceRecoveryFact, CommerceRecoveryProvider, CommerceRecoveryCheckout } from "./contracts";

const RECOVERY_LIMIT = 50;
const PROVIDER_PAGE_SIZE = 100;
const RECOVERY_CURSOR_KEY = "analytics:commerce-recovery-cursor";
const CHECKOUT_RECOVERY_CURSOR_KEY = "analytics:commerce-checkout-recovery-cursor";
const RECOVERY_CURSOR_TTL_SECONDS = 24 * 60 * 60;

export function createCommerceAnalyticsRecovery(dependencies: CommerceAnalyticsRecoveryDependencies): CommerceAnalyticsRecovery {
  return { recover: recoverCommerceAnalytics };

  async function recoverCommerceAnalytics({ now, limit }: { now: Date; limit: number }): Promise<number> {
    if (!dependencies.enabled() || !Number.isSafeInteger(now.getTime())) {
      return 0;
    }
    const [cursorValue, checkoutCursorValue] = await Promise.all([
      dependencies.cursors.get(RECOVERY_CURSOR_KEY), dependencies.cursors.get(CHECKOUT_RECOVERY_CURSOR_KEY),
    ]);
    const cursor = parseCommerceRecoveryCursor(cursorValue);
    const checkoutCursor = parseCommerceRecoveryCursor(checkoutCursorValue);
    const pageLimit = Number.isSafeInteger(limit) ? Math.min(RECOVERY_LIMIT, Math.max(1, limit)) : 1;
    const factLimit = Math.ceil(pageLimit / 2);
    const checkoutLimit = pageLimit - factLimit;
    const rows = await dependencies.sources.listPaymentFacts({ now: now.getTime(), limit: factLimit, cursor });
    const checkoutRows = await dependencies.sources.listCheckouts({ now: now.getTime(), limit: checkoutLimit, cursor: checkoutCursor });
    const stripe = rows.length > 0 ? await dependencies.provider() : null;
    const stripeAccount = stripe ? await stripe.accounts.retrieve(null) : null;
    const checkoutStripe = checkoutRows.length > 0 ? stripe ?? await dependencies.provider() : null;
    const checkoutAccount = checkoutStripe ? stripeAccount ?? await checkoutStripe.accounts.retrieve(null) : null;
    const checkoutProjections = await recoverCheckoutSources({
      rows: checkoutRows, stripe: checkoutStripe, accountId: checkoutAccount?.id,
    });
    const paymentProjections = await recoverPaymentFactSources({ rows, stripe, accountId: stripeAccount?.id });
    const last = rows.at(-1);
    if (last) {
      await dependencies.cursors.put({ key: RECOVERY_CURSOR_KEY, value: JSON.stringify({ occurredAt: last.occurredAt, id: last.id }), ttlSeconds: RECOVERY_CURSOR_TTL_SECONDS });
    } else {
      await dependencies.cursors.delete(RECOVERY_CURSOR_KEY);
    }
    const lastCheckout = checkoutRows.at(-1);
    if (lastCheckout) {
      await dependencies.cursors.put({ key: CHECKOUT_RECOVERY_CURSOR_KEY, value: JSON.stringify({ occurredAt: lastCheckout.updatedAt, id: lastCheckout.purchase.id }), ttlSeconds: RECOVERY_CURSOR_TTL_SECONDS });
    } else {
      await dependencies.cursors.delete(CHECKOUT_RECOVERY_CURSOR_KEY);
    }
    return checkoutProjections + paymentProjections;
  }

  async function recoverCheckoutSources({ rows, stripe, accountId }: {
    rows: readonly CommerceRecoveryCheckout[];
    stripe: CommerceRecoveryProvider | null;
    accountId: string | undefined;
  }): Promise<number> {
    let projected = 0;
    for (const { purchase: row, accountId: sourceAccountId } of rows) {
      try {
        if (!stripe || accountId !== sourceAccountId
          || !(await dependencies.contexts.readSource(commerceContextSourceKey(row.id)))) {
          continue;
        }
        const session = await stripe.checkout.sessions.retrieve(row.checkoutSessionId!);
        await dependencies.projection.projectStripeCheckoutStart({ session, purchase: row });
        projected += 1;
      } catch {
        console.error("Commerce checkout source recovery failed");
      }
    }
    return projected;
  }

  async function recoverPaymentFactSources({ rows, stripe, accountId }: {
    rows: readonly CommerceRecoveryFact[];
    stripe: CommerceRecoveryProvider | null;
    accountId: string | undefined;
  }): Promise<number> {
    let projected = 0;
    const handledSources = new Set<string>();
    for (const row of rows) {
      try {
        const fact = row.fact;
        const sourceKey = JSON.stringify([fact.status, fact.invoiceId ?? fact.paymentIntentId ?? fact.chargeId ?? fact.objectId]);
        if (handledSources.has(sourceKey)) {
          continue;
        }
        handledSources.add(sourceKey);
        if (!(await dependencies.contexts.readSource(commerceContextSourceKey(row.purchase.id)))) {
          continue;
        }
        if (!stripe || accountId !== row.accountId) {
          continue;
        }
        projected += await recoverPaymentFact({ row, stripe });
      } catch {
        console.error("Commerce analytics source recovery failed");
      }
    }
    return projected;
  }

  async function recoverPaymentFact({ row, stripe }: { row: CommerceRecoveryFact; stripe: CommerceRecoveryProvider }): Promise<number> {
    const { fact, purchase } = row;
    if (fact.status === "refunded" && fact.chargeId) {
      const originals = await dependencies.sources.readOriginals({ purchaseId: purchase.id, coverageKey: fact.coverageKey, limit: RECOVERY_LIMIT });
      await dependencies.projection.projectStripeRefunds({ charge: await stripe.charges.retrieve(fact.chargeId), originals, stripe });
      return 1;
    }
    if (fact.status === "paid" && fact.invoiceId) {
      const invoice = await stripe.invoices.retrieve(fact.invoiceId);
      const lines = [];
      for await (const line of stripe.invoices.listLineItems(invoice.id, { limit: PROVIDER_PAGE_SIZE })) {
        lines.push(line);
        if (lines.length > ANALYTICS_LIMITS.items) {
          break;
        }
      }
      await dependencies.projection.projectStripeInvoice({ invoice, lines, complete: lines.length <= ANALYTICS_LIMITS.items, purchase, paid: true, stripe });
      return 1;
    }
    if (fact.status === "paid" && purchase.checkoutSessionId) {
      const session = await stripe.checkout.sessions.retrieve(purchase.checkoutSessionId);
      const lines = await stripe.checkout.sessions.listLineItems(session.id, { limit: PROVIDER_PAGE_SIZE });
      await dependencies.projection.projectStripeCheckout({ session, lines: lines.data, complete: !lines.has_more, purchase, paid: true, stripe });
      return 1;
    }
    if (fact.status === "canceled" && fact.subscriptionId) {
      const subscription = await stripe.subscriptions.retrieve(fact.subscriptionId);
      await dependencies.projection.projectStripeSubscriptionEnd({ subscription, purchase, eventId: fact.eventId, occurredAt: fact.occurredAt });
      return 1;
    }
    return 0;
  }
}
