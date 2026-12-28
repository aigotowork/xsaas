/** @aiPurpose Consume private HTTP contracts without importing server implementations into the browser. */
import { createORPCClient, ORPCError } from "@orpc/client";
import type { Client, ClientContext, ClientRest } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { AnyContractRouter, ContractRouterClient } from "@orpc/contract";
import { ResponseValidationPlugin } from "@orpc/contract/plugins";
import { OpenAPILink } from "@orpc/openapi-client/fetch";

import { browserHttpContract } from "@xsaas/app/generated/browser/http-contract.ts";
import { DEFAULT_LOCALE, LOCALE_HEADER_NAME } from "@xsaas/app/config/i18n/config.ts";
import { splitLocalePrefix } from "@xsaas/i18n/locale-prefix.ts";
import { loadMessageNamespaces, type MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import type { ActionErrorMessageKey } from "@xsaas/saas-server/contracts/action-error.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { browserErrorDataSchema, browserProblemSchema, type BrowserActionError, type BrowserValidationErrors, type BrowserValidationIssue } from "@xsaas/saas-server/contracts/browser-error.ts";
import { invocationDiagnosticSchema, INVOCATION_ID_HEADER } from "@xsaas/saas-server/contracts/invocation-diagnostic.ts";
import { reportBrowserFault } from "./browser-diagnostics";

const link = new OpenAPILink(browserHttpContract, {
  url: () => globalThis.location.origin,
  plugins: [new ResponseValidationPlugin(browserHttpContract)],
  fetch: fetchBrowserOperation,
});

/** @aiPurpose Provide native typed calls for the selected private browser HTTP operations. @aiUsage Call from browser effects and event handlers; pass an AbortSignal in call options when needed. */
export const browserHttpClient: ContractRouterClient<typeof browserHttpContract> = createORPCClient(link);

/** @aiPurpose Create a pure browser client for an application's selected cookie HTTP contracts.
 * @aiUsage Pass generated browserActionContract; use the same basePath as its server mount. */
export function createBrowserRpcClient<Contract extends AnyContractRouter>({ contract, basePath = BROWSER_RPC_BASE_PATH }: {
  contract: Contract;
  basePath?: string;
}): ContractRouterClient<Contract> {
  const rpcLink = new RPCLink({
    ...browserRpcSerialization,
    url: () => new URL(basePath, globalThis.location.origin),
    method: "POST",
    headers: () => ({ [LOCALE_HEADER_NAME]: splitLocalePrefix(globalThis.location.pathname).locale }),
    plugins: [new ResponseValidationPlugin(contract)],
    fetch: fetchBrowserOperation,
  });
  return createORPCClient(rpcLink);
}

/** @aiPurpose Keep existing typed Action consumers on pure HTTP during SPA migration.
 * @aiUsage Generate one wrapper from each native client call; preserve undefined success and business refusal payloads. */
export function createBrowserHttpAction<Context extends ClientContext, Input, Output, Error>({ call }: {
  call: Client<Context, Input, Output, Error>;
}): (...args: ClientRest<Context, Input>) => Promise<BrowserActionResult<Output, Input>> {
  return async (...args) => {
    const signal = args[1]?.signal;
    signal?.throwIfAborted();
    try {
      const data = await call(...args);
      signal?.throwIfAborted();
      return { data };
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof DOMException && error.name === "AbortError") {
        throw error;
      }
      if (error instanceof ORPCError) {
        if (error.code === "INTERNAL_SERVER_ERROR") {
          reportBrowserFault({ error, source: "action" });
        }
        const result = await projectBrowserOrpcError<Input>({ error });
        signal?.throwIfAborted();
        return result;
      }
      reportBrowserFault({ error, source: "action" });
      return { serverError: { code: "SERVICE_UNAVAILABLE", message: "" } };
    }
  };
}

export interface BrowserActionResult<Data, Input = unknown> {
  data?: Data;
  serverError?: BrowserActionError;
  validationErrors?: BrowserValidationErrors<Input>;
}

async function projectBrowserOrpcError<Input>({ error }: { error: ORPCError<string, unknown> }): Promise<BrowserActionResult<never, Input>> {
  const parsed = browserErrorDataSchema.safeParse(error.data);
  const reason = parsed.success ? await readBrowserActionReason(parsed.data.reason) : undefined;
  const issues = parsed.success ? parsed.data.validationIssues : undefined;
  const diagnostic = invocationDiagnosticSchema.safeParse(error.data);
  return {
    serverError: { code: error.code, message: error.message, ...(reason ? { reason } : {}), ...(diagnostic.success ? diagnostic.data : {}) },
    ...(issues ? { validationErrors: formatBrowserValidationErrors<Input>(issues) } : {}),
  };
}

async function fetchBrowserOperation(request: Request, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(request, { ...init, cache: "no-store", credentials: "same-origin" });
  } catch (error) {
    request.signal.throwIfAborted();
    init?.signal?.throwIfAborted();
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    const failure = new ORPCError("NETWORK_ERROR", { status: 503, message: "", data: { diagnosticReported: true } });
    reportBrowserFault({ error: failure, source: "transport" });
    throw failure;
  }
  if (response.ok || !response.headers.get("content-type")?.includes("application/problem+json")) {
    return response;
  }
  const body: unknown = await response.json().catch(() => undefined);
  request.signal.throwIfAborted();
  init?.signal?.throwIfAborted();
  const problem = browserProblemSchema.safeParse(body);
  const diagnostic = invocationDiagnosticSchema.safeParse({ requestId: response.headers.get(INVOCATION_ID_HEADER) ?? undefined });
  const failure = new ORPCError(problem.success ? problem.data.code : "INTERNAL_SERVER_ERROR", {
    status: response.status,
    message: problem.success ? problem.data.message ?? problem.data.detail : "",
    data: {
      ...(diagnostic.success ? diagnostic.data : {}),
      ...(problem.success ? problem.data : {}),
      diagnosticReported: true,
    },
  });
  if (!problem.success || failure.code === "INTERNAL_SERVER_ERROR") {
    reportBrowserFault({ error: failure, source: "transport" });
  }
  throw failure;
}

async function readBrowserActionReason(reason: string | undefined): Promise<ActionErrorMessageKey | undefined> {
  if (!reason) {
    return undefined;
  }
  try {
    const messages = await loadMessageNamespaces({ locale: DEFAULT_LOCALE, namespaces: [reason] });
    function isCatalogKey(key: string): key is ActionErrorMessageKey {
      let value: MessageTree[string] | undefined = messages;
      for (const segment of key.split(".")) {
        if (typeof value !== "object" || Array.isArray(value) || !Object.hasOwn(value, segment)) {
          return false;
        }
        value = value[segment];
      }
      return typeof value === "string";
    }
    return isCatalogKey(reason) ? reason : undefined;
  } catch {
    // Optional branching metadata must not hide the original localized failure or field feedback.
    return undefined;
  }
}

function formatBrowserValidationErrors<Input>(issues: BrowserValidationIssue[]): BrowserValidationErrors<Input> {
  const root: ValidationErrorTree = {};
  for (const issue of issues) {
    let node = root;
    for (const segment of issue.path) {
      const key = String(segment);
      let child = node[key];
      if (!Object.hasOwn(node, key) || !child || Array.isArray(child)) {
        child = {};
        // Field names are data; an own property prevents __proto__ from touching shared prototypes.
        Object.defineProperty(node, key, { value: child, enumerable: true, writable: true, configurable: true });
      }
      node = child;
    }
    (node._errors ??= []).push(issue.message);
  }
  return root as BrowserValidationErrors<Input>;
}

interface ValidationErrorTree {
  _errors?: string[];
  [key: string]: ValidationErrorTree | string[] | undefined;
}
