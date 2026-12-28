import path from "node:path";

const IDENTIFIER = /^[a-zA-Z_$][\w$]*$/;

/** Derive the cookie RPC projection from selected native contracts, including read-only operations. */
export function browserBindingSources({ surfaces, generatedRoot, notice, isBrowserHttpOperation }) {
  const { domains, entries } = collectBrowserDomains({ surfaces, isBrowserHttpOperation });
  const imports = [...new Set(entries.map(({ binding }) => binding))];
  const sources = new Map();
  sources.set(path.join(generatedRoot, "browser/contract.ts"), [
    notice,
    ...imports.map((binding, index) => `import { ${binding.contractSource.export} as contract${index} } from ${JSON.stringify(binding.contractSource.module)};`),
    "",
    "export const browserActionContract = {",
    ...entries.map(({ id, key, binding }) => `  ${id}: contract${imports.indexOf(binding)}[${JSON.stringify(key)}],`),
    "};", "",
  ].join("\n"));
  sources.set(path.join(generatedRoot, "browser/client.ts"), [
    notice,
    'import { createBrowserRpcClient } from "@xsaas/saas-client/runtime/browser-http-client.ts";',
    'import { browserActionContract } from "./contract.ts";',
    "",
    "export const browserActionClient = createBrowserRpcClient({ contract: browserActionContract });", "",
  ].join("\n"));
  for (const [group, operations] of browserActionGroups(entries)) {
    sources.set(path.join(generatedRoot, "browser", `${group}.ts`), [
      notice,
      'import { createBrowserHttpAction } from "@xsaas/saas-client/runtime/browser-http-client.ts";',
      'import { browserActionClient } from "./client.ts";', "",
      ...operations.map(({ id }) => `export const ${id}Action = createBrowserHttpAction({ call: browserActionClient.${id} });`), "",
    ].join("\n"));
  }
  sources.set(path.join(generatedRoot, "http/browser-rpc-routes.ts"), [
    'import "server-only";', "", notice,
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
    ...imports.map((binding) => `import type { ${binding.router} } from ${JSON.stringify(binding.module)};`), "",
    "export interface BrowserRpcContextProviders {",
    ...Object.entries(domains).map(([key, binding]) => `  ${JSON.stringify(key)}: (input: { operation: OperationContext }) => Omit<InferRouterInitialContext<typeof ${binding.router}>, "operation"> | Promise<Omit<InferRouterInitialContext<typeof ${binding.router}>, "operation">>;`),
    "}", "",
    "export function createBrowserRpcContractRoutes({ guard, providers }: { guard: ReturnType<typeof createBrowserHttpOperation>; providers: BrowserRpcContextProviders }) {",
    "  const app = new Hono<ApiEnv>();",
    '  app.use("*", invocationDiagnostics);',
    '  app.onError(problemJsonErrorHandler);',
    ...Object.entries(domains).flatMap(([key, binding], index) => [
      `  const load${index} = lazyValue(async () => {`,
      `    const { ${binding.router} } = await import(${JSON.stringify(binding.module)});`,
      `    return createBrowserRpcRoutes({ router: ${binding.router}, basePath: BROWSER_RPC_BASE_PATH, guard, createContext: (c) => providers[${JSON.stringify(key)}]({ operation: c.get("operationContext") }) });`,
      "  });",
      ...entries.filter((entry) => entry.contextKey === key).map(({ id }) => `  app.post(\`\${BROWSER_RPC_BASE_PATH}/${id}\`, (c: Context<ApiEnv>) => dispatchContract({ c, load: load${index}, domain: ${JSON.stringify(key)}, operationId: ${JSON.stringify(id)} }));`),
    ]),
    "  return app;", "}", "",
  ].join("\n"));
  return { sources, domains, operationIds: entries.map(({ id }) => id), ingress: entries.map(({ id, contextKey }) => ({ operationId: id, domain: contextKey })) };
}

/** Retain traversal order and binding identity for contract numbering and lazy providers. */
function collectBrowserDomains({ surfaces, isBrowserHttpOperation }) {
  const domains = {};
  const entries = [];
  const identifiers = new Set();
  for (const { surface, domains: bindings } of surfaces) {
    for (const [domain, binding] of Object.entries(bindings)) {
      collectBrowserDomain({ surface, domain, binding, domains, entries, identifiers, isBrowserHttpOperation });
    }
  }
  return { domains, entries };
}

function collectBrowserDomain({ surface, domain, binding, domains, entries, identifiers, isBrowserHttpOperation }) {
  if (binding.enabled === false) {
    return;
  }
  const operations = Object.entries(binding.contract).filter(([, procedure]) => isBrowserHttpOperation(procedure["~orpc"].meta));
  if (operations.length === 0) {
    return;
  }
  if (!binding.contractSource?.module.startsWith("@xsaas/") || !IDENTIFIER.test(binding.contractSource.export)) {
    throw new Error(`${surface}/${domain}: cookie HTTP requires a pure contractSource.`);
  }
  const contextKey = `${surface}:${domain}`;
  domains[contextKey] = binding;
  for (const [key, procedure] of operations) {
    const id = procedure["~orpc"].route.operationId;
    if (!IDENTIFIER.test(id) || identifiers.has(id)) {
      throw new Error(`Missing or duplicate browser operationId: ${id}`);
    }
    identifiers.add(id);
    entries.push({ id, key, binding, contextKey });
  }
}

function browserActionGroups(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const policy = entry.binding.contract[entry.key]["~orpc"].meta;
    if (policy.browserAction !== undefined && policy.browserAction !== false) {
      throw new Error(`${entry.id}: browserAction must be false or omitted.`);
    }
    const group = policy.serverAction;
    if (typeof group === "string" && policy.browserAction !== false) {
      groups.set(group, [...groups.get(group) ?? [], entry]);
    }
  }
  return groups;
}
