/** @aiPurpose Pin an exact original Checkout link command before staff dispatch. */
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { billingTargetSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { minMaxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { checkoutLinkRecoverySchema, type CheckoutLinkRecoveryCommand } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";

const STORAGE_PREFIX = "billing:checkout-link-recovery:";
export const MAX_CHECKOUT_RECOVERY_DRAFT_LENGTH = 16_384;
const scopeSchema = z.strictObject({
  installation: minMaxString({ min: 1, max: 2048 }), staffUserId: minMaxString({ min: 1, max: ID_MAX_LENGTH }),
  purchaseId: checkoutLinkRecoverySchema.shape.purchaseId, target: billingTargetSchema,
});
const descriptorSchema = z.strictObject({
  version: z.literal(1), scope: scopeSchema, command: checkoutLinkRecoverySchema,
  attemptId: checkoutLinkRecoverySchema.shape.requestKey.nullable(),
});
export type CheckoutRecoveryDraftScope = z.output<typeof scopeSchema>;
export interface SavedCheckoutRecoveryDraft { kind: "saved"; command: CheckoutLinkRecoveryCommand; attemptId: string | null }
export type CheckoutRecoveryDraftRead = SavedCheckoutRecoveryDraft | { kind: "empty" | "invalid" | "unavailable" };
type DraftStorage = Pick<Storage, "getItem" | "setItem">;

/** @aiPurpose Bind original recovery to installation, staff and the exact purchase/resource target. */
export function checkoutRecoveryStorageKey(scope: CheckoutRecoveryDraftScope): string {
  return `${STORAGE_PREFIX}${JSON.stringify([scope.installation, scope.staffUserId, scope.purchaseId, targetKey(scope.target)])}`;
}

/** @aiPurpose Load bounded original body without treating corrupt or denied storage as a fresh recovery. */
export function readCheckoutRecoveryDraft({ scope, storage }: { scope: CheckoutRecoveryDraftScope; storage: DraftStorage }): CheckoutRecoveryDraftRead {
  try {
    const raw = storage.getItem(checkoutRecoveryStorageKey(scope));
    if (raw === null) {
      return { kind: "empty" };
    }
    if (raw.length > MAX_CHECKOUT_RECOVERY_DRAFT_LENGTH) {
      return { kind: "invalid" };
    }
    const parsed = descriptorSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || JSON.stringify(parsed.data.scope) !== JSON.stringify(scopeSchema.parse(scope))
      || parsed.data.command.purchaseId !== scope.purchaseId || targetKey(parsed.data.command.target) !== targetKey(scope.target)) {
      return { kind: "invalid" };
    }
    return { kind: "saved", command: parsed.data.command, attemptId: parsed.data.attemptId };
  } catch (error) {
    return { kind: error instanceof SyntaxError ? "invalid" : "unavailable" };
  }
}

/** @aiPurpose Reuse a retained command or persist/read back normalized terms before dispatch. */
export function prepareCheckoutRecoveryDraft({ scope, storage, command }: {
  scope: CheckoutRecoveryDraftScope; storage: DraftStorage; command: CheckoutLinkRecoveryCommand;
}): CheckoutRecoveryDraftRead {
  const current = readCheckoutRecoveryDraft({ scope, storage });
  if (current.kind !== "empty") {
    return current;
  }
  return writeDraft({ scope, storage, draft: { kind: "saved", command, attemptId: null } });
}

/** @aiPurpose Persist a fresh dispatch token only while the exact previous command still owns this tab. */
export function beginCheckoutRecoveryAttempt({ scope, storage, expected, attemptId }: {
  scope: CheckoutRecoveryDraftScope; storage: DraftStorage; expected: SavedCheckoutRecoveryDraft; attemptId: string;
}): CheckoutRecoveryDraftRead {
  const current = readCheckoutRecoveryDraft({ scope, storage });
  if (!sameCheckoutRecoveryDraft({ current, expected })) {
    return current.kind === "saved" ? { kind: "invalid" } : current;
  }
  return writeDraft({ scope, storage, draft: { ...expected, attemptId } });
}

/** @aiPurpose Correlate replies with the exact retained original and latest dispatch; older outcomes cannot replace it. */
export function sameCheckoutRecoveryDraft({ current, expected }: { current: CheckoutRecoveryDraftRead; expected: SavedCheckoutRecoveryDraft }): boolean {
  return current.kind === "saved" && JSON.stringify(current) === JSON.stringify(expected);
}

function writeDraft({ scope, storage, draft }: { scope: CheckoutRecoveryDraftScope; storage: DraftStorage; draft: SavedCheckoutRecoveryDraft }): CheckoutRecoveryDraftRead {
  const parsed = descriptorSchema.safeParse({ version: 1, scope, command: draft.command, attemptId: draft.attemptId });
  if (!parsed.success || parsed.data.command.purchaseId !== scope.purchaseId || targetKey(parsed.data.command.target) !== targetKey(scope.target)) {
    return { kind: "invalid" };
  }
  const raw = JSON.stringify(parsed.data);
  if (raw.length > MAX_CHECKOUT_RECOVERY_DRAFT_LENGTH) {
    return { kind: "invalid" };
  }
  try {
    storage.setItem(checkoutRecoveryStorageKey(scope), raw);
    if (storage.getItem(checkoutRecoveryStorageKey(scope)) !== raw) {
      return { kind: "unavailable" };
    }
    return { kind: "saved", command: parsed.data.command, attemptId: parsed.data.attemptId };
  } catch {
    return { kind: "unavailable" };
  }
}
