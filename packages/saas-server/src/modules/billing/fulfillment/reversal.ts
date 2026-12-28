/** @aiPurpose Reverse original promotion reward quantities without minting grants or borrowing balances. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { type CommerceRuntime } from "../commerce/runtime";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "../ledger/contracts";
import { reverseSourceCredits, summarizeReversal } from "../ledger/reversal";
import { canonical, requireInteger, requireString } from "../ledger/values";
import { createLedgerContext } from "../ledger/execution";
import type { BillingLedgerIntent as Statement } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { PROMOTION_SYSTEM_ACTOR_ID, type GrantEffect, type GrantFromSourceInput } from "./contracts";
import type { ReverseFromSourceInput, ReverseFromSourceResult } from "./reversal-contracts";
import { bindSourceTarget, readSourceReceipt } from "./service";

/** @aiPurpose Apply an absolute cumulative quantity to one persisted reward. @aiUsage Trusted Promotion dispatch only; mixed effects and incomplete issuance return review, while malformed quantities and changed source parameters throw. @aiBehavior A prior receipt replays its original result; newer or stale notifications never deduct the same units twice. */
export async function reverseFromSource({ runtime, ...input }: ReverseFromSourceInput & { runtime: CommerceRuntime }): Promise<ReverseFromSourceResult> {
  requireInteger({ value: input.cumulativeQuantity });
  if (input.originalQuantity !== undefined) {
    requireInteger({ value: input.originalQuantity, minimum: 1 });
  }
  if (input.evidenceId !== undefined) {
    requireString(input.evidenceId);
  }
  if (input.requestKey !== undefined) {
    requireString(input.requestKey);
  }
  await bindSourceTarget({ input, runtime });
  const receipt = await readSourceReceipt({
    requestKey: promotionSourceRequestKey({ rewardId: input.source.rewardId, phase: "grant" }), runtime,
  });
  if (!receipt) {
    throw new ActionError("billing_not_found", "source_not_found");
  }
  const original = JSON.parse(receipt.parameters) as { input: GrantFromSourceInput; effects: GrantEffect[] };
  if (canonical(original.input.target) !== canonical(input.target) || canonical(original.input.source) !== canonical(input.source)
    || (input.originalQuantity !== undefined && input.originalQuantity !== original.input.quantity)) {
    throw new ActionError("billing_request_conflict", "source_conflict");
  }
  if (input.cumulativeQuantity > original.input.quantity) {
    throw new ActionError("billing_invalid_grant", "invalid_reversal_quantity");
  }
  const context = runtime;
  const stateRequestKey = JSON.stringify(["promotion", input.source.rewardId, "reversal-state"]);
  const initial = summarizeReversal({ originalQuantity: original.input.quantity, requestedQuantity: 0, cumulativeQuantity: 0, effects: [] });
  await runtime.repo.fulfillment.saveReceipt({ target: input.target, scopeKey: PROMOTION_SOURCE_SCOPE_KEY,
    requestKey: stateRequestKey, parameters: canonical(initial), now: context.now });
  const closure: Statement = { kind: "sourceClosed", target: input.target, sourceId: input.source.rewardId, now: context.now };
  const result = await reverseSourceCredits({ store: createLedgerContext({ repo: runtime.repo.ledger, now: () => context.now }),
    input, original, stateRequestKey, closure, command: { target: input.target,
      requestKey: JSON.stringify(["promotion", input.source.rewardId, "reverse", input.requestKey ?? input.cumulativeQuantity]),
      actor: { kind: "system", id: PROMOTION_SYSTEM_ACTOR_ID }, reason: "promotion_reward_reversed",
      correlationId: input.evidenceId ?? input.source.rewardId } });
  if (!result.ok) {
    throw new ActionError(`billing_${result.code}`, result.code);
  }
  return result.value;
}
