import { call } from "@orpc/server";
import { expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminOAuthAppRouter } from "./oauth-apps";
import type { OAuthAppAdministration } from "@xsaas/saas-server/modules/oauth/index.ts";

function administration() {
  return {
    listOAuthApps: vi.fn<OAuthAppAdministration["listOAuthApps"]>().mockResolvedValue({ apps: [], totalCount: 0 }),
    setOAuthAppVerified: vi.fn<OAuthAppAdministration["setOAuthAppVerified"]>().mockResolvedValue(null),
    deleteOAuthApp: vi.fn<OAuthAppAdministration["deleteOAuthApp"]>(),
  } satisfies OAuthAppAdministration;
}

test("native handler uses the request capability and preserves pagination", async () => {
  const first = administration();
  const second = administration();
  const response = await call(adminOAuthAppRouter.adminListOAuthApps, { query: { page: 2, pageSize: 10 } }, { context: { oauthApps: first, operation: operation() } });
  expect(response).toEqual({ apps: [], totalCount: 0, page: 2, pageSize: 10, totalPages: 0 });
  expect(first.listOAuthApps).toHaveBeenCalledWith({ page: 2, pageSize: 10 });
  expect(second.listOAuthApps).not.toHaveBeenCalled();
});

test("an unknown client still refuses verification rather than fabricating success", async () => {
  const oauthApps = administration();
  await expect(call(adminOAuthAppRouter.adminSetOAuthAppVerified, { params: { clientId: "unknown" }, body: { isVerified: true } }, { context: { oauthApps, operation: operation() } })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(oauthApps.setOAuthAppVerified).toHaveBeenCalledWith({ clientId: "unknown", isVerified: true });
});

function operation() {
  return createOperationContext({
    policy: { auth: "admin", scope: "admin:read", serverAction: false }, clientIp: null,
    authorizeAdmin: async () => ({ userId: "trusted-admin" }),
  });
}
