import { call } from "@orpc/server";
import { beforeEach, expect, test, vi } from "vitest";
import type { AdminApiKeyAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { administrationCustomerCredentialsRouter } from "./customer";

vi.mock("server-only", () => ({}));

const revoke = vi.fn<AdminApiKeyAdministration["revokeCustomerApiKey"]>();
const input = { userId: "owner", keyId: "akey", reason: "Incident response" };

beforeEach(() => vi.resetAllMocks());

function invoke() {
  const operation = createOperationContext({ policy: { auth: "admin", serverAction: "administration" }, clientIp: null, authorizeAdmin: async () => ({ userId: "actor" }) });
  return call(administrationCustomerCredentialsRouter.revokeCustomerApiKey, input, { context: { operation, adminKeys: { revokeCustomerApiKey: revoke } } });
}

test("a confirmed revoke returns its source context independently of framework completion", async () => {
  const mutation = Promise.withResolvers<{ success: true; userId: string; teamId: string }>();
  revoke.mockReturnValue(mutation.promise);
  const request = invoke();
  mutation.resolve({ success: true, userId: "owner", teamId: "workspace" });
  await expect(request).resolves.toEqual({ success: true, userId: "owner", teamId: "workspace" });
  expect(revoke).toHaveBeenCalledWith(input);
});

test("a failed durable revoke retains its failure without a framework repair write", async () => {
  revoke.mockRejectedValue(new Error("batch unavailable"));
  await expect(invoke()).rejects.toThrow("batch unavailable");
  expect(revoke).toHaveBeenCalledTimes(1);
});
