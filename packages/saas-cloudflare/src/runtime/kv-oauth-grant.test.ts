import { beforeEach, describe, expect, test, vi } from "vitest";

import type { SessionIdentityReader } from "@xsaas/saas-vinext/utils/session-user.ts";
import { CURRENT_OAUTH_GRANT_CACHE_VERSION } from "@xsaas/app/config/constants.ts";

const {
  fakeSpan,
  loadPrincipalIdentityMock,
  putGrantSnapshotMock,
  readGrantSnapshotMock,
  spanAttributes,
} = vi.hoisted(() => {
  const attributes = new Map<string, unknown>();
  const span = {
    isTraced: true,
    recordException: vi.fn(),
    setAttribute: vi.fn(),
    setAttributes: vi.fn((values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        attributes.set(key, value);
      }

      return span;
    }),
  };

  return {
    fakeSpan: span,
    loadPrincipalIdentityMock: vi.fn(),
    putGrantSnapshotMock: vi.fn(),
    readGrantSnapshotMock: vi.fn(),
    spanAttributes: attributes,
  };
});

vi.mock("server-only", () => ({}));

// Keeps the real `tracePrincipalResolve`, which reaches the fake span through the trace mock.
vi.mock("@xsaas/saas-cloudflare/runtime/kv-principal-cache.ts", async (importOriginal) => ({
  tracePrincipalResolve: (await importOriginal<typeof import("@xsaas/saas-cloudflare/runtime/kv-principal-cache.ts")>())
    .tracePrincipalResolve,
  deleteGrantSnapshot: vi.fn(),
  getGrantGenerationKey: vi.fn(),
  getPrincipalCacheKV: vi.fn(),
  loadPrincipalIdentity: loadPrincipalIdentityMock,
  putGrantSnapshot: putGrantSnapshotMock,
  readGrantSnapshot: readGrantSnapshotMock,
  reviveUserDates: (user: unknown) => user,
}));

vi.mock("@xsaas/saas-cloudflare/runtime/trace.ts", () => ({
  withSpan: ({ run }: { run: (span: typeof fakeSpan) => Promise<unknown> }) => run(fakeSpan),
  recordSpanException: vi.fn(),
}));

const { getOAuthGrantPrincipal } = await import("@xsaas/saas-cloudflare/runtime/kv-oauth-grant.ts");

const identity: SessionIdentityReader = { getUserFromDB: vi.fn(), getUserTeamsWithPermissions: vi.fn(async () => []) };
const createIdentity = vi.fn(() => identity);

const USER_ID = "user_grant_owner";
const GRANT_ID = "grant_1";
const CACHE_ATTRIBUTE = "app.auth.principal.cache";
const OUTCOME_ATTRIBUTE = "app.auth.principal.outcome";
const USER = { id: USER_ID, email: "agent@example.com" };

describe("OAuth grant principal resolve span", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    spanAttributes.clear();
    readGrantSnapshotMock.mockResolvedValue({ snapshot: null, generation: null });
    loadPrincipalIdentityMock.mockResolvedValue({ user: USER, teams: [] });
  });

  test("tags a usable snapshot as a cache hit", async () => {
    readGrantSnapshotMock.mockResolvedValue({
      snapshot: {
        version: CURRENT_OAUTH_GRANT_CACHE_VERSION,
        userId: USER_ID,
        user: USER,
        teams: [],
      },
      generation: null,
    });

    const principal = await getOAuthGrantPrincipal({ props: props({ grantId: GRANT_ID }), createIdentity });

    expect(principal?.userId).toBe(USER_ID);
    expect(loadPrincipalIdentityMock).not.toHaveBeenCalled();
    expect(createIdentity).not.toHaveBeenCalled();
    expect(spanAttributes.get("app.auth.principal.credential_kind")).toBe("oauth_grant");
    expect(spanAttributes.get(CACHE_ATTRIBUTE)).toBe("hit");
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("ok");
  });

  test("tags a rebuild from D1 as a miss that resolved", async () => {
    const principal = await getOAuthGrantPrincipal({ props: props({ grantId: GRANT_ID }), createIdentity });

    expect(principal?.userId).toBe(USER_ID);
    expect(putGrantSnapshotMock).toHaveBeenCalledOnce();
    expect(createIdentity).toHaveBeenCalledOnce();
    expect(loadPrincipalIdentityMock).toHaveBeenCalledExactlyOnceWith({ userId: USER_ID, identity });
    expect(spanAttributes.get(CACHE_ATTRIBUTE)).toBe("miss");
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("ok");
  });

  test("tags a token without a grant id as a cache bypass", async () => {
    await getOAuthGrantPrincipal({ props: props({}), createIdentity });

    expect(readGrantSnapshotMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(CACHE_ATTRIBUTE)).toBe("bypass");
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("ok");
  });

  test("tags a grant whose owner is banned", async () => {
    loadPrincipalIdentityMock.mockResolvedValue({
      user: { ...USER, bannedAt: new Date() },
      teams: [],
    });

    const principal = await getOAuthGrantPrincipal({ props: props({ grantId: GRANT_ID }), createIdentity });

    expect(principal).toBeNull();
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("banned");
  });

  test("tags a grant whose owner no longer exists", async () => {
    loadPrincipalIdentityMock.mockResolvedValue(null);

    const principal = await getOAuthGrantPrincipal({ props: props({ grantId: GRANT_ID }), createIdentity });

    expect(principal).toBeNull();
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("user_not_found");
  });

  test("tags props without a user as malformed", async () => {
    const principal = await getOAuthGrantPrincipal({ props: { ...props({}), userId: "" }, createIdentity });

    expect(principal).toBeNull();
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("malformed");
    expect(spanAttributes.get(CACHE_ATTRIBUTE)).toBeUndefined();
    expect(loadPrincipalIdentityMock).not.toHaveBeenCalled();
    expect(createIdentity).not.toHaveBeenCalled();
  });

  test("a rebuild failure does not write a stamped grant snapshot", async () => {
    const failure = new Error("projection_unavailable");
    loadPrincipalIdentityMock.mockRejectedValueOnce(failure);

    await expect(getOAuthGrantPrincipal({ props: props({ grantId: GRANT_ID }), createIdentity })).rejects.toBe(failure);

    expect(loadPrincipalIdentityMock).toHaveBeenCalledExactlyOnceWith({ userId: USER_ID, identity });
    expect(putGrantSnapshotMock).not.toHaveBeenCalled();
  });
});

function props({ grantId }: { grantId?: string }) {
  return {
    credentialKind: "oauth-grant" as const,
    userId: USER_ID,
    clientId: "client_1",
    grantId,
    scopes: [],
  };
}
