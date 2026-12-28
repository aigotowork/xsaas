/** @aiPurpose Correlate one explicitly expected native refusal without changing browser delivery. */
import type { Request as BrowserRequest } from "playwright";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { browserProblemSchema } from "@xsaas/saas-server/contracts/browser-error.ts";

// Preserve native request reference identity while admitting only the request-owned wire evidence.
type RefusalRequestIdentity = Pick<BrowserRequest, "url" | "method" | "resourceType" | "postDataJSON">;

const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));

export interface RefusalOperation {
  "~orpc": { route: { operationId?: string }; inputSchema?: { safeParse(value: unknown): { success: boolean } } };
}

/** @aiPurpose Admit only a fully correlated native refusal. @aiUsage Create per original interaction; never reuse across another submission or Page. */
export function createAppRefusalObserver({ origin, operation, status, code, reason }: {
  origin: string; operation: RefusalOperation; status: number; code: string; reason: string;
}) {
  const operationId = operation["~orpc"].route.operationId;
  if (!operationId || status < 400 || status >= 500) {
    throw new Error("Expected a canonical operation and explicit client refusal status");
  }
  const url = new URL(`${BROWSER_RPC_BASE_PATH}/${operationId}`, origin).href;
  const requests = new Set<RefusalRequestIdentity>();
  let invalid = false;
  let responseValid = false;
  let verified = false;
  let consoles = 0;

  function request({ identity, mainFrame }: {
    identity: RefusalRequestIdentity; mainFrame: boolean;
  }): void {
    if (identity.url() !== url) {
      return;
    }
    requests.add(identity);
    try {
      const input = codec.deserialize(identity.postDataJSON());
      invalid ||= identity.method() !== "POST" || !mainFrame || identity.resourceType() !== "fetch"
        || operation["~orpc"].inputSchema?.safeParse(input).success !== true;
    } catch {
      invalid = true;
    }
  }

  function response({ identity, actualStatus, contentType, body }: {
    identity: RefusalRequestIdentity; actualStatus: number; contentType: string; body: unknown;
  }): void {
    const parsed = browserProblemSchema.safeParse(body);
    responseValid = requests.has(identity) && actualStatus === status
      && contentType.split(";")[0].trim() === "application/problem+json"
      && parsed.success && parsed.data.code === code && parsed.data.reason === reason;
    invalid ||= !responseValid;
  }

  function verify(): void {
    if (invalid || requests.size !== 1 || !responseValid || consoles > 1) {
      throw new Error(`Expected one canonical ${operationId} refusal (${status}/${code}/${reason})`);
    }
    verified = true;
  }

  return {
    url, request, response, verify,
    failed({ identity }: { identity: RefusalRequestIdentity }) {
      if (requests.has(identity)) {
        invalid = true;
      }
    },
    console({ target, actualStatus, nativeResource }: { target: string; actualStatus: number; nativeResource: boolean }): (() => boolean) | undefined {
      if (target !== url || actualStatus !== status || !nativeResource) {
        return;
      }
      consoles++;
      return () => verified && !invalid && requests.size === 1 && consoles === 1;
    },
  };
}
