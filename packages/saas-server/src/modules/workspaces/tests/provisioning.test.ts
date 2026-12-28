/** @aiPurpose Verify personal ownership integrity, retry identity and unknown storage outcomes with injected ports. */
import { expect, test, vi } from "vitest";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createPersonalWorkspaceService } from "../personal-workspace";
import type { PersonalWorkspaceRepo } from "@xsaas/saas-server/modules/workspaces/repository/index.ts";
import { NOW, workspace } from "../../teams/tests/fixture";
vi.mock("server-only", () => ({}));

function fixture(overrides: Partial<PersonalWorkspaceRepo> = {}) {
  const repo: PersonalWorkspaceRepo = {
    readOwner: vi.fn(async () => ({ id: "u1", email: "user@example.com", firstName: null, lastName: null, emailVerified: true, bannedAt: null })),
    readWorkspace: vi.fn(async () => ({ team: workspace({ personalOwnerId: "u1" }), membership: {
      isActive: 1, expiresAt: null, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1 } })),
    provisionAtomically: vi.fn(async () => undefined), ...overrides,
  };
  return { repo, service: createPersonalWorkspaceService({ repo, now: () => NOW, randomId: () => "random", randomHex: () => "hex" }) };
}

test("ineligible accounts acquire no workspace and perform no tenant read/write", async () => {
  const { repo, service } = fixture({ readOwner: vi.fn(async () => undefined) });
  expect(await service.ensurePersonalWorkspace({ userId: "u1" })).toBeNull();
  expect(repo.readWorkspace).not.toHaveBeenCalled();
  expect(repo.provisionAtomically).not.toHaveBeenCalled();
});

test("native authoritative owner facts replace the duplicate owner read", async () => {
  const { repo, service } = fixture();
  const owner = { id: "u1", email: "user@example.com", firstName: null, lastName: null, emailVerified: true, bannedAt: null };
  expect(await service.ensurePersonalWorkspace({ userId: "u1", owner })).toMatchObject({ personalOwnerId: "u1" });
  expect(repo.readOwner).not.toHaveBeenCalled();
  expect(repo.readWorkspace).toHaveBeenCalledExactlyOnceWith("u1");
});

test("supplied owner facts must match the requested identity and eligibility", async () => {
  const { repo, service } = fixture();
  const owner = { id: "u2", email: "user@example.com", firstName: null, lastName: null, emailVerified: true, bannedAt: null };
  await expect(service.ensurePersonalWorkspace({ userId: "u1", owner })).rejects.toThrow("does not match");
  await expect(service.ensurePersonalWorkspace({ userId: "u2", owner: { ...owner, bannedAt: NOW } })).resolves.toBeNull();
  await expect(service.ensurePersonalWorkspace({ userId: "u2", owner: { ...owner, emailVerified: false } })).resolves.toBeNull();
  expect(repo.readOwner).not.toHaveBeenCalled();
  expect(repo.readWorkspace).not.toHaveBeenCalled();
  expect(repo.provisionAtomically).not.toHaveBeenCalled();
});

test("a future expiry still fails closed for permanent personal ownership", async () => {
  const { repo, service } = fixture({ readWorkspace: vi.fn(async () => ({ team: workspace({ personalOwnerId: "u1" }), membership: {
    isActive: 1, expiresAt: new Date(NOW.getTime() + 1000), roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1 } })) });
  await expect(service.ensurePersonalWorkspace({ userId: "u1" })).rejects.toThrow("permanent owner membership");
  expect(repo.provisionAtomically).not.toHaveBeenCalled();
});

test("concurrent provisioning returns the durable winner rather than another tenant", async () => {
  const read = vi.fn<PersonalWorkspaceRepo["readWorkspace"]>()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ team: workspace({ id: "winner", personalOwnerId: "u1" }), membership: {
      isActive: 1, expiresAt: null, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1 } });
  const { repo, service } = fixture({ readWorkspace: read });
  expect(await service.ensurePersonalWorkspace({ userId: "u1" })).toMatchObject({ id: "winner" });
  expect(repo.provisionAtomically).toHaveBeenCalledTimes(1);
});

test("an unknown batch result propagates and never triggers another graph write", async () => {
  const unknown = new Error("lost response");
  const { repo, service } = fixture({ readWorkspace: vi.fn(async () => null), provisionAtomically: vi.fn(async () => { throw unknown; }) });
  await expect(service.ensurePersonalWorkspace({ userId: "u1" })).rejects.toBe(unknown);
  expect(repo.provisionAtomically).toHaveBeenCalledTimes(1);
});
