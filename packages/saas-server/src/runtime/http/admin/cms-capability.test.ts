/** @aiPurpose Verify selected admin routes, guarded provider acquisition and invocation identity isolation. */
import { describe, expect, test, vi } from "vitest";

import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import type { AdminApiDependencies } from "./index";
import type { NotificationAdministration } from "@xsaas/saas-server/modules/notifications/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createAdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/index.ts";
import { getOperationActorId, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { requirePrincipal, runWithPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";

const { capability, getDBMock } = vi.hoisted(() => ({
  capability: { enabled: true },
  getDBMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/http/middleware/rate-limit.ts", () => ({ authedRateLimit: (_context: unknown, next: () => Promise<void>) => next() }));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: getDBMock, getReadReplicaDB: getDBMock }));

vi.mock("@xsaas/app/config/cms.ts", () => ({
  get CMS_ENABLED() {
    return capability.enabled;
  },
}));

const CMS_OPERATIONS = [
  "adminListCmsEntries",
  "adminPublishCmsEntry",
  "adminRebuildSearchIndex",
  "adminClearSearchCache",
  "adminClearCmsCache",
];

const apiModule = await import("./index");

describe("CMS admin API deployment surface", () => {
  test("independent App instances resolve only their injected request capabilities", async () => {
    const first = notificationAdministration("first");
    const second = notificationAdministration("second");
    const firstProvider = vi.fn<AdminApiDependencies["providers"]["notifications"]>(() => ({ notifications: first }));
    const secondProvider = vi.fn<AdminApiDependencies["providers"]["notifications"]>(() => ({ notifications: second }));
    const contacts = vi.fn();
    const firstDependencies = providers();
    const secondDependencies = providers();
    const firstApp = apiModule.createAdminApiApp({ ...firstDependencies, providers: { ...firstDependencies.providers, notifications: firstProvider, feedback: contacts } });
    const secondApp = apiModule.createAdminApiApp({ ...secondDependencies, providers: { ...secondDependencies.providers, notifications: secondProvider, feedback: contacts } });
    for (const [app, cursor] of [[firstApp, "first"], [secondApp, "second"], [firstApp, "first"]] as const) {
      const response = await app.request(`${ADMIN_API_BASE_PATH}/notifications?limit=2`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ items: [], nextCursor: cursor });
    }
    expect(firstProvider).toHaveBeenCalledTimes(2);
    expect(secondProvider).toHaveBeenCalledTimes(1);
    expect(first.list).toHaveBeenCalledWith({ limit: 2 });
    expect(firstProvider.mock.calls[0][0].operation).not.toBe(firstProvider.mock.calls[1][0].operation);
    expect(contacts).not.toHaveBeenCalled();
  });

  test.each([true, false])("registration, OpenAPI and MCP use enabled=%s", async (enabled) => {
    capability.enabled = enabled;
    vi.resetModules();
    const { createAdminApiApp } = await import("./index");
    const dependencies = providers();
    const adminApiApp = createAdminApiApp(dependencies);
    expect(createAdminApiApp(dependencies)).not.toBe(adminApiApp);
    expect(dependencies.providers.notifications).not.toHaveBeenCalled();
    expect(dependencies.providers.feedback).not.toHaveBeenCalled();
    // Domain enablement is captured when the selected contract graph is constructed.
    const [{ publicContract }, { adminContract }] = await Promise.all([
      import("@xsaas/saas-server/contracts/public/index.ts"),
      import("@xsaas/saas-server/contracts/admin/index.ts"),
    ]);
    const { generateApiDocuments } = await import("@xsaas/saas-server/contracts/openapi.ts");
    const { deriveMcpTools } = await import("@xsaas/saas-server/runtime/mcp/derive-tools.ts");
    const { walkOperations } = await import("@xsaas/saas-server/runtime/operation/openapi-walk.ts");
    const { ADMIN_API_TAGS } = await import("@xsaas/saas-server/contracts/openapi-metadata.ts");
    const { readAdminOperationPolicy } = await import("./operation");
    const { admin: document } = await generateApiDocuments({ publicContract, adminContract });
    const documentOperations = [...walkOperations(document)].map(({ operation }) => operation.operationId);
    const toolNames = deriveMcpTools({ document }).map((tool) => tool.operationId);
    const routeOperations = adminApiApp.routes
      .map((route) => readAdminOperationPolicy(route.handler)?.operationId)
      .filter(Boolean);

    for (const operation of CMS_OPERATIONS) {
      expect(Object.hasOwn(adminContract, operation)).toBe(enabled);
      expect(routeOperations.includes(operation)).toBe(enabled);
      expect(documentOperations.includes(operation)).toBe(enabled);
      expect(toolNames.includes(operation)).toBe(enabled);
    }
    expect(document.tags?.some((tag) => tag.name === ADMIN_API_TAGS.cms)).toBe(enabled);
    expect(document.paths?.[`${ADMIN_API_BASE_PATH}/system/kv-page-cache/purge`]).toBeDefined();
    expect(document.paths?.[`${ADMIN_API_BASE_PATH}/notifications`]).toBeDefined();
    expect(document.paths?.[`${ADMIN_API_BASE_PATH}/feedback`]).toBeDefined();
    expect(Object.keys(document.paths ?? {}).some((path) => path.startsWith(`${ADMIN_API_BASE_PATH}/mail/`))).toBe(true);
  }, 60_000);

  test("the disabled admin list service rejects before D1", async () => {
    capability.enabled = false;
    getDBMock.mockClear();
    const [{ createCmsAdministration }, { createCmsAdminRepo }, { assertCmsEnabled }] = await Promise.all([
      import("@xsaas/saas-server/modules/cms/index.ts"), import("@xsaas/saas-server/modules/cms/repository/index.ts"), import("@xsaas/saas-server/modules/cms/configuration/index.ts"),
    ]);
    const { listAdminCmsEntries } = createCmsAdministration({
      store: createCmsAdminRepo({ db: getDBMock }), publishing: { publishCmsEntryNow: vi.fn() }, assertCmsEnabled,
    });

    await expect(listAdminCmsEntries({ collectionSlug: collectionSlugs[0], page: 1, pageSize: 10 }))
      .rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(getDBMock).not.toHaveBeenCalled();
  });
});

test.each(["credential", "scope", "staff", "team"] as const)("%s refusal precedes providers and malformed input decoding", async (reason) => {
  const dependencies = providers();
  const caller = principal("refused");
  if (reason === "scope") {
    caller.scopes = [];
  }
  if (reason === "team") {
    caller.audience = { type: "team", teamId: "workspace" };
  }
  const findAuthority = vi.fn().mockResolvedValue({ role: reason === "staff" ? "user" : "admin", bannedAt: null });
  const identity = createAdminIdentity({ store: { findAuthority }, currentPrincipal: requirePrincipal });
  const app = apiModule.createAdminApiApp({
    ...dependencies,
    authenticate: async (_context, next) => {
      if (reason === "credential") {
        throw new ActionError("NOT_AUTHORIZED", "A machine credential is required.");
      }
      return runWithPrincipal(caller, () => next());
    },
    createIdentity: () => identity,
  });
  const response = await app.request(`${ADMIN_API_BASE_PATH}/notifications/preview`, {
    method: "POST", headers: { "content-type": "application/json" }, body: "{",
  });
  expect(response.status).toBe(reason === "credential" ? 401 : 403);
  expect(dependencies.providers.notifications).not.toHaveBeenCalled();
  expect(dependencies.providers.feedback).not.toHaveBeenCalled();
  expect(findAuthority).toHaveBeenCalledTimes(reason === "scope" || reason === "staff" ? 1 : 0);
});

test("concurrent admitted calls pass their own operation and bearer actor to the selected provider", async () => {
  const dependencies = providers();
  const observed: Array<{ actorId: string; operation: OperationContext }> = [];
  const notifications = vi.fn<AdminApiDependencies["providers"]["notifications"]>(async ({ operation }) => {
    await operation.authorize();
    const actorId = await getOperationActorId({ operation });
    observed.push({ actorId, operation });
    return { notifications: notificationAdministration(actorId) };
  });
  const findAuthority = vi.fn().mockResolvedValue({ role: "admin", bannedAt: null });
  const app = apiModule.createAdminApiApp({
    ...dependencies,
    authenticate: (context, next) => runWithPrincipal(principal(context.req.header("x-test-actor") ?? "missing"), () => next()),
    createIdentity: () => createAdminIdentity({ store: { findAuthority }, currentPrincipal: requirePrincipal }),
    providers: { ...dependencies.providers, notifications },
  });
  expect(notifications).not.toHaveBeenCalled();
  const responses = await Promise.all(["first", "second"].map(async (actorId) => app.request(`${ADMIN_API_BASE_PATH}/notifications?limit=2`, {
    headers: { "x-test-actor": actorId },
  })));
  expect(responses.map((response) => response.status)).toEqual([200, 200]);
  expect(await Promise.all(responses.map((response) => response.json()))).toEqual([
    { items: [], nextCursor: "first" }, { items: [], nextCursor: "second" },
  ]);
  expect(observed.map(({ actorId }) => actorId).sort()).toEqual(["first", "second"]);
  expect(observed[0].operation).not.toBe(observed[1].operation);
  expect(findAuthority).toHaveBeenCalledTimes(2);
  expect(dependencies.providers.feedback).not.toHaveBeenCalled();
});

test("an admitted provider failure remains a server failure before business execution", async () => {
  const dependencies = providers();
  const notifications = vi.fn<AdminApiDependencies["providers"]["notifications"]>().mockRejectedValue(new Error("provider-unavailable"));
  const app = apiModule.createAdminApiApp({ ...dependencies, providers: { ...dependencies.providers, notifications } });
  const response = await app.request(`${ADMIN_API_BASE_PATH}/notifications?limit=2`);
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  expect(notifications).toHaveBeenCalledTimes(1);
  expect(dependencies.providers.feedback).not.toHaveBeenCalled();
});

function notificationAdministration(cursor: string): NotificationAdministration {
  return {
    send: vi.fn(), previewRecipients: vi.fn(), findByRequest: vi.fn(), inspect: vi.fn(),
    list: vi.fn().mockResolvedValue({ items: [], nextCursor: cursor }),
  };
}

function providers(): AdminApiDependencies {
  return {
    authenticate: async (_context, next) => {
      await next();
    },
    createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
    readCookieSession: async () => null,
    isLiveAdmin: async () => false,
    createIdentity: () => ({ isLiveAdmin: vi.fn(), assertPrincipal: vi.fn().mockResolvedValue({ userId: "admin" }), assertAnyPrincipal: vi.fn() }),
    providers: {
      users: unusedCapability, "blocked-emails": unusedCapability, teams: unusedCapability,
      "oauth-apps": unusedCapability, promotion: unusedCapability, cms: unusedCapability,
      mail: unusedCapability, system: unusedCapability, "cms-system": unusedCapability,
      notifications: vi.fn(unusedCapability), feedback: vi.fn(unusedCapability),
    },
  };
}

function principal(userId: string): ApiPrincipal {
  return {
    kind: "api-key", keyId: `key-${userId}`, userId, teams: [], scopes: ["admin:read"], audience: { type: "personal" },
    user: {
      id: userId, email: `${userId}@example.test`, firstName: null, lastName: null, role: "admin",
      emailVerified: true, emailVerifiedAt: null, avatar: null, preferredLocale: null,
      createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null,
    },
  };
}

function unusedCapability(): never {
  throw new Error("Route registration must not acquire a business capability.");
}
