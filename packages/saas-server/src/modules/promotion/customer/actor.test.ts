/** @aiPurpose Prove stale sessions, selected teams and scoped credentials cannot choose reward beneficiaries. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";

const mocks = vi.hoisted(() => ({
  session: vi.fn(), authority: vi.fn(), audience: vi.fn(),
}));
vi.mock("server-only", () => ({}));
const { createPromotionCustomerAccess } = await import("./actor");
const access = createPromotionCustomerAccess({
  repo: { readPersonalAuthority: mocks.authority },
  session: mocks.session,
  assertAudience: mocks.audience,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.audience.mockImplementation(() => undefined);
  mocks.session.mockResolvedValue({ kind: "bearer", user: { id: "owner", emailVerified: true }, selectedTeam: "shared-space" });
  mocks.authority.mockResolvedValue({ user: { id: "owner", emailVerified: true, bannedAt: null, createdAt: new Date(500) },
    workspace: { id: "personal-space", personalOwnerId: "owner", membership: { isSystemRole: true, roleId: SYSTEM_ROLES_ENUM.OWNER, isActive: true, expiresAt: null } } });
});

describe("live personal customer authority", () => {
  it.each(["cookie", "bearer"])("uses live ownership for %s callers regardless of selected team", async (kind) => {
    mocks.session.mockResolvedValue({ kind, user: { id: "owner", createdAt: new Date(9999), registeredAt: 9999 }, selectedTeam: "shared-space", teams: [{ id: "attacker-space" }] });
    await expect(access.requireActor()).resolves.toEqual({ userId: "owner", personalWorkspaceId: "personal-space", verified: true, suspended: false, registeredAt: 500 });
    expect(mocks.authority).toHaveBeenCalledExactlyOnceWith({ userId: "owner" });
  });

  it("checks audience before resolving session or touching stores", async () => {
    mocks.audience.mockImplementation(() => { throw new Error("team key denied"); });
    await expect(access.requireActor()).rejects.toThrow("team key denied");
    expect(mocks.session).not.toHaveBeenCalled();
    expect(mocks.authority).not.toHaveBeenCalled();
  });

  it("rejects a stale verified session after a live suspension", async () => {
    mocks.authority.mockResolvedValue({ user: { id: "owner", emailVerified: true, bannedAt: new Date(2000) }, workspace: null });
    await expect(access.requireActor()).rejects.toMatchObject({ code: "FORBIDDEN", messageKey: "Client.Auth.SignIn.errorAccountSuspended" });
    expect(mocks.authority).toHaveBeenCalledOnce();
  });

  it("rejects missing ownership membership and unverified live accounts", async () => {
    mocks.authority.mockResolvedValue({ user: { id: "owner", emailVerified: true, bannedAt: null }, workspace: { id: "personal-space", personalOwnerId: "owner", membership: null } });
    await expect(access.requireActor()).rejects.toMatchObject({ code: "FORBIDDEN" });
    mocks.authority.mockResolvedValue({ user: { id: "owner", emailVerified: false, bannedAt: null }, workspace: null });
    await expect(access.requireActor()).rejects.toMatchObject({ messageKey: "Client.Errors.emailVerificationRequired" });
  });
});
