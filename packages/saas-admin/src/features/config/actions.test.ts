import { fixtureRouterClient } from "@xsaas/app/tests/fixtures/contract-action-implementation.ts";
/** @aiPurpose Pin live-admin authorization, actor ownership and truthful mutation error mapping. */
import { beforeEach, expect, test, vi } from "vitest";

import { FEATURE_OVERRIDE_ERRORS, FEATURE_OVERRIDE_REASON_MAX_LENGTH } from "@xsaas/app/config/features/contracts.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { featureOverrideSchema } from "@xsaas/saas-server/contracts/schemas/feature-override.schema.ts";
import { requireApplicationLiveBrowserAdmin } from "@xsaas/saas-server/composition/identity/admin-identity.ts";

const mocks = vi.hoisted(() => ({ requireCookieSession: vi.fn(), requireAdmin: vi.fn(), isLiveAdmin: vi.fn(), update: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ requireCookieSession: mocks.requireCookieSession, requireAdmin: mocks.requireAdmin }));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/administration/admin-principal/index.ts", () => ({ createAdminIdentity: () => ({ isLiveAdmin: mocks.isLiveAdmin }) }));
vi.mock("@xsaas/app/config/features/store.ts", () => ({ updateFeatureOverride: mocks.update }));
vi.mock("@xsaas/saas-vinext/actions/safe-action.ts", () => {
  const client = {
    metadata: () => client,
    inputSchema: () => client,
    action: (handler: (args: { parsedInput: z.output<typeof featureOverrideSchema> }) => Promise<unknown>) =>
      (input: unknown) => handler({ parsedInput: featureOverrideSchema.parse(input) }),
  };
  return { actionClient: client };
});
vi.mock("@orpc/server", async () => {
  const actual = await vi.importActual<typeof import("@orpc/server")>("@orpc/server");
  const { actionClient } = await import("@xsaas/saas-vinext/actions/safe-action.ts");
  const { mockContractImplementation } = await import("@xsaas/app/tests/fixtures/contract-action-implementation.ts");
  return {
    ...actual,
    implement: (contract: Parameters<typeof mockContractImplementation>[0]["contract"]) => mockContractImplementation({
      contract,
      actionClient: actionClient as unknown as Parameters<typeof mockContractImplementation>[0]["actionClient"],
      createContext: async () => {
        return { actorId: await requireApplicationLiveBrowserAdmin(), updateFeatureOverride: mocks.update };
      },
    }),
  };
});

const { administrationConfigurationRouter: fixtureAdministrationConfigurationRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/administration/configuration.ts");
const { updateFeatureOverride: updateFeatureOverrideAction } = fixtureRouterClient(fixtureAdministrationConfigurationRouter);
const input = { key: "apiKeys", value: false, expectedRevision: 3, reason: "  Operations incident  " } as const;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireAdmin.mockResolvedValue({ userId: "current-admin" });
  mocks.isLiveAdmin.mockResolvedValue(true);
  mocks.update.mockResolvedValue({ revision: 4 });
});

test.each(["anonymous", "member"])("refuses the %s before any feature write", async (identity) => {
  mocks.requireAdmin.mockRejectedValue(new Error(identity));
  await expect(updateFeatureOverrideAction(input)).rejects.toThrow(identity);
  expect(mocks.isLiveAdmin).not.toHaveBeenCalled();
  expect(mocks.update).not.toHaveBeenCalled();
});

test("waits for authorization and rejects a demoted administrator before writing", async () => {
  const authorization = Promise.withResolvers<{ userId: string }>();
  mocks.requireAdmin.mockReturnValue(authorization.promise);
  const action = updateFeatureOverrideAction(input);
  await Promise.resolve();
  expect(mocks.update).not.toHaveBeenCalled();
  expect(mocks.isLiveAdmin).not.toHaveBeenCalled();
  mocks.isLiveAdmin.mockResolvedValue(false);
  authorization.resolve({ userId: "demoted-admin" });
  await expect(action).rejects.toMatchObject({ code: "FORBIDDEN", messageKey: "Client.Errors.notAuthorized" });
  expect(mocks.update).not.toHaveBeenCalled();
});

test("requires browser cookie identity before trusting an admin snapshot", async () => {
  mocks.requireCookieSession.mockRejectedValue(new Error("browser session required"));
  await expect(updateFeatureOverrideAction(input)).rejects.toThrow("browser session required");
  expect(mocks.requireAdmin).not.toHaveBeenCalled();
  expect(mocks.update).not.toHaveBeenCalled();
});

test.each([null, true, false])("saves %s with the authenticated actor and exact revision", async (value) => {
  await expect(updateFeatureOverrideAction({ ...input, value })).resolves.toEqual({ revision: 4 });
  expect(mocks.isLiveAdmin).toHaveBeenCalledWith({ userId: "current-admin" });
  expect(mocks.update).toHaveBeenCalledWith({ ...input, value, reason: input.reason.trim(), actorId: "current-admin" });
});

test.each([
  [FEATURE_OVERRIDE_ERRORS.conflict, "conflict"],
  [FEATURE_OVERRIDE_ERRORS.invalid, "invalid"],
  [FEATURE_OVERRIDE_ERRORS.unavailable, "unknownResult"],
  ["transport broke after commit", "unknownResult"],
])("maps %s to stable localized feedback", async (message, key) => {
  mocks.update.mockRejectedValue(new Error(message));
  await expect(updateFeatureOverrideAction(input)).rejects.toMatchObject({ messageKey: `Client.Admin.Config.switches.${key}` });
  expect(mocks.update).toHaveBeenCalledOnce();
});

test.each([
  { key: "STRIPE_SECRET_KEY" },
  { value: "true" },
  { expectedRevision: -1 },
  { expectedRevision: 1.5 },
  { expectedRevision: Number.MAX_SAFE_INTEGER + 1 },
  { reason: " \n " },
  { reason: "x".repeat(FEATURE_OVERRIDE_REASON_MAX_LENGTH + 1) },
])("rejects invalid or unbounded feature input %j", (invalid) => {
  expect(featureOverrideSchema.safeParse({ ...input, ...invalid }).success).toBe(false);
});

test("strips any client-supplied actor and accepts the exact reason ceiling", async () => {
  const payload = { ...input, actorId: "forged-admin", reason: "x".repeat(FEATURE_OVERRIDE_REASON_MAX_LENGTH) };
  expect(featureOverrideSchema.safeParse(payload).success).toBe(true);
  await updateFeatureOverrideAction(payload);
  expect(mocks.update).toHaveBeenCalledWith({ ...input, actorId: "current-admin", reason: payload.reason });
});
