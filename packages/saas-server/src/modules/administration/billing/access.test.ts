/** @aiPurpose A live authority adapter overrides stale session staff claims without global business mocks. */
import { expect, test, vi } from "vitest";
import { createBillingAdminAccess } from "@xsaas/saas-server/modules/billing/adapters/admin-access.ts";
vi.mock("server-only", () => ({}));

test("refuses demotion or suspension after the session gate", async () => {
  const requireSession = vi.fn().mockResolvedValue({ userId: "staff-current" });
  const isLiveAdmin = vi.fn().mockResolvedValue(false);
  const access = createBillingAdminAccess({ requireSession, identity: { isLiveAdmin } });
  await expect(access.requireAdmin()).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(isLiveAdmin).toHaveBeenCalledWith({ userId: "staff-current" });
});

test("derives the actual staff actor and stops before identity on session denial", async () => {
  const requireSession = vi.fn().mockResolvedValue({ userId: "staff-current" });
  const isLiveAdmin = vi.fn().mockResolvedValue(true);
  const access = createBillingAdminAccess({ requireSession, identity: { isLiveAdmin } });
  await expect(access.requireAdmin()).resolves.toEqual({ actorId: "staff-current" });
  requireSession.mockRejectedValueOnce(new Error("session_denied"));
  isLiveAdmin.mockClear();
  await expect(access.requireAdmin()).rejects.toThrow("session_denied");
  expect(isLiveAdmin).not.toHaveBeenCalled();
});
