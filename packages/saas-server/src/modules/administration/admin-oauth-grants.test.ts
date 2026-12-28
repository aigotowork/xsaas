import { expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { createAdminOAuthGrants } from "./admin-oauth-grants/index";
import { createOAuthFixture } from "../oauth/tests/fixtures";

test("browser admin gate precedes own-grant lookup and revocation", async () => {
  const f = createOAuthFixture();
  const requireAdmin = vi.fn().mockRejectedValue(new Error("forbidden"));
  const access = createAdminOAuthGrants({ grants: f.service, requireAdmin, requireVerifiedUser: async () => "admin" });
  await expect(access.listAdminOAuthGrants()).rejects.toThrow("forbidden");
  await expect(access.revokeAdminOAuthGrant({ grantId: "g" })).rejects.toThrow("forbidden");
  expect(f.provider.listUserGrants).not.toHaveBeenCalled();
  expect(f.provider.revokeGrant).not.toHaveBeenCalled();
});

test("revocation uses the verified owner identity rather than an input user id", async () => {
  const f = createOAuthFixture();
  const access = createAdminOAuthGrants({ grants: f.service, requireAdmin: async () => undefined, requireVerifiedUser: async () => "verified-admin" });
  await access.revokeAdminOAuthGrant({ grantId: "g" });
  expect(f.provider.revokeGrant).toHaveBeenCalledWith({ grantId: "g", userId: "verified-admin" });
});
