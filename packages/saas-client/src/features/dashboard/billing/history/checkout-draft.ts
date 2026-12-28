/** @aiPurpose Persist one exact catalog checkout request before side effects and recover it without rotating identity. */
import type { BillingTarget, DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { catalogCheckoutSchema } from "@xsaas/saas-server/modules/billing/schemas/billing-platform.schema.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";

const CHECKOUT_DRAFT_PREFIX = "billing:checkout:";
const MAX_CHECKOUT_DRAFT_LENGTH = 16_384;
const savedCheckoutSchema = catalogCheckoutSchema.strict();

/** @aiPurpose Bind browser recovery to the current account and fixed original selection. @aiUsage userId scopes storage only and is never submitted as authority. */
export interface CatalogCheckoutScope {
  userId: string;
  target: BillingTarget;
  productRef: DefinitionRef;
}
export type CatalogCheckoutCommand = z.output<typeof catalogCheckoutSchema>;
export type CheckoutDraftRead = { kind: "empty" } | { kind: "saved"; command: CatalogCheckoutCommand } | { kind: "invalid" | "unavailable" };
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "key" | "length">;

/** @aiPurpose Select one original user/target/product revision draft. @aiUsage Never use selected-team state or a code as storage identity. */
export function catalogCheckoutStorageKey(scope: CatalogCheckoutScope): string {
  return `${checkoutTargetPrefix(scope)}${JSON.stringify([scope.productRef.id, scope.productRef.revision])}`;
}

/** @aiPurpose Load and bound an exact request without treating corruption as a fresh checkout. @aiUsage Invalid/unavailable storage stops fresh submission until the original operation can be reconciled. */
export function readCatalogCheckoutDraft({ scope, storage }: { scope: CatalogCheckoutScope; storage: DraftStorage }): CheckoutDraftRead {
  try {
    const raw = storage.getItem(catalogCheckoutStorageKey(scope));
    if (raw === null) {
      return { kind: "empty" };
    }
    const command = parseDraft(raw);
    return command && command.workspaceId === scope.target.workspaceId
      && targetKey({ workspaceId: command.workspaceId, resource: command.resource }) === targetKey(scope.target)
      && command.productRef.id === scope.productRef.id && command.productRef.revision === scope.productRef.revision
      ? { kind: "saved", command } : { kind: "invalid" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** @aiPurpose Reuse the stored payload or pin a new one before native admission. @aiUsage Saved commands ignore edited code and fresh availability; the native receipt decides whether replay is possible. */
export function prepareCatalogCheckoutDraft({ scope, storage, code, canStart, newRequestKey }: {
  scope: CatalogCheckoutScope;
  storage: DraftStorage;
  code: string;
  canStart: boolean;
  newRequestKey: () => string;
}): { ok: true; command: CatalogCheckoutCommand } | { ok: false; reason: "invalid" | "unavailable" | "disabled" } {
  const existing = readCatalogCheckoutDraft({ scope, storage });
  if (existing.kind === "saved") {
    return { ok: true, command: existing.command };
  }
  if (existing.kind !== "empty") {
    return { ok: false, reason: existing.kind };
  }
  if (!canStart) {
    return { ok: false, reason: "disabled" };
  }
  const normalizedCode = code.trim();
  const parsed = savedCheckoutSchema.safeParse({
    workspaceId: scope.target.workspaceId, resource: scope.target.resource, productRef: scope.productRef,
    quantity: 1, requestKey: newRequestKey(), ...(normalizedCode ? { discount: { code: normalizedCode } } : {}),
  });
  if (!parsed.success) {
    return { ok: false, reason: "invalid" };
  }
  try {
    storage.setItem(catalogCheckoutStorageKey(scope), JSON.stringify(parsed.data));
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  const saved = readCatalogCheckoutDraft({ scope, storage });
  return saved.kind === "saved" ? { ok: true, command: saved.command } : { ok: false, reason: "unavailable" };
}

/** @aiPurpose Find saved operations whose revision is absent from current offers. @aiUsage Inspect only this account and exact target; perform no catalog, balance or provider read. */
export function listCatalogCheckoutDrafts({ storage, userId, target, excludeProducts }: {
  storage: DraftStorage; userId: string; target: BillingTarget; excludeProducts: readonly DefinitionRef[];
}): { commands: CatalogCheckoutCommand[]; issue: "invalid" | "unavailable" | null } {
  const commands: CatalogCheckoutCommand[] = [];
  let issue: "invalid" | null = null;
  const prefix = checkoutTargetPrefix({ userId, target });
  try {
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(prefix)) {
        continue;
      }
      const raw = storage.getItem(key);
      const command = raw === null ? null : parseDraft(raw);
      const scope = command ? { userId, target, productRef: command.productRef } : null;
      if (!command || !scope || catalogCheckoutStorageKey(scope) !== key
        || targetKey({ workspaceId: command.workspaceId, resource: command.resource }) !== targetKey(target)) {
        issue = "invalid";
        continue;
      }
      if (!excludeProducts.some((product) => product.id === command.productRef.id && product.revision === command.productRef.revision)) {
        commands.push(command);
      }
    }
    return { commands, issue };
  } catch {
    return { commands: [], issue: "unavailable" };
  }
}

function checkoutTargetPrefix({ userId, target }: Pick<CatalogCheckoutScope, "userId" | "target">): string {
  return `${CHECKOUT_DRAFT_PREFIX}${JSON.stringify([userId, targetKey(target)])}:`;
}

function parseDraft(raw: string): CatalogCheckoutCommand | null {
  if (raw.length > MAX_CHECKOUT_DRAFT_LENGTH) {
    return null;
  }
  try {
    const parsed = savedCheckoutSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.quantity === 1 ? parsed.data : null;
  } catch {
    return null;
  }
}
