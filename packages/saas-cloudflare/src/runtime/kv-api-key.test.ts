import { beforeEach, expect, test, vi } from "vitest";

import { API_KEY_PREFIX_LIVE } from "@xsaas/app/config/constants.ts";
import { API_SCOPE_NAMES, TEAM_KEY_SCOPES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import type { ApiKeyPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";

const fixtures = vi.hoisted(() => ({
  enabled: vi.fn(async () => true),
  findFirst: vi.fn(),
  getUserFromDB: vi.fn(),
  update: vi.fn(() => ({ set: vi.fn(() => ({ where: vi.fn(() => Promise.resolve()) })) })),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/features/runtime.ts", () => ({ getRuntimeFeatures: async () => ({ apiKeys: { enabled: await fixtures.enabled() } }) }));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({
  getDB: () => ({
    query: { apiKeyTable: { findFirst: fixtures.findFirst } },
    update: fixtures.update,
  }),
}));
vi.mock("@xsaas/saas-cloudflare/runtime/trace.ts", () => ({
  withSpan: ({ run }: { run: (span: { setAttribute: () => void }) => Promise<unknown> }) => run({ setAttribute: vi.fn() }),
}));

const { getApiKeyPrincipal, revalidateApiKeyPrincipal, resetApiKeyUsageThrottleForTests } = await import("@xsaas/saas-server/composition/identity/api-key-principal.ts");

const identity = { getUserFromDB: fixtures.getUserFromDB };

const USER_ID = "user_key_owner";
const SCOPE = API_SCOPE_NAMES[0];
const OTHER_SCOPE = API_SCOPE_NAMES.find((scope) => scope !== SCOPE);
const TEAM_SCOPE = TEAM_KEY_SCOPES[0];

beforeEach(() => {
  vi.clearAllMocks();
  resetApiKeyUsageThrottleForTests();
  fixtures.enabled.mockResolvedValue(true);
  fixtures.findFirst.mockResolvedValue({
    id: "akey_1",
    userId: USER_ID,
    teamId: null,
    scopes: [SCOPE],
    expiresAt: null,
    revokedAt: null,
    lastUsedAt: new Date(),
  });
  fixtures.getUserFromDB.mockResolvedValue({
    id: USER_ID,
    email: "agent@example.com",
    firstName: "Ada",
    lastName: "Lovelace",
    createdAt: new Date(),
    updatedAt: new Date(),
    bannedAt: null,
  });
});

test("a malformed token is rejected before feature or database reads", async () => {
  expect(await getApiKeyPrincipal({ secret: "not-an-api-key", identity })).toBeNull();
  expect(fixtures.enabled).not.toHaveBeenCalled();
  expect(fixtures.findFirst).not.toHaveBeenCalled();
  expect(fixtures.getUserFromDB).not.toHaveBeenCalled();
});

test.skipIf(!TEAM_SCOPE)("current D1 state provides the principal and team audience", async () => {
  const { secret } = await generateApiKey({ prefix: API_KEY_PREFIX_LIVE });
  fixtures.findFirst.mockResolvedValue({
    id: "akey_current",
    userId: USER_ID,
    teamId: "team_current",
    scopes: [TEAM_SCOPE],
    expiresAt: null,
    revokedAt: null,
    lastUsedAt: new Date(),
  });

  const principal = await getApiKeyPrincipal({ secret, identity });

  expect(principal).toMatchObject({
    kind: "api-key",
    keyId: "akey_current",
    userId: USER_ID,
    scopes: [TEAM_SCOPE],
    audience: { type: "team", teamId: "team_current" },
  });
  expect(fixtures.findFirst).toHaveBeenCalledOnce();
  expect(fixtures.getUserFromDB).toHaveBeenCalledExactlyOnceWith(USER_ID);
  expect(principal?.teams).toEqual([]);
});

test("revocation in D1 is observed without waiting for a cache TTL", async () => {
  const { secret } = await generateApiKey({ prefix: API_KEY_PREFIX_LIVE });
  fixtures.findFirst.mockResolvedValue({
    id: "akey_revoked",
    userId: USER_ID,
    teamId: null,
    scopes: [SCOPE],
    expiresAt: null,
    revokedAt: new Date(),
    lastUsedAt: new Date(),
  });

  expect(await getApiKeyPrincipal({ secret, identity })).toBeNull();
});

test("feature-off blocks bearer authentication before the key lookup", async () => {
  const { secret } = await generateApiKey({ prefix: API_KEY_PREFIX_LIVE });
  fixtures.enabled.mockResolvedValue(false);

  expect(await getApiKeyPrincipal({ secret, identity })).toBeNull();
  expect(fixtures.findFirst).not.toHaveBeenCalled();
  expect(fixtures.getUserFromDB).not.toHaveBeenCalled();
});

test.skipIf(!OTHER_SCOPE)("revalidation refreshes an inherited API-key principal from D1", async () => {
  const principal: ApiKeyPrincipal = {
    kind: "api-key" as const,
    keyId: "akey_1",
    userId: USER_ID,
    user: {} as ApiKeyPrincipal["user"],
    teams: [],
    scopes: [SCOPE],
    audience: { type: "personal" as const },
  };
  fixtures.findFirst.mockResolvedValue({
    id: "akey_1",
    userId: USER_ID,
    teamId: null,
    scopes: [OTHER_SCOPE!],
    expiresAt: null,
    revokedAt: null,
    lastUsedAt: new Date(),
  });

  const refreshed = await revalidateApiKeyPrincipal({ principal, identity });

  expect(refreshed?.scopes).toEqual([OTHER_SCOPE]);
});

test("authoritative key-read failure preserves the internal cause and returns a service error", async () => {
  const { secret } = await generateApiKey();
  const cause = new Error("D1 key read unavailable");
  fixtures.findFirst.mockRejectedValue(cause);
  await expect(getApiKeyPrincipal({ secret, identity })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE", cause });
});

test.each(["missing", "banned"])("current owner state refuses a %s account", async (state) => {
  const { secret } = await generateApiKey();
  fixtures.getUserFromDB.mockResolvedValue(state === "missing" ? undefined : { id: USER_ID, bannedAt: new Date() });
  expect(await getApiKeyPrincipal({ secret, identity })).toBeNull();
});

test("only one usage write is scheduled while repeated admissions observe an old stamp", async () => {
  const { secret } = await generateApiKey();
  const row = await fixtures.findFirst();
  fixtures.findFirst.mockResolvedValue({ ...row, lastUsedAt: null });
  await getApiKeyPrincipal({ secret, identity });
  await getApiKeyPrincipal({ secret, identity });
  await getApiKeyPrincipal({ secret, identity });
  expect(fixtures.update).toHaveBeenCalledOnce();
  expect(fixtures.getUserFromDB).toHaveBeenCalledTimes(3);
});
