/** @aiPurpose Keep unknown original commands exact across storage faults, scopes and stale replies. */
import { expect, test } from "vitest";
import type { CheckoutLinkRecoveryCommand } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";
import { beginCheckoutRecoveryAttempt, checkoutRecoveryStorageKey, MAX_CHECKOUT_RECOVERY_DRAFT_LENGTH, prepareCheckoutRecoveryDraft, readCheckoutRecoveryDraft, sameCheckoutRecoveryDraft, type CheckoutRecoveryDraftScope, type SavedCheckoutRecoveryDraft } from "./draft";

const scope: CheckoutRecoveryDraftScope = { installation: "https://app.invalid", staffUserId: "staff", purchaseId: "purchase",
  target: { workspaceId: "workspace", resource: { kind: "project", id: "project" } } };
const command: CheckoutLinkRecoveryCommand = { purchaseId: scope.purchaseId, target: scope.target, sessionId: "cs_original", requestKey: "Original-Key ", reason: "  Original reason  " };

function fixture() {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  return { scope, storage, values };
}
function save(f: ReturnType<typeof fixture>): SavedCheckoutRecoveryDraft {
  const saved = prepareCheckoutRecoveryDraft({ ...f, command });
  if (saved.kind !== "saved") {
    throw new Error("expected_saved_original_command");
  }
  return saved;
}

test("normalizes before exact readback and restores the original body after an unknown reply/refresh", () => {
  const f = fixture();
  const saved = save(f);
  expect(saved.command).toEqual({ ...command, reason: "Original reason" });
  const sent = beginCheckoutRecoveryAttempt({ ...f, expected: saved, attemptId: "attempt-one" });
  expect(sent).toMatchObject({ command: saved.command, attemptId: "attempt-one" });
  expect(readCheckoutRecoveryDraft(f)).toEqual(sent);
  expect(prepareCheckoutRecoveryDraft({ ...f, command: { ...command, sessionId: "cs_new", requestKey: "new", reason: "changed" } })).toEqual(sent);
  expect(f.values.size).toBe(1);
});

test.each([
  { installation: "https://other.invalid" }, { staffUserId: "other-staff" }, { purchaseId: "other-purchase" },
  { target: { workspaceId: "other-workspace", resource: scope.target.resource } },
  { target: { workspaceId: scope.target.workspaceId, resource: { kind: "project", id: "other-project" } } },
  { target: { workspaceId: scope.target.workspaceId } },
])("origin/staff/purchase/exact resource isolation: %j", (change) => {
  const f = fixture();
  save(f);
  const other = { ...scope, ...change };
  expect(checkoutRecoveryStorageKey(other)).not.toBe(checkoutRecoveryStorageKey(scope));
  expect(readCheckoutRecoveryDraft({ ...f, scope: other })).toEqual({ kind: "empty" });
  f.values.set(checkoutRecoveryStorageKey(other), f.values.get(checkoutRecoveryStorageKey(scope))!);
  expect(readCheckoutRecoveryDraft({ ...f, scope: other })).toEqual({ kind: "invalid" });
});

test.each(["{invalid", "x".repeat(MAX_CHECKOUT_RECOVERY_DRAFT_LENGTH + 1), "null", '{"version":2}'])("corrupt or oversized descriptor never becomes a fresh command", (raw) => {
  const f = fixture();
  f.values.set(checkoutRecoveryStorageKey(scope), raw);
  expect(prepareCheckoutRecoveryDraft({ ...f, command })).toEqual({ kind: "invalid" });
  expect(f.values.get(checkoutRecoveryStorageKey(scope))).toBe(raw);
});

test.each(["scope", "purchaseId", "target", "extra"])("strict descriptor rejects altered %s", (field) => {
  const f = fixture();
  save(f);
  const raw = JSON.parse(f.values.get(checkoutRecoveryStorageKey(scope))!);
  if (field === "scope") {
    raw.scope.staffUserId = "forged";
  } else if (field === "extra") {
    raw.providerSecret = "should-not-be-retained";
  } else if (field === "target") {
    raw.command.target = { workspaceId: "elsewhere" };
  } else {
    raw.command.purchaseId = "elsewhere";
  }
  f.values.set(checkoutRecoveryStorageKey(scope), JSON.stringify(raw));
  expect(readCheckoutRecoveryDraft(f)).toEqual({ kind: "invalid" });
});

test("read denied, write denied, silent write and different readback never authorize dispatch", () => {
  const getItem = () => { throw new Error("denied"); };
  expect(prepareCheckoutRecoveryDraft({ scope, command, storage: { getItem, setItem() { throw new Error("unexpected_write"); } } })).toEqual({ kind: "unavailable" });
  for (const setItem of [() => { throw new Error("quota"); }, () => {}]) {
    expect(prepareCheckoutRecoveryDraft({ scope, command, storage: { getItem: () => null, setItem } })).toEqual({ kind: "unavailable" });
  }
  let written = false;
  expect(prepareCheckoutRecoveryDraft({ scope, command, storage: { getItem: () => written ? "different-body" : null, setItem: () => { written = true; } } })).toEqual({ kind: "unavailable" });
});

test("a dispatch attempt must be durable and byte-verified before the original body can be sent", () => {
  const f = fixture();
  const saved = save(f);
  const denied = { ...f.storage, setItem() { throw new Error("denied"); } };
  expect(beginCheckoutRecoveryAttempt({ scope, storage: denied, expected: saved, attemptId: "attempt" })).toEqual({ kind: "unavailable" });
  expect(readCheckoutRecoveryDraft(f)).toEqual(saved);
});

test("older replies and attempts cannot replace newer command ownership", () => {
  const f = fixture();
  const original = save(f);
  const current = beginCheckoutRecoveryAttempt({ ...f, expected: original, attemptId: "new-attempt" });
  expect(sameCheckoutRecoveryDraft({ current, expected: original })).toBe(false);
  expect(beginCheckoutRecoveryAttempt({ ...f, expected: original, attemptId: "old-attempt" })).toEqual({ kind: "invalid" });
  expect(readCheckoutRecoveryDraft(f)).toEqual(current);
});

test.each(["sessionId", "requestKey", "reason"] as const)("a changed %s cannot silently dispatch under the retained original", (field) => {
  const f = fixture();
  const original = save(f);
  const changed = { ...original, command: { ...original.command, [field]: "changed" } };
  expect(beginCheckoutRecoveryAttempt({ ...f, expected: changed, attemptId: "attempt" })).toEqual({ kind: "invalid" });
  expect(readCheckoutRecoveryDraft(f)).toEqual(original);
});

test("saved data includes bounded command/scope/attempt only, without provider authority", () => {
  const f = fixture();
  save(f);
  const raw = JSON.parse(f.values.get(checkoutRecoveryStorageKey(scope))!);
  expect(Object.keys(raw)).toEqual(["version", "scope", "command", "attemptId"]);
  expect(Object.keys(raw.command)).toEqual(["purchaseId", "target", "sessionId", "requestKey", "reason"]);
});


test("dispatch uses the exact byte-verified write instead of accepting a later different storage read", () => {
  let raw: string | null = null;
  let reads = 0;
  const storage = {
    getItem() {
      reads += 1;
      if (reads > 2 && raw) {
        const other = JSON.parse(raw);
        other.command.sessionId = "cs_replaced_after_readback";
        return JSON.stringify(other);
      }
      return raw;
    },
    setItem(_key: string, value: string) { raw = value; },
  };
  const prepared = prepareCheckoutRecoveryDraft({ scope, storage, command });
  expect(prepared).toMatchObject({ kind: "saved", command: { ...command, reason: "Original reason" } });
  expect(reads).toBe(2);
});
