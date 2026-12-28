/// <reference types="@cloudflare/vitest-plugin/types" />
import { createApplicationSessionIdentityReader } from "@xsaas/saas-server/composition/identity/session.ts";
/** @aiPurpose Verify provider and handler admission fails closed before real public/internal business dispatch. */

import { env } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { eq, getTableName } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

const failure = vi.hoisted(() => ({ atRead: 0, reads: 0 }));
vi.mock("@xsaas/app/config/features/store.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@xsaas/app/config/features/store.ts")>();
  return {
    ...actual,
    readFeatureOverrides: () => {
      failure.reads += 1;
      if (failure.reads === failure.atRead) {
        throw new Error("D1 feature state unavailable");
      }
      return actual.readFeatureOverrides();
    },
  };
});
vi.mock("vinext/server/fetch-handler", () => ({ default: { fetch: async () => new Response("next-app") } }));

import { ADMIN_API_BASE_PATH, ADMIN_MCP_PATH, API_KEY_PREFIX_ADMIN, API_V1_BASE_PATH, MCP_PATH } from "@xsaas/app/config/constants.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createPublicApplication } from "@xsaas/saas-server/composition/public.ts";
import { createAdminApplication } from "@xsaas/saas-server/composition/admin.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable, featureOverrideTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { ADMIN_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import * as teamsComposition from "@xsaas/saas-server/composition/teams/index.ts";
import * as identityApplication from "@xsaas/saas-server/composition/identity/index.ts";
const { api: apiApp, mcp: mcpApiHandler } = createPublicApplication();
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { getApiKeyPrincipal } from "@xsaas/saas-server/composition/identity/api-key-principal.ts";
import { injectApiKeyReadFailure } from "./helpers/api-key-read-failure";

const { api: adminApiApp, mcp: adminMcpApiHandler } = createAdminApplication();

const { default: worker } = await import("@xsaas/app/host/worker-entrypoint.ts");
const SURFACES = [
  { label: "public REST", internal: false, mcp: false },
  { label: "internal REST", internal: true, mcp: false },
  { label: "public MCP", internal: false, mcp: true },
  { label: "internal MCP", internal: true, mcp: true },
] as const;
// The worker lazy-loads these handlers. Transform them during collection, outside test timeouts.
await Promise.all([
  import("@xsaas/saas-server/runtime/http/index.ts"), import("@xsaas/saas-server/composition/admin.ts"), import("@xsaas/saas-server/runtime/http/admin/openapi-endpoint.ts"),
  import("@xsaas/saas-server/runtime/mcp/index.ts"), import("@xsaas/saas-server/runtime/mcp/admin.ts"),
]);

beforeEach(async () => {
  failure.atRead = 0;
  failure.reads = 0;
  await getDB().delete(featureOverrideTable);
  await getDB().insert(featureOverrideTable).values({ key: "apiKeys", overrideValue: true, revision: 1,
    updatedAt: new Date().toISOString(), updatedByUserId: "admission-fixture" });
});

test.each([`${API_V1_BASE_PATH}/credential`, `${ADMIN_API_BASE_PATH}/openapi.json`, MCP_PATH, ADMIN_MCP_PATH])(
  "production provider returns 503 for authoritative feature-read failure on %s", async (path) => {
    const { secret } = await generateApiKey();
    failure.atRead = 1;
    const response = await worker.fetch(new Request(`https://example.com${path}`, {
      headers: { authorization: `Bearer ${secret}` },
    }), env, createExecutionContext());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: "temporarily_unavailable" });
    expect(response.headers.get("cache-control")).toBe("no-store");
  },
);

test.each([`${API_V1_BASE_PATH}/credential`, `${ADMIN_API_BASE_PATH}/openapi.json`, MCP_PATH, ADMIN_MCP_PATH])(
  "production props admission returns problem 503 before dispatch on %s", async (path) => {
    const db = getDB();
    const [owner] = await db.insert(userTable).values({ email: `props-${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() }).returning();
    const generated = await generateApiKey();
    await db.insert(apiKeyTable).values({ userId: owner.id, name: "props admission", keyHash: generated.hash,
      keyPrefix: generated.prefix, last4: generated.last4, scopes: [API_SCOPE_NAMES[0]] });
    failure.atRead = 2;
    const response = await worker.fetch(new Request(`https://example.com${path}`, {
      headers: { authorization: `Bearer ${generated.secret}` },
    }), env, createExecutionContext());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "SERVICE_UNAVAILABLE", status: 503 });
  },
);

test("feature-off returns provider 401 without deleting the credential", async () => {
  const db = getDB();
  const [owner] = await db.insert(userTable).values({ email: `admission-${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() }).returning();
  const generated = await generateApiKey();
  const [key] = await db.insert(apiKeyTable).values({ userId: owner.id, name: "admission", keyHash: generated.hash,
    keyPrefix: generated.prefix, last4: generated.last4, scopes: [API_SCOPE_NAMES[0]] }).returning();
  await db.update(featureOverrideTable).set({ overrideValue: false }).where(eq(featureOverrideTable.key, "apiKeys"));
  for (const path of [`${API_V1_BASE_PATH}/credential`, MCP_PATH, ADMIN_MCP_PATH]) {
    const response = await worker.fetch(new Request(`https://example.com${path}`, {
      headers: { authorization: `Bearer ${generated.secret}` },
    }), env, createExecutionContext());
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "invalid_token" });
  }
  expect(await db.query.apiKeyTable.findFirst({ where: { id: key.id } })).toBeDefined();
});

for (const table of [apiKeyTable, userTable]) {
  for (const atRead of [1, 2]) {
    test.each(SURFACES)(`AK-A08 provider read ${atRead} of ${getTableName(table)} returns 503 before $label business dispatch`, async (surface) => {
      const fixture = await seedAdmissionFixture(surface.internal);
      const db = getDB();
      const readFailure = injectApiKeyReadFailure({ tableName: getTableName(table), atRead });
      const rename = vi.spyOn(teamsComposition, "createApplicationTeamService");
      const setRole = vi.spyOn(identityApplication, "createApplicationUserAdministration");
      try {
        const response = await worker.fetch(admissionRequest({ surface, fixture }), env, createExecutionContext());
        expect(readFailure.state.failures).toBe(1);
        expect(response.status).toBe(503);
        expect(await response.json()).toMatchObject(atRead === 1
          ? { error: "temporarily_unavailable" }
          : { status: 503, code: "SERVICE_UNAVAILABLE" });
        expect(rename).not.toHaveBeenCalled();
        expect(setRole).not.toHaveBeenCalled();
      } finally {
        readFailure.restore();
        rename.mockRestore();
        setRole.mockRestore();
      }
      expect(await db.query.teamTable.findFirst({ where: { id: fixture.team.id } })).toEqual(fixture.team);
      expect(await db.query.userTable.findFirst({ where: { id: fixture.subject.id } })).toEqual(fixture.subject);
    });
  }

  test.each(SURFACES)(`AK-A08 old provider props with unreadable ${getTableName(table)} return 503 before $label dispatch`, async (surface) => {
    const fixture = await seedAdmissionFixture(surface.internal);
    const principal = await getApiKeyPrincipal({ secret: fixture.secret, identity: createApplicationSessionIdentityReader() });
    expect(principal).not.toBeNull();
    const db = getDB();
    const readFailure = injectApiKeyReadFailure({ tableName: getTableName(table) });
    const rename = vi.spyOn(teamsComposition, "createApplicationTeamService");
    const setRole = vi.spyOn(identityApplication, "createApplicationUserAdministration");
    try {
      const handler = surface.mcp ? surface.internal ? adminMcpApiHandler : mcpApiHandler : surface.internal ? adminApiApp : apiApp;
      const request = admissionRequest({ surface, fixture, bearer: false });
      const response = await handler.fetch(request, env, Object.assign(createExecutionContext(), {
        props: { credentialKind: "api-key", principal },
      }));
      expect(readFailure.state.failures).toBe(1);
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE" });
      expect(rename).not.toHaveBeenCalled();
      expect(setRole).not.toHaveBeenCalled();
    } finally {
      readFailure.restore();
      rename.mockRestore();
      setRole.mockRestore();
    }
    expect(await db.query.teamTable.findFirst({ where: { id: fixture.team.id } })).toEqual(fixture.team);
    expect(await db.query.userTable.findFirst({ where: { id: fixture.subject.id } })).toEqual(fixture.subject);
  });
}

test.each(SURFACES)("AK-F02 a working $label credential returns provider 401 after disabling keys and keeps its row", async (surface) => {
  const fixture = await seedAdmissionFixture(surface.internal);
  const db = getDB();
  const admitted = await worker.fetch(admissionRequest({ surface, fixture }), env, createExecutionContext());
  expect(admitted.status).toBe(200);
  if (surface.mcp) {
    const text = await admitted.text();
    const payload = text.split("\n").find((line) => line.startsWith("data: "))?.slice(6) ?? text;
    const message = JSON.parse(payload) as { result?: { isError?: boolean }; error?: unknown };
    expect(message.error).toBeUndefined();
    expect(message.result?.isError).toBeFalsy();
    expect(message.result).toMatchObject({ structuredContent: surface.internal
      ? { id: fixture.subject.id, role: ROLES_ENUM.ADMIN }
      : { id: fixture.team.id, name: "admission write" } });
  } else {
    expect(await admitted.json()).toMatchObject(surface.internal
      ? { id: fixture.subject.id, role: ROLES_ENUM.ADMIN }
      : { id: fixture.team.id, name: "admission write" });
  }
  const keyBefore = await db.query.apiKeyTable.findFirst({ where: { id: fixture.keyId } });
  const teamBefore = await db.query.teamTable.findFirst({ where: { id: fixture.team.id } });
  const subjectBefore = await db.query.userTable.findFirst({ where: { id: fixture.subject.id } });
  await db.update(featureOverrideTable).set({ overrideValue: false }).where(eq(featureOverrideTable.key, "apiKeys"));
  const rename = vi.spyOn(teamsComposition, "createApplicationTeamService");
  const setRole = vi.spyOn(identityApplication, "createApplicationUserAdministration");
  try {
    const response = await worker.fetch(admissionRequest({ surface, fixture }), env, createExecutionContext());
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "invalid_token" });
    expect(rename).not.toHaveBeenCalled();
    expect(setRole).not.toHaveBeenCalled();
  } finally {
    rename.mockRestore();
    setRole.mockRestore();
  }
  expect(await db.query.apiKeyTable.findFirst({ where: { id: fixture.keyId } })).toEqual(keyBefore);
  expect(await db.query.teamTable.findFirst({ where: { id: fixture.team.id } })).toEqual(teamBefore);
  expect(await db.query.userTable.findFirst({ where: { id: fixture.subject.id } })).toEqual(subjectBefore);
});

async function seedAdmissionFixture(internal: boolean) {
  const db = getDB();
  const [owner] = await db.insert(userTable).values({ role: ROLES_ENUM.ADMIN,
    email: `admission-owner-${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() }).returning();
  const [subject] = await db.insert(userTable).values({ role: ROLES_ENUM.USER,
    email: `admission-subject-${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() }).returning();
  const [team] = await db.insert(teamTable).values({ name: "admission team", slug: `admission-${crypto.randomUUID()}` }).returning();
  await db.insert(teamMembershipTable).values({ teamId: team.id, userId: owner.id,
    roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
  const generated = await generateApiKey(internal ? { prefix: API_KEY_PREFIX_ADMIN } : {});
  const scopes: GrantedScope[] = internal ? [...ADMIN_SCOPE_NAMES] : ["teams:read", "teams:write"];
  const [key] = await db.insert(apiKeyTable).values({ userId: owner.id, name: "admission fixture",
    keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4, scopes }).returning();
  return { secret: generated.secret, keyId: key.id, owner, subject, team };
}

function admissionRequest({ surface, fixture, bearer = true }: {
  surface: typeof SURFACES[number];
  fixture: Awaited<ReturnType<typeof seedAdmissionFixture>>;
  bearer?: boolean;
}): Request {
  const args = surface.internal ? { userId: fixture.subject.id, role: ROLES_ENUM.ADMIN }
    : { teamId: fixture.team.id, name: "admission write" };
  const path = surface.mcp ? surface.internal ? ADMIN_MCP_PATH : MCP_PATH
    : surface.internal ? `${ADMIN_API_BASE_PATH}/users/${fixture.subject.id}/role` : `${API_V1_BASE_PATH}/teams/${fixture.team.id}`;
  return new Request(`https://example.com${path}`, {
    method: surface.mcp ? "POST" : surface.internal ? "PUT" : "PATCH",
    headers: { ...(bearer ? { authorization: `Bearer ${fixture.secret}` } : {}),
      "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify(surface.mcp
      ? { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: surface.internal ? "adminSetUserRole" : "updateTeam", arguments: args } }
      : surface.internal ? { role: ROLES_ENUM.ADMIN } : { name: "admission write" }),
  });
}
