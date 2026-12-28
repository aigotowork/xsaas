/** @aiPurpose Keep Promotion actor selection bound to the admitted machine or browser invocation. */
import { beforeEach, expect, test, vi } from "vitest";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { runWithPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createPromotionAdminOperationContext } from "./administration";

const factories = vi.hoisted(() => ({
  database: { $client: {} },
  db: vi.fn(),
  service: vi.fn((input: { actorId: string }) => ({ actorId: input.actorId, instance: {} })),
  identity: vi.fn(), campaigns: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: factories.db }));
vi.mock("@xsaas/saas-server/modules/administration/promotion/index.ts", () => ({ createPromotionAdminService: factories.service }));
vi.mock("../identity/admin-identity", () => ({ createApplicationAdminIdentity: factories.identity }));
vi.mock("./index", () => ({ createApplicationPromotionCampaigns: factories.campaigns, createApplicationPromotionCodes: vi.fn() }));
vi.mock("./billing", () => ({ createApplicationPromotionRewards: vi.fn() }));
vi.mock("./discounts", () => ({ createApplicationDiscountResourcesService: vi.fn(), readApplicationDiscountResourcesContext: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/promotion/repository/index.ts", () => ({ createD1DiscountResourcesRepo: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => {
  throw new Error("Promotion context must use the admitted operation instead of resolving another identity.");
});

beforeEach(() => {
  vi.clearAllMocks();
  factories.db.mockReturnValue(factories.database);
});

test("concurrent bearer calls use their own admitted actor without reading a browser cookie", async () => {
  const readCookie = vi.fn<() => Promise<CookieSession | null>>().mockRejectedValue(new Error("browser-read-for-machine"));
  const results = await Promise.all(["first", "second"].map((userId) => runWithPrincipal(principal(userId), async () => {
    const operation = createOperationContext({
      policy: { auth: "admin", scope: "admin:read", serverAction: false }, clientIp: null,
      authorizeAdmin: async () => ({ userId }), getCookieSession: readCookie,
    });
    await operation.authorize();
    return createPromotionAdminOperationContext({ operation });
  })));
  expect(results).toEqual([
    { promotion: { actorId: "first", instance: {} } }, { promotion: { actorId: "second", instance: {} } },
  ]);
  expect(results[0].promotion).not.toBe(results[1].promotion);
  expect(factories.service.mock.calls.map(([input]) => input.actorId).sort()).toEqual(["first", "second"]);
  expect(readCookie).not.toHaveBeenCalled();
  expect(factories.db).toHaveBeenCalledTimes(2);
});

test("cookie Actions and RPC use only the current operation's admitted session", async () => {
  const caller = principal("browser-staff");
  const session: CookieSession = { kind: "cookie", id: "browser-session", userId: caller.userId,
    user: caller.user, createdAt: 0, expiresAt: Number.MAX_SAFE_INTEGER };
  const readCookie = vi.fn<() => Promise<CookieSession | null>>().mockResolvedValue(session);
  const operation = createOperationContext({
    policy: { auth: "admin", serverAction: "admin-promotion" }, clientIp: null,
    authorizeAdmin: async () => ({ userId: caller.userId }), getCookieSession: readCookie,
  });
  await operation.authorize();
  expect(await createPromotionAdminOperationContext({ operation })).toEqual({ promotion: { actorId: caller.userId, instance: {} } });
  expect(readCookie).toHaveBeenCalledTimes(1);
  expect(factories.service).toHaveBeenCalledWith(expect.objectContaining({ actorId: caller.userId }));
});

test("a missing or failed operation identity never acquires storage or Promotion services", async () => {
  const operation = createOperationContext({ policy: { auth: "admin", serverAction: "admin-promotion" }, clientIp: null });
  await expect(createPromotionAdminOperationContext({ operation })).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });
  const failure = new Error("session-unavailable");
  const failed = { ...operation, getCookieSession: vi.fn<() => Promise<CookieSession | null>>().mockRejectedValue(failure) };
  await expect(createPromotionAdminOperationContext({ operation: failed })).rejects.toBe(failure);
  expect(factories.db).not.toHaveBeenCalled();
  expect(factories.service).not.toHaveBeenCalled();
});

function principal(userId: string): ApiPrincipal {
  return {
    kind: "api-key", keyId: `key-${userId}`, userId, teams: [], scopes: ["admin:read"], audience: { type: "personal" },
    user: { id: userId, email: `${userId}@example.test`, firstName: null, lastName: null, role: "admin",
      emailVerified: true, emailVerifiedAt: null, avatar: null, preferredLocale: null,
      createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null },
  };
}
