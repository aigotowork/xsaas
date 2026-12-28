import path from "node:path";
import { describe, expect, test } from "vitest";
import { browserBindingSources } from "./browser-bindings.mjs";

const generatedRoot = path.resolve("fixture/generated");
const selector = (meta) => meta.serverAction !== false || meta.sessionAuth !== undefined || meta.browserHttp === true;

describe("selected native cookie RPC projection", () => {
  test("includes explicit reads, omits disabled/machine-only operations and preserves group wrapper names", () => {
    const domain = binding({ changeName: operation({ id: "changeName", serverAction: "account" }), readMe: operation({ id: "readMe", serverAction: false, sessionAuth: "verified" }), machine: operation({ id: "machine", serverAction: false }) });
    const disabled = { ...binding({ forbidden: operation({ id: "forbidden", serverAction: "account" }) }), enabled: false };
    const result = browserBindingSources({ surfaces: [{ surface: "public", domains: { account: domain, disabled } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector });
    expect(result.operationIds).toEqual(["changeName", "readMe"]);
    const contract = result.sources.get(path.join(generatedRoot, "browser/contract.ts"));
    expect(contract).toContain('changeName: contract0["changeName"]');
    expect(contract).toContain('readMe: contract0["readMe"]');
    expect(contract).not.toContain("machine");
    expect(contract).not.toContain("forbidden");
    const group = result.sources.get(path.join(generatedRoot, "browser/account.ts"));
    expect(group).toContain("export const changeNameAction");
    expect(group).not.toContain("readMeAction");
    expect(group).not.toContain("use server");
    expect(group).not.toContain("runtime/http");
    const routes = result.sources.get(path.join(generatedRoot, "http/browser-rpc-routes.ts"));
    expect(routes).toContain('await import("@xsaas/saas-server/runtime/http/routes/fixture.ts")');
    expect(routes).toContain('providers["public:account"]');
    expect(routes).toContain("${BROWSER_RPC_BASE_PATH}/readMe");
  });

  test("rejects cross-surface duplicate identifiers and missing pure contract ownership", () => {
    const duplicate = binding({ read: operation({ id: "read", serverAction: "account" }) });
    expect(() => browserBindingSources({ surfaces: [{ surface: "public", domains: { first: duplicate, second: duplicate } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector })).toThrow("duplicate browser operationId");
    const invalid = { ...duplicate, contractSource: undefined };
    expect(() => browserBindingSources({ surfaces: [{ surface: "browser", domains: { invalid } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector })).toThrow("pure contractSource");
  });

  test("opting out of envelope wrappers retains native clients, ingress, providers and framework Action selection", () => {
    const wrapped = operation({ id: "saveArticle", auth: "verified", serverAction: "library" });
    const raw = operation({ id: "readArticles", auth: "admin", serverAction: "library", browserAction: false });
    const rawOnly = operation({ id: "readAudit", auth: "admin", serverAction: "audit", browserAction: false });
    const domain = binding({ wrapped, raw, rawOnly });
    const before = structuredClone(domain);
    const result = browserBindingSources({ surfaces: [{ surface: "browser", domains: { library: domain } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector });

    expect(result.operationIds).toEqual(["saveArticle", "readArticles", "readAudit"]);
    expect(result.ingress).toEqual(["saveArticle", "readArticles", "readAudit"].map((operationId) => ({ operationId, domain: "browser:library" })));
    expect(result.domains["browser:library"]).toBe(domain);
    expect(result.sources.get(path.join(generatedRoot, "browser/contract.ts"))).toContain('readArticles: contract0["raw"]');
    expect(result.sources.get(path.join(generatedRoot, "browser/client.ts"))).toContain("createBrowserRpcClient({ contract: browserActionContract })");
    expect(result.sources.get(path.join(generatedRoot, "http/browser-rpc-routes.ts"))).toContain("${BROWSER_RPC_BASE_PATH}/readAudit");
    const wrappers = result.sources.get(path.join(generatedRoot, "browser/library.ts"));
    expect(wrappers).toContain("export const saveArticleAction");
    expect(wrappers).not.toContain("readArticlesAction");
    expect(result.sources.has(path.join(generatedRoot, "browser/audit.ts"))).toBe(false);
    expect(domain).toEqual(before);
    expect(raw["~orpc"].meta).toMatchObject({ auth: "admin", serverAction: "library", browserAction: false });
  });

  test.each([true, "library", null])("refuses unsupported browserAction metadata %s", (browserAction) => {
    const domain = binding({ read: operation({ id: "readArticles", serverAction: "library", browserAction }) });
    expect(() => browserBindingSources({ surfaces: [{ surface: "browser", domains: { library: domain } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector })).toThrow("browserAction must be false or omitted");
  });

  test("preserves the complete ordered projection across surfaces, shared binding entries and HTTP-only reads", () => {
    const library = binding({ rename: operation({ id: "renameArticle", serverAction: "zeta" }), read: operation({ id: "readArticles", serverAction: false, browserHttp: true }) });
    const logs = {
      ...binding({ audit: operation({ id: "readAudit", serverAction: "alpha" }), refresh: operation({ id: "refreshArticles", serverAction: "zeta" }) }),
      module: "@xsaas/saas-server/runtime/http/routes/logs.ts", router: "logsRouter",
    };
    const result = browserBindingSources({ surfaces: [{ surface: "public", domains: { library } }, { surface: "admin", domains: { logs } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector });
    expect(Object.keys(result.domains)).toEqual(["public:library", "admin:logs"]);
    expect(result.domains["public:library"]).toBe(library);
    expect(result.domains["admin:logs"]).toBe(logs);
    expect(result.operationIds).toEqual(["renameArticle", "readArticles", "readAudit", "refreshArticles"]);
    const expected = [
      ["browser/contract.ts", [
        "generated",
        'import { fixtureContract as contract0 } from "@xsaas/saas-server/contracts/fixture.ts";',
        'import { fixtureContract as contract1 } from "@xsaas/saas-server/contracts/fixture.ts";',
        "",
        "export const browserActionContract = {",
        '  renameArticle: contract0["rename"],',
        '  readArticles: contract0["read"],',
        '  readAudit: contract1["audit"],',
        '  refreshArticles: contract1["refresh"],',
        "};", "",
      ]],
      ["browser/client.ts", [
        "generated",
        'import { createBrowserRpcClient } from "@xsaas/saas-client/runtime/browser-http-client.ts";',
        'import { browserActionContract } from "./contract.ts";',
        "",
        "export const browserActionClient = createBrowserRpcClient({ contract: browserActionContract });", "",
      ]],
      ["browser/zeta.ts", [
        "generated",
        'import { createBrowserHttpAction } from "@xsaas/saas-client/runtime/browser-http-client.ts";',
        'import { browserActionClient } from "./client.ts";', "",
        "export const renameArticleAction = createBrowserHttpAction({ call: browserActionClient.renameArticle });",
        "export const refreshArticlesAction = createBrowserHttpAction({ call: browserActionClient.refreshArticles });", "",
      ]],
      ["browser/alpha.ts", [
        "generated",
        'import { createBrowserHttpAction } from "@xsaas/saas-client/runtime/browser-http-client.ts";',
        'import { browserActionClient } from "./client.ts";', "",
        "export const readAuditAction = createBrowserHttpAction({ call: browserActionClient.readAudit });", "",
      ]],
      ["http/browser-rpc-routes.ts", [
        'import "server-only";', "", "generated",
        'import type { InferRouterInitialContext } from "@orpc/server";',
        'import { Hono, type Context } from "hono";',
        'import { createBrowserRpcRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/browser-rpc-routes.ts";',
        'import type { createBrowserHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/browser-operation.ts";',
        'import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";',
        'import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";',
        'import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";',
        'import { lazyValue } from "@xsaas/saas-server/runtime/utils/lazy-value.ts";',
        'import { dispatchContract } from "@xsaas/saas-server/runtime/http/runtime/contracts/lazy-dispatch.ts";',
        'import { invocationDiagnostics } from "@xsaas/saas-server/runtime/http/middleware/invocation.ts";',
        'import { problemJsonErrorHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";',
        'import type { fixtureRouter } from "@xsaas/saas-server/runtime/http/routes/fixture.ts";',
        'import type { logsRouter } from "@xsaas/saas-server/runtime/http/routes/logs.ts";', "",
        "export interface BrowserRpcContextProviders {",
        '  "public:library": (input: { operation: OperationContext }) => Omit<InferRouterInitialContext<typeof fixtureRouter>, "operation"> | Promise<Omit<InferRouterInitialContext<typeof fixtureRouter>, "operation">>;',
        '  "admin:logs": (input: { operation: OperationContext }) => Omit<InferRouterInitialContext<typeof logsRouter>, "operation"> | Promise<Omit<InferRouterInitialContext<typeof logsRouter>, "operation">>;',
        "}", "",
        "export function createBrowserRpcContractRoutes({ guard, providers }: { guard: ReturnType<typeof createBrowserHttpOperation>; providers: BrowserRpcContextProviders }) {",
        "  const app = new Hono<ApiEnv>();",
        '  app.use("*", invocationDiagnostics);',
        '  app.onError(problemJsonErrorHandler);',
        "  const load0 = lazyValue(async () => {",
        '    const { fixtureRouter } = await import("@xsaas/saas-server/runtime/http/routes/fixture.ts");',
        '    return createBrowserRpcRoutes({ router: fixtureRouter, basePath: BROWSER_RPC_BASE_PATH, guard, createContext: (c) => providers["public:library"]({ operation: c.get("operationContext") }) });',
        "  });",
        '  app.post(`${BROWSER_RPC_BASE_PATH}/renameArticle`, (c: Context<ApiEnv>) => dispatchContract({ c, load: load0, domain: "public:library", operationId: "renameArticle" }));',
        '  app.post(`${BROWSER_RPC_BASE_PATH}/readArticles`, (c: Context<ApiEnv>) => dispatchContract({ c, load: load0, domain: "public:library", operationId: "readArticles" }));',
        "  const load1 = lazyValue(async () => {",
        '    const { logsRouter } = await import("@xsaas/saas-server/runtime/http/routes/logs.ts");',
        '    return createBrowserRpcRoutes({ router: logsRouter, basePath: BROWSER_RPC_BASE_PATH, guard, createContext: (c) => providers["admin:logs"]({ operation: c.get("operationContext") }) });',
        "  });",
        '  app.post(`${BROWSER_RPC_BASE_PATH}/readAudit`, (c: Context<ApiEnv>) => dispatchContract({ c, load: load1, domain: "admin:logs", operationId: "readAudit" }));',
        '  app.post(`${BROWSER_RPC_BASE_PATH}/refreshArticles`, (c: Context<ApiEnv>) => dispatchContract({ c, load: load1, domain: "admin:logs", operationId: "refreshArticles" }));',
        "  return app;", "}", "",
      ]],
    ];
    expect([...result.sources]).toEqual(expected.map(([file, lines]) => [path.join(generatedRoot, file), lines.join("\n")]));
  });

  test("skips disabled contracts before reads and ineligible domains before pure-source validation", () => {
    const disabled = {
      enabled: false,
      get contract() {
        throw new Error("disabled contract must not be read");
      },
    };
    const machineOnly = { contract: { machine: operation({ id: "machine", serverAction: false }) } };
    const empty = { contract: {} };
    const result = browserBindingSources({ surfaces: [{ surface: "public", domains: { disabled, machineOnly, empty } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector });
    expect(result.domains).toEqual({});
    expect(result.operationIds).toEqual([]);
    expect([...result.sources.keys()]).toEqual(["browser/contract.ts", "browser/client.ts", "http/browser-rpc-routes.ts"].map((file) => path.join(generatedRoot, file)));
  });

  test.each(["", "invalid-id", "0leading"])("refuses invalid operation identifier %s", (id) => {
    const invalid = binding({ read: operation({ id, serverAction: "account" }) });
    expect(() => browserBindingSources({ surfaces: [{ surface: "public", domains: { invalid } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector })).toThrow(`Missing or duplicate browser operationId: ${id}`);
  });

  test("refuses identifiers duplicated between surfaces", () => {
    const duplicate = binding({ read: operation({ id: "read", serverAction: "account" }) });
    expect(() => browserBindingSources({ surfaces: [{ surface: "public", domains: { account: duplicate } }, { surface: "admin", domains: { staff: duplicate } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector })).toThrow("Missing or duplicate browser operationId: read");
  });

  test.each([
    { module: "outside/contracts.ts", export: "fixtureContract" },
    { module: "@xsaas/saas-server/contracts/fixture.ts", export: "invalid-name" },
  ])("refuses invalid pure contract source $module / $export", (contractSource) => {
    const invalid = { ...binding({ read: operation({ id: "read", serverAction: "account" }) }), contractSource };
    expect(() => browserBindingSources({ surfaces: [{ surface: "public", domains: { invalid } }], generatedRoot, notice: "generated", isBrowserHttpOperation: selector })).toThrow("public/invalid: cookie HTTP requires a pure contractSource.");
  });
});

function operation({ id, ...meta }) {
  return { "~orpc": { route: { operationId: id }, meta } };
}

function binding(contract) {
  return { contract, module: "@xsaas/saas-server/runtime/http/routes/fixture.ts", router: "fixtureRouter", contractSource: { module: "@xsaas/saas-server/contracts/fixture.ts", export: "fixtureContract" }, contextProviders: {} };
}
