/** @aiPurpose Trusted server usage engine that derives catalog charges and preserves operation authority. */
import "server-only";
import type { BillingAccess } from "../ports";
import type { BillingUsage, BillingUsageResult, TrustedUsageInput, TrustedUsageQuote } from "../contracts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { assertBillingResourceTarget } from "./authorize";
import type { BillingAdapters } from "./contracts";
import { hasRequiredFeatures, selectMeterAuthority, selectUsageCharges } from "./usage-policy";
import type { BillingTarget, DefinitionRef } from "../catalog/contracts";
import { quoteUsage } from "../catalog/pricing";
import { sameRef } from "../commerce/bindings";
import type { CommerceRuntime } from "../commerce/runtime";
import { getAllowedMeters, getSummary } from "../entitlements/service";
import { matchesDefinitionTarget } from "../fulfillment/selector";
import { createBillingLedger } from "../ledger/index";
import type { BillingCommand, CommitCommand, ReleaseInput, ReservationCommand, UsageOperation } from "../ledger/contracts";

const commandSchema = z.object({
  requestKey: idField(), reason: z.string().min(1).max(1000), correlationId: idField(),
  actor: z.object({ kind: z.enum(["user", "system", "provider"]), id: idField() }),
});

/** @aiPurpose Compose trusted usage methods without exposing caller-provided prices or quota periods. @aiUsage Server business code proves execution authority and supplies actor/correlationId; never mount these methods as public routes. */
export function createBillingUsage({ adapters, runtime, access }: { adapters: BillingAdapters; runtime: CommerceRuntime; access: BillingAccess }): BillingUsage {
  const registry = runtime.registry;
  
  const ledger = () => createBillingLedger({ repo: runtime.repo.ledger, now: () => runtime.now });
  return {
    quote: prepareQuote,
    reserve: (input: TrustedUsageInput) => admit({ input, consume: false }),
    consume: (input: TrustedUsageInput) => admit({ input, consume: true }),
    extend,
    commit,
    release: (input: ReleaseInput) => transition({ input, action: "release" }),
    markStarted: (input: ReservationCommand & { evidence: string }) => transition({ input, action: "markStarted" }),
    markUnknown: (input: ReservationCommand & { evidence: string }) => transition({ input, action: "markUnknown" }),
    async getOperation(input: { target: BillingTarget; operationId?: string; requestKey?: string }) {
      if (access.isBearer()) {
        return null;
      }
      return ledger().getOperation(input);
    },
  };

  async function prepareQuote(input: BillingCommand & { meter: DefinitionRef; usage: number }): Promise<BillingUsageResult<TrustedUsageQuote>> {
    if (access.isBearer() || !commandSchema.safeParse(input).success) {
      return { ok: false, code: "permission_denied" };
    }
    const target = await assertBillingResourceTarget({ target: input.target, adapters });
    const allowed = await getAllowedMeters({ target, runtime });
    const authority = selectMeterAuthority({ meter: input.meter, selected: allowed, registered: adapters.meters.map((item) => item.meter) });
    if (!authority.allowed) {
      return { ok: false, code: authority.code };
    }
    const meter = registry.getMeter(input.meter);
    if (!matchesDefinitionTarget({ target, scope: meter.scope })) {
      return { ok: false, code: "meter_unavailable" };
    }
    if (!Number.isSafeInteger(input.usage) || input.usage < 0 || input.usage > meter.usageUnit.maximum) {
      return { ok: false, code: "invalid_usage" };
    }
    const now = runtime.now;
    const summary = await getSummary({ target, now, runtime });
    const balances = await ledger().getBalanceSummary({ target, now });
    if (!hasRequiredFeatures({ required: meter.requiredFeatures, entitlements: summary.entitlements })) {
      return { ok: false, code: "feature_unavailable" };
    }
    const quote = quoteUsage({ registry, meter: input.meter, usage: input.usage });
    const decision = selectUsageCharges({ quote, balances, now });
    return decision.ok ? { ok: true, value: { ...quote, approvedCharges: decision.value } } : decision;
  }

  async function admit({ input, consume }: { input: TrustedUsageInput; consume: boolean }): Promise<BillingUsageResult<UsageOperation>> {
    if (access.isBearer() || !commandSchema.safeParse(input).success) {
      return { ok: false, code: "permission_denied" };
    }
    const store = ledger();
    const previous = await store.getOperation({ target: input.target, requestKey: input.requestKey });
    if (previous) {
      if (!sameRef({ first: previous.meter, second: input.meter })) {
        return { ok: false, code: "request_conflict" };
      }
      const quote = quoteUsage({ registry, meter: input.meter, usage: input.upperBound });
      const decision = selectUsageCharges({ quote, balances: [], pinned: previous.charges, now: runtime.now });
      if (!decision.ok) {
        return decision;
      }
      const replay = await store.lookupCommandResult({ kind: consume ? "consume" : "reserve", input: { ...input, charges: decision.value } });
      if (replay) {
        return replay;
      }
    }
    const quote = await prepareQuote({ ...input, usage: input.upperBound });
    if (!quote.ok) {
      return quote;
    }
    const command = { ...input, charges: quote.value.approvedCharges };
    return consume ? store.consume(command) : store.reserve(command);
  }

  async function loadExecution(input: ReservationCommand): Promise<BillingUsageResult<UsageOperation>> {
    if (access.isBearer() || !commandSchema.safeParse(input).success) {
      return { ok: false, code: "permission_denied" };
    }
    const operation = await ledger().getOperation({ target: input.target, operationId: input.operationId });
    if (!operation) {
      return { ok: false, code: "not_found" };
    }
    if (operation.correlationId !== input.correlationId) {
      return { ok: false, code: "execution_mismatch" };
    }
    return { ok: true, value: operation };
  }

  async function extend(input: ReservationCommand & { upperBound: number }): Promise<BillingUsageResult<UsageOperation>> {
    const loaded = await loadExecution(input);
    if (!loaded.ok) {
      return loaded;
    }
    const pinnedQuote = quoteUsage({ registry, meter: loaded.value.meter, usage: input.upperBound });
    const pinned = selectUsageCharges({ quote: pinnedQuote, balances: [], pinned: loaded.value.charges, now: runtime.now });
    if (!pinned.ok) {
      return pinned;
    }
    const store = ledger();
    const command = { ...input, charges: pinned.value };
    const replay = await store.lookupCommandResult({ kind: "extend", input: command });
    if (replay) {
      return replay;
    }
    const quote = await prepareQuote({ ...input, meter: loaded.value.meter, usage: input.upperBound });
    if (!quote.ok) {
      return quote;
    }
    return store.extend(command);
  }

  async function commit(input: CommitCommand & { executionId: string }): Promise<BillingUsageResult<UsageOperation>> {
    const loaded = await loadExecution(input);
    if (!loaded.ok) {
      return loaded;
    }
    const operation = loaded.value;
    if (input.executionId !== operation.correlationId) {
      return { ok: false, code: "execution_mismatch" };
    }
    const { executionId: __executionId, ...command } = input;
    const store = ledger();
    const replay = await store.lookupCommandResult({ kind: "commit", input: command });
    if (replay) {
      return replay;
    }
    const collector = adapters.meters.find((item) => item.meter.id === operation.meter.id);
    if (!collector) {
      return { ok: false, code: "execution_mismatch" };
    }
    const actualUsage = await collector.collect({ target: operation.target, executionId: input.executionId });
    if (!Number.isSafeInteger(actualUsage) || actualUsage < 0 || actualUsage > operation.upperBound) {
      return { ok: false, code: "upper_bound_exceeded" };
    }
    const quote = quoteUsage({ registry, meter: operation.meter, usage: actualUsage });
    const decision = selectUsageCharges({ quote, balances: [], pinned: operation.charges, now: runtime.now });
    return decision.ok
      ? store.commit({ ...command, actualUsage, charges: decision.value })
      : decision;
  }

  async function transition({ input, action }: {
    input: ReleaseInput | (ReservationCommand & { evidence: string });
    action: "release" | "markStarted" | "markUnknown";
  }): Promise<BillingUsageResult<UsageOperation>> {
    const loaded = await loadExecution(input);
    if (!loaded.ok) {
      return loaded;
    }
    const store = ledger();
    if (action === "release" && "certification" in input) {
      return store.release(input);
    }
    if (action !== "release" && "evidence" in input) {
      return store[action](input);
    }
    return { ok: false, code: "invalid_transition" };
  }
}
