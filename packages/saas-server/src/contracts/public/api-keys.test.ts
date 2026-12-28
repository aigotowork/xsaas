import { join } from "node:path";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { adminContract } from "@xsaas/saas-server/contracts/admin/index.ts";
/** @aiPurpose Pin API Key contracts to stable policy and synchronized public machine consumers. */
import { readFileSync } from "node:fs";
import type { OpenAPIV3_1 } from "openapi-types";
import { describe, expect, test, vi } from "vitest";

import { ADMIN_API_BASE_PATH, API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { apiKeyContract } from "@xsaas/saas-server/contracts/public/api-keys.ts";
import { credentialContract } from "@xsaas/saas-server/contracts/public/credential.ts";
import { publicContract } from "@xsaas/saas-server/contracts/public/index.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { deriveMcpTools } from "@xsaas/saas-server/runtime/mcp/derive-tools.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/utils/is-test-mode.ts", () => ({ isTestMode: () => false }));
vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({ checkRateLimit: vi.fn(), resetRateLimit: vi.fn() }));

const { generateApiDocuments } = await import("@xsaas/saas-server/contracts/openapi.ts");
const { public: document, admin } = await generateApiDocuments({ publicContract, adminContract });
const tools = deriveMcpTools({ document });
const contracts = { ...apiKeyContract, ...credentialContract };
const EXPECTED = [
  { operationId: "listApiKeys", method: "GET", path: "/api-keys", scope: "api-keys:read", audience: "account" },
  { operationId: "createApiKey", method: "POST", path: "/api-keys", scope: "api-keys:write", audience: "account" },
  { operationId: "updateApiKey", method: "PATCH", path: "/api-keys/{keyId}", scope: "api-keys:write", audience: "account" },
  { operationId: "revokeApiKey", method: "DELETE", path: "/api-keys/{keyId}", scope: "api-keys:write", audience: "account" },
  { operationId: "getCredential", method: "GET", path: "/credential", scope: null, audience: "any" },
] as const;

describe("public API Key contract", () => {
  test.each(EXPECTED)("$operationId preserves its method, path, scope and audience through MCP", (expected) => {
    const contract = contracts[expected.operationId]["~orpc"];
    const path = `${API_V1_BASE_PATH}${expected.path}`;
    expect(contract.route).toMatchObject({ operationId: expected.operationId, method: expected.method, path });
    expect(contract.meta).toMatchObject({ scope: expected.scope, audience: expected.audience });
    expect(tools.find(({ operationId }) => operationId === expected.operationId)).toMatchObject({
      name: expected.operationId, method: expected.method, path, scope: expected.scope, audience: expected.audience,
    });
  });

  test("feature-off descriptions distinguish admission from authenticated create/update", () => {
    for (const operation of [apiKeyContract.createApiKey, apiKeyContract.updateApiKey]) {
      expect(operation["~orpc"].meta.errorDescriptions?.PRECONDITION_FAILED).toContain("disabled");
      expect(operation["~orpc"].meta.errorDescriptions?.SERVICE_UNAVAILABLE).toContain("could not be read");
    }
    for (const operation of [apiKeyContract.listApiKeys, apiKeyContract.revokeApiKey, credentialContract.getCredential]) {
      expect(operation["~orpc"].meta.errorDescriptions?.PRECONDITION_FAILED).toBeUndefined();
      expect(operation["~orpc"].meta.errorDescriptions?.NOT_AUTHORIZED).toContain("disabled");
    }
  });

  test("the generated document, SDK and CLI retain each native operation and precondition", () => {
    const artifact = JSON.parse(readFileSync(join(resolveApplicationContext().clientsRoot, "sdk/openapi.json"), "utf8")) as OpenAPIV3_1.Document;
    const sdk = readFileSync(join(resolveApplicationContext().clientsRoot, "sdk/src/generated/sdk.gen.ts"), "utf8");
    const cli = readFileSync(join(resolveApplicationContext().clientsRoot, "cli/src/operations.ts"), "utf8");
    for (const expected of EXPECTED) {
      const path = `${API_V1_BASE_PATH}${expected.path}`;
      const method = expected.method.toLowerCase() as OpenAPIV3_1.HttpMethods;
      const operation = document.paths?.[path]?.[method];
      expect(artifact.paths?.[path]?.[method]).toEqual(operation);
      expect(sdk).toContain(`export const ${expected.operationId} =`);
      expect(cli).toContain(`invoke: sdk.${expected.operationId}`);
    }
  });

  test("no internal identifier reaches the public document or derived tools", () => {
    const published = JSON.stringify({ document, tools });
    expect(published).not.toContain(ADMIN_API_BASE_PATH);
    expect(published).not.toContain("admin:");
    expect(JSON.stringify(admin)).not.toContain('"api-keys:write"');
    const oauth = document.components?.securitySchemes?.oauth2 as OpenAPIV3_1.OAuth2SecurityScheme | undefined;
    expect(Object.keys(oauth?.flows.authorizationCode?.scopes ?? {})).toEqual(API_SCOPE_NAMES);
  });

  test("every projected grant has a public operation and read/write grants stay explicit", () => {
    const scopes = new Set(Object.values(publicContract).map((operation) => operation["~orpc"].meta.scope));
    expect(API_SCOPE_NAMES.filter((scope) => !scopes.has(scope))).toEqual([]);
    const inputSchema = apiKeyContract.updateApiKey["~orpc"].inputSchema;
    if (!inputSchema) {
      throw new Error("updateApiKey must declare an input schema.");
    }
    expect(inputSchema.parse({
      params: { keyId: "akey_test" }, body: { scopes: ["teams:write"], teamId: "other", userId: "other" },
    })).toEqual({ params: { keyId: "akey_test" }, body: { scopes: ["teams:write"] } });
  });

  test("only create's output contains a secret and public scope enums reject private names", () => {
    const create = tools.find(({ operationId }) => operationId === "createApiKey");
    expect(create?.outputSchema?.properties).toHaveProperty("secret");
    for (const expected of EXPECTED.filter(({ operationId }) => operationId !== "createApiKey")) {
      const output = tools.find(({ operationId }) => operationId === expected.operationId)?.outputSchema;
      const outputSchema = contracts[expected.operationId]["~orpc"].outputSchema;
      if (!outputSchema) {
        throw new Error(`${expected.operationId} must declare an output schema.`);
      }
      const responseSchema = z.toJSONSchema(outputSchema);
      const serialized = JSON.stringify({ responseSchema, output });
      expect(serialized).not.toContain('"secret"');
      expect(serialized).not.toContain('"keyHash"');
    }
    const update = apiKeyContract.updateApiKey["~orpc"].outputSchema;
    if (!update) {
      throw new Error("updateApiKey must declare an output schema.");
    }
    expect(update.shape.scopes.element.options).toEqual(API_SCOPE_NAMES);
  });
});
