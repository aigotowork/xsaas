/** @aiPurpose Verify native key policy with replaceable storage, identity, clock and effects. */
import { beforeEach, expect, test, vi } from "vitest";
import { API_KEY_PREFIX_LIVE } from "@xsaas/app/config/constants.ts";
import { API_SCOPE_NAMES, TEAM_KEY_SCOPES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { createApiKeyService } from "../api-keys";
vi.mock("server-only", () => ({}));
const instant = new Date("2026-11-02T12:00:00.456Z");
const repo = {
  findLiveParent: vi.fn(), insertWithAudit: vi.fn(), listPersonal: vi.fn(), listTeam: vi.fn(),
  findManaged: vi.fn(), findOwner: vi.fn(), replaceScopesWithAudit: vi.fn(),
};
const access = { requireVerifiedEmail: vi.fn(), getBearerPrincipal: vi.fn(), assertAccountAudience: vi.fn(), requireTeamPermission: vi.fn() };
const feature = { areApiKeysEnabled: vi.fn(), requireApiKeysEnabled: vi.fn() };
const maintenance = { deleteApiKeysByIds: vi.fn() };
const generate = vi.fn();
const deleteCache = vi.fn();
const service = createApiKeyService({ repo, access, feature, maintenance, now: () => instant,
  createId: () => "native-fixture", generate, deleteCache });
const scope = API_SCOPE_NAMES[0];
beforeEach(() => {
  vi.resetAllMocks();
  access.requireVerifiedEmail.mockResolvedValue({ userId: "owner" });
  repo.insertWithAudit.mockResolvedValue({ createdAt: new Date(Math.floor(instant.getTime() / 1000) * 1000) });
  generate.mockResolvedValue({ secret: "one-shot-secret", hash: "hash", prefix: API_KEY_PREFIX_LIVE, last4: "last" });
});
test("an anonymous caller never reaches feature, random generation or storage", async () => {
  access.requireVerifiedEmail.mockRejectedValue(new Error("anonymous"));
  await expect(service.createApiKey({ name: "tool", scopes: [scope] })).rejects.toThrow("anonymous");
  expect(feature.requireApiKeysEnabled).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
  expect(repo.insertWithAudit).not.toHaveBeenCalled();
});
test("preserves owner, trusted issuance time and actor while returning the secret once", async () => {
  const created = await service.createApiKeyFromInput({ name: "tool", scopes: [scope], expiresInDays: 2 });
  expect(created.secret).toBe("one-shot-secret");
  expect(created.key.createdAt.getTime()).toBe(Math.floor(instant.getTime() / 1000) * 1000);
  expect(repo.insertWithAudit).toHaveBeenCalledWith(expect.objectContaining({ userId: "owner", now: instant,
    expiresAt: new Date(instant.getTime() + 2 * 86400000), actor: { actorKind: "user", actorId: "owner", reason: null } }));
  repo.listPersonal.mockResolvedValue([{ ...created.key, revokedAt: null }]);
  expect(JSON.stringify(await service.listUserApiKeys())).not.toContain(created.secret);
});
test("feature refusal prevents issuance but leaves recovery listing and revoke available", async () => {
  feature.requireApiKeysEnabled.mockRejectedValue(new Error("disabled"));
  await expect(service.createApiKey({ name: "tool", scopes: [scope] })).rejects.toThrow("disabled");
  expect(generate).not.toHaveBeenCalled();
  repo.listPersonal.mockResolvedValue([]);
  expect(await service.listUserApiKeys()).toEqual([]);
  repo.findOwner.mockResolvedValue({ id: "key", userId: "owner", teamId: null });
  await expect(service.revokeApiKey({ keyId: "key" })).resolves.toEqual({ success: true });
  expect(maintenance.deleteApiKeysByIds).toHaveBeenCalledWith({ ids: ["key"], actor: { actorKind: "user", actorId: "owner", reason: null } });
});
test("a child cannot survive a finite parent or mint from an inactive parent", async () => {
  const expiresAt = new Date(instant.getTime() + 1000);
  access.getBearerPrincipal.mockReturnValue({ kind: "api-key", keyId: "parent", userId: "owner", scopes: [scope] });
  repo.findLiveParent.mockResolvedValue({ expiresAt });
  await expect(service.createApiKey({ name: "child", scopes: [scope] })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  repo.findLiveParent.mockResolvedValue(undefined);
  await expect(service.createApiKey({ name: "child", scopes: [scope], expiresAt })).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });
  expect(repo.findLiveParent).toHaveBeenCalledWith({ keyId: "parent", userId: "owner", now: instant });
  expect(repo.insertWithAudit).not.toHaveBeenCalled();
});
test.skipIf(!TEAM_KEY_SCOPES[0])("team authority is checked before writing or returning a foreign key", async () => {
  access.requireTeamPermission.mockRejectedValue(new Error("foreign team"));
  await expect(service.createApiKey({ teamId: "foreign", name: "tool", scopes: [TEAM_KEY_SCOPES[0]] })).rejects.toThrow("foreign team");
  expect(repo.insertWithAudit).not.toHaveBeenCalled();
  repo.findOwner.mockResolvedValue({ id: "foreign-key", userId: "other", teamId: "foreign" });
  await expect(service.revokeApiKey({ keyId: "foreign-key" })).rejects.toThrow("foreign team");
  expect(maintenance.deleteApiKeysByIds).not.toHaveBeenCalled();
});
test("a failed legacy cache purge does not fail an audited scope replacement", async () => {
  repo.findManaged.mockResolvedValue({ id: "key", userId: "owner", teamId: null, keyHash: "hash", scopes: [scope], revokedAt: null });
  repo.replaceScopesWithAudit.mockResolvedValue(true);
  deleteCache.mockRejectedValue(new Error("KV unavailable"));
  await expect(service.updateApiKeyScopes({ keyId: "key", scopes: [scope] })).resolves.toMatchObject({ id: "key", scopes: [scope] });
});
test("issuance keeps the creation instant separate from audit time after secret generation", async () => {
  let current = instant;
  const auditedAt = new Date(instant.getTime() + 2500);
  const delayed = createApiKeyService({ repo, access, feature, maintenance, now: () => current,
    createId: () => "delayed-fixture", generate: async () => {
      current = auditedAt;
      return { secret: "secret", hash: "hash", prefix: API_KEY_PREFIX_LIVE, last4: "last" };
    }, deleteCache });
  const created = await delayed.createApiKey({ name: "tool", scopes: [scope] });
  expect(created.key.createdAt.getTime()).toBe(Math.floor(instant.getTime() / 1000) * 1000);
  expect(repo.insertWithAudit).toHaveBeenCalledWith(expect.objectContaining({ now: instant, auditAt: auditedAt }));
});
