/// <reference types="@cloudflare/vitest-plugin/types" />
import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createApplicationSessionIdentityReader } from "@xsaas/saas-server/composition/identity/session.ts";
/** @aiPurpose Bind API Key machine lifecycle and object-isolation scenarios to real D1 and REST/MCP dispatch. */
import { oauthCoreOptions } from "@xsaas/saas-server/composition/identity/oauth-options.ts";
import { createApplicationOAuthService } from "@xsaas/saas-server/composition/identity/oauth.ts";
import { createOAuthProviderHelpers } from "@xsaas/saas-server/composition/identity/oauth-provider.ts";
import { createOAuthAppRepo } from "@xsaas/saas-server/modules/oauth/repository/index.ts";
import { env } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { InMemoryTransport, type JSONRPCMessage } from "@modelcontextprotocol/server";
import { eq, getTableName } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("vinext/server/fetch-handler", () => ({ default: { fetch: async () => new Response("next-app") } }));

import { createPublicApplication } from "@xsaas/saas-server/composition/public.ts";
import { apiDocument } from "@xsaas/saas-server/runtime/http/openapi/document.ts";
import { API_V1_BASE_PATH, MCP_PATH, OAUTH_TOKEN_PATH } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createDatabaseClient, getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable, featureOverrideTable, teamInvitationTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { runWithPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { isBillingEnabled } from "@xsaas/app/config/flags.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { UsageOperation } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { buildDerivedMcpServer } from "@xsaas/saas-server/runtime/mcp/derived-server.ts";
import { createdApiKeySchema } from "@xsaas/saas-server/modules/api/schemas/api-keys.schema.ts";
import { billingUsagePageSchema } from "@xsaas/saas-server/modules/api/schemas/billing-platform.schema.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { getApiKeyPrincipal } from "@xsaas/saas-server/composition/identity/api-key-principal.ts";
import { injectApiKeyReadFailure } from "./helpers/api-key-read-failure";

const { default: worker } = await import("@xsaas/app/host/worker-entrypoint.ts");
const { api: apiApp, mcp: mcpApiHandler } = createPublicApplication();
const db = getDB();
const ORIGIN = "https://example.com";
const REDIRECT_URI = "https://machine.example.org/callback";
const TRANSPORTS = ["REST", "MCP"] as const;
const KEY_MANAGEMENT_SCOPES: ApiScope[] = ["api-keys:read", "api-keys:write", "teams:read", "teams:write"];
const METER_REF = { id: "api-key-machine.history", revision: 1 };
const METER = createCatalogRegistry({
  schemaVersion: 1, entitlements: [], wallets: [], packages: [], products: [], sales: [],
  meters: [{ ...METER_REF, name: "machine history", kind: "meter", scope: { kind: "workspace" },
    usageUnit: { id: "operation", maximum: 1 }, debits: [], requiredFeatures: [] }],
}).getMeter(METER_REF);

beforeEach(async () => {
  await db.delete(featureOverrideTable);
  await setKeyFeature(true);
});

test.each(TRANSPORTS)("AK-L03 %s self-revocation rejects the next call without a second revocation or collateral damage", async (transport) => {
  const owner = await seedOwner();
  const key = await seedKey({ userId: owner.id, scopes: KEY_MANAGEMENT_SCOPES });
  const other = await seedKey({ userId: owner.id, scopes: ["teams:read"] });
  const operation = { method: "DELETE", path: `/api-keys/${key.id}`, tool: "revokeApiKey", args: { keyId: key.id } };

  expectSuccess(await invoke({ transport, token: key.secret, operation: credentialOperation() }));
  expectSuccess(await invoke({ transport, token: key.secret, operation }));
  expectRejected({ reply: await invoke({ transport, token: key.secret, operation }), status: 401, code: "NOT_AUTHORIZED" });
  expectRejected({ reply: await invoke({ transport, token: key.secret, operation: credentialOperation() }), status: 401, code: "NOT_AUTHORIZED" });
  expectSuccess(await invoke({ transport, token: other.secret, operation: credentialOperation() }));
  expect(await db.query.apiKeyEventTable.findMany({ where: { keyId: key.id, event: "revoked" } })).toHaveLength(1);
  expect(await db.query.apiKeyEventTable.findMany({ where: { keyId: other.id } })).toEqual([]);
});

test.each(TRANSPORTS)("AK-L07 %s rotates by creating, overlapping, switching and revoking only the old key", async (transport) => {
  const owner = await seedOwner();
  const old = await seedKey({ userId: owner.id, scopes: KEY_MANAGEMENT_SCOPES });
  const read = { method: "GET", path: "/teams", tool: "listTeams" };
  expectSuccess(await invoke({ transport, token: old.secret, operation: read }));

  const creation = await invoke({ transport, token: old.secret, operation: {
    method: "POST", path: "/api-keys", tool: "createApiKey",
    body: { name: "replacement", scopes: KEY_MANAGEMENT_SCOPES, expiresInDays: 1 },
    args: { name: "replacement", scopes: KEY_MANAGEMENT_SCOPES, expiresInDays: 1 },
  } });
  expect(creation.status).toBe(transport === "REST" ? 201 : 200);
  expect(creation.rpcError).toBeUndefined();
  expect(creation.tool?.isError).toBeFalsy();
  const replacement = createdApiKeySchema.parse(creation.body);
  expect(replacement.key.id).not.toBe(old.id);
  expect(replacement.secret === old.secret).toBe(false);
  expectSuccess(await invoke({ transport, token: old.secret, operation: read }));
  expectSuccess(await invoke({ transport, token: replacement.secret, operation: read }));

  expectSuccess(await invoke({ transport, token: replacement.secret, operation: {
    method: "DELETE", path: `/api-keys/${old.id}`, tool: "revokeApiKey", args: { keyId: old.id },
  } }));
  expectSuccess(await invoke({ transport, token: replacement.secret, operation: read }));
  expectRejected({ reply: await invoke({ transport, token: old.secret, operation: read }), status: 401, code: "NOT_AUTHORIZED" });
  expect(await db.query.apiKeyEventTable.findMany({ where: { keyId: old.id, event: "revoked" } })).toHaveLength(1);
  expect(await db.query.apiKeyEventTable.findMany({ where: { keyId: replacement.key.id, event: "revoked" } })).toEqual([]);
});

test.each(TRANSPORTS)("AK-A07 %s scope replacement preserves reads and refuses writes with the same bearer", async (transport) => {
  const owner = await seedOwner();
  const team = await seedTeam(owner.id);
  const manager = await seedKey({ userId: owner.id, scopes: KEY_MANAGEMENT_SCOPES });
  const key = await seedKey({ userId: owner.id, scopes: ["teams:read", "teams:write"] });
  const write = teamWrite({ teamId: team.id, name: "before replacement" });
  expectSuccess(await invoke({ transport, token: key.secret, operation: write }));
  const before = await db.query.teamTable.findFirst({ where: { id: team.id } });

  expectSuccess(await invoke({ transport, token: manager.secret, operation: {
    method: "PATCH", path: `/api-keys/${key.id}`, tool: "updateApiKey",
    body: { scopes: ["teams:read"] }, args: { keyId: key.id, scopes: ["teams:read"] },
  } }));
  expectSuccess(await invoke({ transport, token: key.secret, operation: { method: "GET", path: `/teams/${team.id}`, tool: "getTeam", args: { teamId: team.id } } }));
  expectScopeRefusal({ reply: await invoke({ transport, token: key.secret, operation: teamWrite({ teamId: team.id, name: "forbidden write" }) }), tool: "updateTeam" });
  expect(await db.query.teamTable.findFirst({ where: { id: team.id } })).toEqual(before);
});

test.each(["scopes", "revoked", "expired", "disabled", "key-unavailable", "owner-unavailable"] as const)(
  "AK-A07 retained MCP dispatch and old props/principal recheck %s state", async (change) => {
    const owner = await seedOwner();
    const team = await seedTeam(owner.id);
    const manager = await seedKey({ userId: owner.id, scopes: KEY_MANAGEMENT_SCOPES });
    const key = await seedKey({ userId: owner.id, scopes: ["teams:read", "teams:write"] });
    const principal = await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() });
    if (!principal) {
      throw new Error("scenario_principal_missing");
    }
    const props = { credentialKind: "api-key" as const, principal };
    const server = buildDerivedMcpServer({
      name: "api-key-scenarios", document: apiDocument(), app: apiApp, principal,
      isReachable: ({ operationId }) => ["getTeam", "updateTeam"].includes(operationId),
    });
    // Preserve the real tool callback and its original principal without opening an HTTP listener.
    const [caller, receiver] = InMemoryTransport.createLinkedPair();
    await server.connect(receiver);
    await caller.start();
    let requestId = 0;
    async function dispatch(name: string): Promise<ToolResult> {
      requestId += 1;
      const id = requestId;
      const result = new Promise<JsonRpcReply>((resolve) => {
        caller.onmessage = (message: JSONRPCMessage) => {
          if ("id" in message && message.id === id) {
            resolve(message as JsonRpcReply);
          }
        };
      });
      await caller.send({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "updateTeam", arguments: { teamId: team.id, name } } });
      const message = await result;
      expect(message.error).toBeUndefined();
      expect(message.result).toBeDefined();
      return message.result!;
    }
    async function reuseIdentity({ transport, inherited }: { transport: TransportName; inherited: boolean }): Promise<MachineReply> {
      const operation = teamWrite({ teamId: team.id, name: "old identity must recheck" });
      const request = machineRequest({ transport, token: "", operation });
      const handler = transport === "REST" ? apiApp : mcpApiHandler;
      const response = inherited
        ? await runWithPrincipal(principal!, () => handler.fetch(request, env, createExecutionContext()))
        : await handler.fetch(request, env, Object.assign(createExecutionContext(), { props }));
      return await decodeReply({ transport, response });
    }

    let readFailure: ReturnType<typeof injectApiKeyReadFailure> | undefined;
    try {
      expect((await dispatch("admitted before change")).isError).toBeFalsy();
      expectSuccess(await invoke({ transport: "REST", token: key.secret, operation: credentialOperation() }));
      expectSuccess(await invoke({ transport: "MCP", token: key.secret, operation: credentialOperation() }));
      for (const transport of TRANSPORTS) {
        for (const inherited of [false, true]) {
          expectSuccess(await reuseIdentity({ transport, inherited }));
        }
      }
      if (change === "scopes") {
        expectSuccess(await invoke({ transport: "REST", token: manager.secret, operation: {
          method: "PATCH", path: `/api-keys/${key.id}`, tool: "updateApiKey", body: { scopes: ["teams:read"] },
        } }));
      } else if (change === "revoked") {
        expectSuccess(await invoke({ transport: "REST", token: manager.secret, operation: {
          method: "DELETE", path: `/api-keys/${key.id}`, tool: "revokeApiKey",
        } }));
      } else if (change === "expired") {
        await db.update(apiKeyTable).set({ expiresAt: new Date(Date.now() - 60_000) }).where(eq(apiKeyTable.id, key.id));
      } else if (change === "disabled") {
        await setKeyFeature(false);
      }
      const before = await db.query.teamTable.findFirst({ where: { id: team.id } });
      const storageUnavailable = change === "key-unavailable" || change === "owner-unavailable";
      if (storageUnavailable) {
        const tableName = getTableName(change === "key-unavailable" ? apiKeyTable : userTable);
        readFailure = injectApiKeyReadFailure({ tableName });
      }
      const status = storageUnavailable ? 503 : change === "scopes" ? 403 : 401;
      const code = storageUnavailable ? "SERVICE_UNAVAILABLE" : change === "scopes" ? "FORBIDDEN" : "NOT_AUTHORIZED";
      const result = await dispatch("old server must refuse");
      expect(result.isError).toBe(true);
      expect(JSON.stringify(result.content)).toContain(`${code} (HTTP ${status})`);
      const operation = teamWrite({ teamId: team.id, name: "old identity must refuse" });
      for (const transport of TRANSPORTS) {
        const reply = await invoke({ transport, token: key.secret, operation });
        if (change === "scopes") {
          expectScopeRefusal({ reply, tool: operation.tool });
        } else {
          expectRejected({ reply, status, code });
        }
        for (const inherited of [false, true]) {
          const reused = await reuseIdentity({ transport, inherited });
          if (change === "scopes" && !inherited) {
            expectScopeRefusal({ reply: reused, tool: operation.tool });
          } else {
            // Inherited ALS keeps the old tool directory; dispatch must enforce the current grant.
            expectRejected({ reply: reused, status, code });
          }
        }
      }
      if (storageUnavailable) {
        expect(readFailure?.state.failures).toBeGreaterThanOrEqual(7);
      }
      readFailure?.restore();
      readFailure = undefined;
      expect(await db.query.teamTable.findFirst({ where: { id: team.id } })).toEqual(before);
    } finally {
      readFailure?.restore();
      await caller.close();
      await server.close();
    }
  },
);

test.each(TRANSPORTS)("AK-A02 %s nested IDs and foreign team paths preserve both teams' records", async (transport) => {
  const owner = await seedOwner();
  const teamA = await seedTeam(owner.id);
  const teamB = await seedTeam(owner.id);
  const memberA = await seedOwner();
  const memberB = await seedOwner();
  await db.insert(teamMembershipTable).values([
    { teamId: teamA.id, userId: memberA.id, roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: 1, isActive: 1 },
    { teamId: teamB.id, userId: memberB.id, roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: 1, isActive: 1 },
  ]);
  const invitationA = await seedInvitation({ teamId: teamA.id, userId: owner.id });
  const invitationB = await seedInvitation({ teamId: teamB.id, userId: owner.id });
  const key = await seedKey({ userId: owner.id, teamId: teamA.id, scopes: ["teams:read", "teams:write", "members:read", "members:write", "invites:write"] });
  const before = await teamRecords([teamA.id, teamB.id]);
  const members = await invoke({ transport, token: key.secret, operation: {
    method: "GET", path: `/teams/${teamA.id}/members`, tool: "listTeamMembers", args: { teamId: teamA.id },
  } });
  expectSuccess(members);
  expect(JSON.stringify(members.body)).toContain(memberA.id);
  expect(JSON.stringify(members.body)).not.toContain(memberB.id);
  const invitations = await invoke({ transport, token: key.secret, operation: {
    method: "GET", path: `/teams/${teamA.id}/invitations`, tool: "listTeamInvitations", args: { teamId: teamA.id },
  } });
  expectSuccess(invitations);
  expect(JSON.stringify(invitations.body)).toContain(invitationA.id);
  expect(JSON.stringify(invitations.body)).not.toContain(invitationB.email);

  for (const operation of [
    { method: "GET", path: `/teams/${teamB.id}/members`, tool: "listTeamMembers", args: { teamId: teamB.id } },
    { method: "GET", path: `/teams/${teamB.id}/invitations`, tool: "listTeamInvitations", args: { teamId: teamB.id } },
    teamWrite({ teamId: teamB.id, name: "foreign write" }),
  ]) {
    const reply = await invoke({ transport, token: key.secret, operation });
    expectRejected({ reply, status: 403, code: "FORBIDDEN" });
    expect(JSON.stringify(reply.body)).not.toContain(memberB.email);
    expect(JSON.stringify(reply.body)).not.toContain(invitationB.email);
  }
  expectRejected({ reply: await invoke({ transport, token: key.secret, operation: {
    method: "DELETE", path: `/teams/${teamA.id}/invitations/${invitationB.id}`, tool: "revokeTeamInvitation",
    args: { teamId: teamA.id, invitationId: invitationB.id },
  } }), status: 404, code: "NOT_FOUND" });
  const memberRefusal = await invoke({ transport, token: key.secret, operation: {
    method: "DELETE", path: `/teams/${teamA.id}/members/${memberB.id}`, tool: "removeTeamMember",
    args: { teamId: teamA.id, userId: memberB.id },
  } });
  if (memberRefusal.tool) {
    expect(memberRefusal.tool.isError).toBe(true);
  } else {
    expect(memberRefusal.status).toBeGreaterThanOrEqual(400);
    expect(memberRefusal.status).toBeLessThan(500);
  }
  expect(await teamRecords([teamA.id, teamB.id])).toEqual(before);
});

test.each(TRANSPORTS)(
  "AK-A02 %s billing pagination and by-ID reads stay inside the key's team", async (transport) => {
    const owner = await seedOwner();
    const teamA = await seedTeam(owner.id);
    const teamB = await seedTeam(owner.id);
    const key = await seedKey({ userId: owner.id, teamId: teamA.id, scopes: ["billing:read"] });
    const accountKey = await seedKey({ userId: owner.id, scopes: ["billing:read"] });
    const ledger = createBillingLedger({ repo: createBillingLedgerRepo({ db: createDatabaseClient({ session: env.D1_DB.withSession("first-primary") }) }) });
    const operations: UsageOperation[] = [];
    for (const teamId of [teamA.id, teamA.id, teamB.id, teamB.id]) {
      const reserved = await ledger.reserve({ target: { workspaceId: teamId }, actor: { kind: "user", id: owner.id },
        reason: "machine_scope_fixture", correlationId: crypto.randomUUID(), requestKey: crypto.randomUUID(),
        meter: METER, businessOperation: "machine_scope_fixture", upperBound: 0, charges: [] });
      if (!reserved.ok) {
        throw new Error(`scenario_reservation_failed:${reserved.code}`);
      }
      operations.push(reserved.value);
    }
    const beforeA = await ledger.listOperations({ target: { workspaceId: teamA.id } });
    const beforeB = await ledger.listOperations({ target: { workspaceId: teamB.id } });
    function listOperation({ teamId, cursor }: { teamId: string; cursor?: string }): MachineOperation {
      return {
        method: "GET", path: `/teams/${teamId}/billing/usage?${new URLSearchParams({ limit: "1", ...(cursor ? { cursor } : {}) })}`,
        tool: "listBillingUsage", args: { teamId, limit: 1, ...(cursor ? { cursor } : {}) },
      };
    }
    const first = await invoke({ transport, token: key.secret, operation: listOperation({ teamId: teamA.id }) });
    expectSuccess(first);
    const page = billingUsagePageSchema.parse(first.body);
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeTruthy();
    const next = await invoke({ transport, token: key.secret, operation: listOperation({ teamId: teamA.id, cursor: page.nextCursor! }) });
    expectSuccess(next);
    const lastPage = billingUsagePageSchema.parse(next.body);
    expect(lastPage.nextCursor).toBeNull();
    expect(new Set([...page.items, ...lastPage.items].map((item) => item.operationId)))
      .toEqual(new Set(operations.slice(0, 2).map((operation) => operation.operationId)));
    expectRejected({ reply: await invoke({ transport, token: key.secret, operation: listOperation({ teamId: teamB.id, cursor: page.nextCursor! }) }), status: 403, code: "FORBIDDEN" });
    const other = await invoke({ transport, token: accountKey.secret, operation: listOperation({ teamId: teamB.id }) });
    expectSuccess(other);
    const otherPage = billingUsagePageSchema.parse(other.body);
    expect(otherPage.nextCursor).toBeTruthy();
    const forged = await invoke({ transport, token: key.secret, operation: listOperation({ teamId: teamA.id, cursor: otherPage.nextCursor! }) });
    expectRejected({ reply: forged, status: 400, code: "BAD_REQUEST" });
    for (const operation of operations.slice(2)) {
      expect(JSON.stringify(forged.body)).not.toContain(operation.operationId);
    }
    const foreign = operations[2];
    const hidden = await invoke({ transport, token: key.secret, operation: {
      method: "GET", path: `/teams/${teamA.id}/billing/usage/${foreign.operationId}`, tool: "getBillingUsageOperation",
      args: { teamId: teamA.id, operationId: foreign.operationId },
    } });
    expectSuccess(hidden);
    expect(hidden.body).toBeNull();
    expectRejected({ reply: await invoke({ transport, token: key.secret, operation: {
      method: "GET", path: `/teams/${teamB.id}/billing/usage/${foreign.operationId}`, tool: "getBillingUsageOperation",
      args: { teamId: teamB.id, operationId: foreign.operationId },
    } }), status: 403, code: "FORBIDDEN" });
    expect(await ledger.listOperations({ target: { workspaceId: teamA.id } })).toEqual(beforeA);
    expect(await ledger.listOperations({ target: { workspaceId: teamB.id } })).toEqual(beforeB);
  },
);

test.skipIf(isBillingEnabled()).each(TRANSPORTS)("AK-A02 %s disabled billing still refuses another team's history", async (transport) => {
  const owner = await seedOwner();
  const teamA = await seedTeam(owner.id);
  const teamB = await seedTeam(owner.id);
  const key = await seedKey({ userId: owner.id, teamId: teamA.id, scopes: ["billing:read"] });
  expectRejected({ reply: await invoke({ transport, token: key.secret, operation: {
    method: "GET", path: `/teams/${teamB.id}/billing/usage?limit=1`, tool: "listBillingUsage", args: { teamId: teamB.id, limit: 1 },
  } }), status: 403, code: "FORBIDDEN" });
});

test.each(TRANSPORTS)(
  "AK-F03 %s real OAuth grant lists/revokes keys while disabled, refuses create/update and retains business access", async (transport) => {
    const owner = await seedOwner();
    const retained = await seedKey({ userId: owner.id, scopes: ["teams:read"] });
    const revoked = await seedKey({ userId: owner.id, scopes: ["teams:read"] });
    expectSuccess(await invoke({ transport: "REST", token: retained.secret, operation: credentialOperation() }));
    const token = await authorizeOAuth(owner.id);
    expectSuccess(await invoke({ transport, token, operation: credentialOperation() }));
    await setKeyFeature(false);
    const before = await db.query.apiKeyTable.findFirst({ where: { id: retained.id } });
    const eventsBefore = await db.query.apiKeyEventTable.findMany({ where: { userId: owner.id } });
    const list = { method: "GET", path: "/api-keys", tool: "listApiKeys" };
    const listed = await invoke({ transport, token, operation: list });
    expectSuccess(listed);
    expect(listed.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: retained.id }), expect.objectContaining({ id: revoked.id })]));
    expectRejected({ reply: await invoke({ transport, token, operation: {
      method: "POST", path: "/api-keys", tool: "createApiKey",
      body: { name: "disabled creation", scopes: ["teams:read"] }, args: { name: "disabled creation", scopes: ["teams:read"] },
    } }), status: 409, code: "PRECONDITION_FAILED" });
    expectRejected({ reply: await invoke({ transport, token, operation: {
      method: "PATCH", path: `/api-keys/${retained.id}`, tool: "updateApiKey",
      body: { scopes: ["teams:write"] }, args: { keyId: retained.id, scopes: ["teams:write"] },
    } }), status: 409, code: "PRECONDITION_FAILED" });
    expect(await db.query.apiKeyTable.findFirst({ where: { id: retained.id } })).toEqual(before);
    expect(await db.query.apiKeyTable.findMany({ where: { userId: owner.id } })).toHaveLength(2);
    expect(await db.query.apiKeyEventTable.findMany({ where: { userId: owner.id } })).toEqual(eventsBefore);
    expectSuccess(await invoke({ transport, token, operation: { method: "GET", path: "/teams", tool: "listTeams" } }));
    expectSuccess(await invoke({ transport, token, operation: {
      method: "DELETE", path: `/api-keys/${revoked.id}`, tool: "revokeApiKey", args: { keyId: revoked.id },
    } }));
    const after = await invoke({ transport, token, operation: list });
    expectSuccess(after);
    expect(after.body).toEqual([expect.objectContaining({ id: retained.id })]);
    expect(await db.query.apiKeyEventTable.findMany({ where: { keyId: revoked.id, event: "revoked" } })).toHaveLength(1);
    expect(await db.query.apiKeyTable.findFirst({ where: { id: retained.id } })).toEqual(before);
  },
);

function credentialOperation(): MachineOperation {
  return { method: "GET", path: "/credential", tool: "getCredential" };
}

function teamWrite({ teamId, name }: { teamId: string; name: string }): MachineOperation {
  return { method: "PATCH", path: `/teams/${teamId}`, tool: "updateTeam", args: { teamId, name }, body: { name } };
}

function machineRequest({ transport, token, operation }: MachineCall): Request {
  return new Request(`${ORIGIN}${transport === "REST" ? API_V1_BASE_PATH + operation.path : MCP_PATH}`, {
    method: transport === "REST" ? operation.method : "POST",
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      "content-type": "application/json", accept: "application/json, text/event-stream",
    },
    body: transport === "MCP"
      ? JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: operation.tool, arguments: operation.args ?? {} } })
      : operation.body === undefined ? undefined : JSON.stringify(operation.body),
  });
}

async function invoke(call: MachineCall): Promise<MachineReply> {
  const response = await worker.fetch(machineRequest(call), env, createExecutionContext());
  return await decodeReply({ transport: call.transport, response });
}

async function decodeReply({ transport, response }: { transport: TransportName; response: Response }): Promise<MachineReply> {
  if (transport === "REST" || response.status !== 200) {
    return { transport, status: response.status, body: await response.json() };
  }
  const text = await response.text();
  const payload = text.split("\n").find((line) => line.startsWith("data: "))?.slice(6) ?? text;
  const message = JSON.parse(payload) as JsonRpcReply;
  if (message.error) {
    return { transport, status: response.status, body: message.error, rpcError: message.error };
  }
  const tool = message.result;
  expect(tool).toBeDefined();
  const body: unknown = tool!.isError ? tool : tool!.structuredContent ?? JSON.parse(tool!.content[0].text);
  return { transport, status: response.status, body, tool };
}

function expectSuccess(reply: MachineReply): void {
  expect(reply.status).toBe(200);
  expect(reply.rpcError).toBeUndefined();
  expect(reply.tool?.isError).toBeFalsy();
}

function expectRejected({ reply, status, code }: { reply: MachineReply; status: number; code: string }): void {
  expect(reply.rpcError).toBeUndefined();
  if (reply.tool) {
    expect(reply.tool.isError).toBe(true);
    expect(JSON.stringify(reply.tool.content)).toContain(`${code} (HTTP ${status})`);
  } else {
    expect(reply.status).toBe(status);
    if (reply.body && typeof reply.body === "object" && "error" in reply.body) {
      expect(reply.body).toMatchObject({ error: status === 503 ? "temporarily_unavailable" : "invalid_token" });
    } else {
      expect(reply.body).toMatchObject({ code });
    }
  }
}

function expectScopeRefusal({ reply, tool }: { reply: MachineReply; tool: string }): void {
  if (reply.transport === "MCP") {
    // Fresh stateless requests omit tools outside the current scopes; retained callbacks still reach the REST guard.
    expect(reply.status).toBe(200);
    expect(reply.tool).toBeUndefined();
    expect(reply.rpcError).toEqual({ code: -32602, message: `Tool ${tool} not found` });
    return;
  }
  expectRejected({ reply, status: 403, code: "FORBIDDEN" });
}

async function seedOwner() {
  const [owner] = await db.insert(userTable).values({ email: `machine-${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() }).returning();
  return owner;
}

async function seedTeam(userId: string) {
  const [team] = await db.insert(teamTable).values({ name: "machine team", slug: `machine-${crypto.randomUUID()}` }).returning();
  await db.insert(teamMembershipTable).values({ teamId: team.id, userId, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
  return team;
}

async function seedKey({ userId, scopes, teamId }: { userId: string; scopes: ApiScope[]; teamId?: string }) {
  const generated = await generateApiKey();
  const [key] = await db.insert(apiKeyTable).values({ userId, teamId, scopes, name: "machine key",
    keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4 }).returning();
  return { id: key.id, secret: generated.secret };
}

async function seedInvitation({ teamId, userId }: { teamId: string; userId: string }) {
  const [invitation] = await db.insert(teamInvitationTable).values({ teamId, invitedBy: userId,
    email: `invite-${crypto.randomUUID()}@example.com`, roleId: SYSTEM_ROLES_ENUM.MEMBER,
    isSystemRole: 1, token: crypto.randomUUID(), expiresAt: new Date(Date.now() + 86_400_000) }).returning();
  return invitation;
}

async function teamRecords(teamIds: string[]) {
  const [teams, memberships, invitations] = await Promise.all([
    db.query.teamTable.findMany({ where: { id: { in: teamIds } }, orderBy: { id: "asc" } }),
    db.query.teamMembershipTable.findMany({ where: { teamId: { in: teamIds } }, orderBy: { id: "asc" } }),
    db.query.teamInvitationTable.findMany({ where: { teamId: { in: teamIds } }, orderBy: { id: "asc" } }),
  ]);
  return { teams, memberships, invitations };
}

async function setKeyFeature(enabled: boolean): Promise<void> {
  await db.insert(featureOverrideTable).values({ key: "apiKeys", overrideValue: enabled, revision: 1,
    updatedAt: new Date().toISOString(), updatedByUserId: "machine-scenario" })
    .onConflictDoUpdate({ target: featureOverrideTable.key, set: { overrideValue: enabled } });
}

async function authorizeOAuth(userId: string): Promise<string> {
  const client = await createOAuthProviderHelpers({ bindings: env, options: oauthCoreOptions }).createClient({ clientName: "Machine scenario", redirectUris: [REDIRECT_URI],
    tokenEndpointAuthMethod: "none", grantTypes: ["authorization_code", "refresh_token"], responseTypes: ["code"] });
  await createOAuthAppRepo({ db: getDB(), now: () => new Date() }).upsertOAuthApp({ clientId: client.clientId, name: client.clientName, redirectUris: client.redirectUris,
    tokenEndpointAuthMethod: "none", registrationSource: "portal" });
  await createOAuthAppRepo({ db: getDB(), now: () => new Date() }).setOAuthAppVerified({ clientId: client.clientId, isVerified: true });
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const challenge = base64Url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const consent = await createApplicationOAuthService().resolveConsentRequest({ authQuery: new URLSearchParams({
    response_type: "code", client_id: client.clientId, redirect_uri: REDIRECT_URI,
    scope: KEY_MANAGEMENT_SCOPES.join(" "), code_challenge: challenge, code_challenge_method: "S256",
  }).toString() });
  expect(consent.grantedScopes).toEqual(expect.arrayContaining(KEY_MANAGEMENT_SCOPES));
  await createApplicationOAuthService().persistApprovedOAuthApp(consent);
  const { redirectTo } = await createOAuthProviderHelpers({ bindings: env, options: oauthCoreOptions }).completeAuthorization({
    request: consent.authRequest, userId, scope: consent.grantedScopes,
    props: { credentialKind: "oauth-grant", userId, clientId: client.clientId },
    metadata: { createdAt: Date.now(), clientNameAtConsent: consent.clientName },
  });
  const code = new URL(redirectTo).searchParams.get("code");
  expect(code).toBeTruthy();
  const exchanged = await worker.fetch(new Request(`${ORIGIN}${OAUTH_TOKEN_PATH}`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code: code!, redirect_uri: REDIRECT_URI,
      client_id: client.clientId, code_verifier: verifier }),
  }), env, createExecutionContext());
  expect(exchanged.status).toBe(200);
  const token = await exchanged.json() as { access_token: string; scope: string };
  expect(token.scope.split(" ")).toEqual(expect.arrayContaining(KEY_MANAGEMENT_SCOPES));
  return token.access_token;
}

function base64Url(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

interface MachineOperation {
  method: string;
  path: string;
  tool: string;
  body?: unknown;
  args?: Record<string, unknown>;
}

type TransportName = typeof TRANSPORTS[number];

interface MachineCall {
  transport: TransportName;
  token: string;
  operation: MachineOperation;
}

interface ToolResult {
  content: { type: string; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

interface JsonRpcReply {
  result?: ToolResult;
  error?: { code: number; message: string };
}

interface MachineReply {
  transport: TransportName;
  status: number;
  body: unknown;
  tool?: ToolResult;
  rpcError?: JsonRpcReply["error"];
}
