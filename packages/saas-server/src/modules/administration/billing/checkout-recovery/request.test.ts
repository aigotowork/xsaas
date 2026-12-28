/** @aiPurpose Refuse unrelated same-path actions and extra/changed recovery terms in lost-reply matching. */
import { expect, test } from "vitest";
import { isCheckoutLinkRecoveryRequest, checkoutLinkRecoveryArgument } from "@xsaas/app/tests/e2e/billing-checkout-recovery-request.ts";

const action = "/src/app/billing/purchases/recovery-actions.ts#recoverCheckoutLinkAction";
const request = { method: "POST", url: "https://app.invalid/admin/billing/purchases/purchase", origin: "https://app.invalid",
  pathname: "/admin/billing/purchases/purchase", headers: { "next-action": action, "x-rsc-action": action } };
const command = { purchaseId: "purchase", target: { workspaceId: "workspace" }, sessionId: "cs_original", requestKey: "original-key", reason: "Original reason" };

test("only the named, same-origin/path POST with both matching action headers is recovery", () => {
  expect(isCheckoutLinkRecoveryRequest(request)).toBe(true);
  for (const other of [
    { method: "GET" }, { url: "https://elsewhere.invalid/admin/billing/purchases/purchase" }, { pathname: "/admin/billing/purchases/other" },
    { headers: { "next-action": action, "x-rsc-action": "other" } },
    { headers: { "next-action": action.replace("recoverCheckoutLinkAction", "inspectCheckoutRecoveryAction"), "x-rsc-action": action.replace("recoverCheckoutLinkAction", "inspectCheckoutRecoveryAction") } },
  ]) {
    expect(isCheckoutLinkRecoveryRequest({ ...request, ...other })).toBe(false);
  }
});

test("strict single-argument tuple rejects authority, extra args and malformed input", () => {
  expect(checkoutLinkRecoveryArgument([command])).toEqual(command);
  for (const body of [command, [], [command, command], [{ ...command, actorId: "forged" }], [{ ...command, runtime: {} }], [{ ...command, reason: "" }]]) {
    expect(checkoutLinkRecoveryArgument(body)).toBeNull();
  }
  const changed = checkoutLinkRecoveryArgument([{ ...command, sessionId: "cs_elsewhere" }]);
  expect(changed).not.toEqual(command);
});
