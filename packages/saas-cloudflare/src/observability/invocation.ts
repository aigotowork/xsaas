import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import type { InvocationPhase } from "@xsaas/saas-server/runtime/policy/invocation.ts";
import { INVOCATION_ID_HEADER } from "@xsaas/saas-server/runtime/policy/invocation.ts";

const MAX_STACK_LENGTH = 12_000;
const invocation = new AsyncLocalStorage<InvocationDiagnostic>();

/** Scalar diagnostics only: transport/session resources remain in their existing owning scopes. */
export function runWithInvocationDiagnostics<T>(run: () => T): T {
  if (invocation.getStore()) {
    return run();
  }
  return invocation.run({ requestId: createRandomId(), phase: "dispatch", since: performance.now(), elapsed: {}, faultLogged: false }, run);
}

export function markInvocationPhase(phase: InvocationPhase): void {
  const state = invocation.getStore();
  if (!state) {
    return;
  }
  const now = performance.now();
  state.elapsed[state.phase] = (state.elapsed[state.phase] ?? 0) + now - state.since;
  state.phase = phase;
  state.since = now;
}

/** Values must come from canonical declarations, never a path, parameter or header. */
export function identifyInvocation(input: { operationId?: string; domain?: string }): void {
  const state = invocation.getStore();
  if (state) {
    Object.assign(state, input);
  }
}

export function currentInvocationDiagnostic(): { requestId: string; phase: InvocationPhase } | undefined {
  const state = invocation.getStore();
  return state ? { requestId: state.requestId, phase: state.phase } : undefined;
}

/** Fixed Server-Timing tokens expose completed handler work on successful calls without per-stage logs. */
export function invocationServerTiming(): string | undefined {
  const state = invocation.getStore();
  if (!state) {
    return undefined;
  }
  const elapsed = { ...state.elapsed, [state.phase]: (state.elapsed[state.phase] ?? 0) + performance.now() - state.since };
  return Object.entries(elapsed).map(([phase, duration]) => `app_${phase};dur=${duration.toFixed(1)}`).join(", ");
}

/** Called only for API responses, after cache storage; pages/assets keep their native response identity. */
export function stampInvocationResponse(response: Response): Response {
  const diagnostic = currentInvocationDiagnostic();
  if (!diagnostic) {
    return response;
  }
  const timing = invocationServerTiming();
  try {
    response.headers.set(INVOCATION_ID_HEADER, diagnostic.requestId);
    if (timing) {
      response.headers.set("server-timing", timing);
    }
    return response;
  } catch {
    const headers = new Headers(response.headers);
    headers.set(INVOCATION_ID_HEADER, diagnostic.requestId);
    if (timing) {
      headers.set("server-timing", timing);
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
}

/** Call only after output-validation normalization, at the boundary that owns the failure. */
export function reportInvocationFault({ error, requestId }: { error: unknown; requestId?: string }): void {
  const state = invocation.getStore();
  if (state?.faultLogged || (error instanceof Error && error.name === "AbortError")) {
    return;
  }
  if (state) {
    state.faultLogged = true;
  }
  const elapsed = state ? { ...state.elapsed, [state.phase]: (state.elapsed[state.phase] ?? 0) + performance.now() - state.since } : undefined;
  const stack = error instanceof Error ? error.stack?.split("\n").slice(1).filter((line) => /^\s+at\b/.test(line)).join("\n")
    .replace(/https?:\/\/[^\s)]+/g, (location) => {
      const position = location.match(/:\d+:\d+$/)?.[0] ?? "";
      const pathname = location.replace(/^https?:\/\/[^/]+/, "").split(/[?#]/)[0];
      return /:\d+:\d+$/.test(pathname) ? pathname : pathname + position;
    })
    .slice(0, MAX_STACK_LENGTH) : undefined;
  // Never serialize Error properties/causes: provider metadata and validation results can contain secrets.
  console.error("app.invocation.fault", JSON.stringify({
    requestId: state?.requestId ?? requestId,
    phase: state?.phase ?? "dispatch",
    operationId: state?.operationId,
    domain: state?.domain,
    elapsedMs: elapsed,
    name: error instanceof Error ? error.name : "UnknownError",
    stack,
  }));
}

interface InvocationDiagnostic {
  requestId: string;
  phase: InvocationPhase;
  since: number;
  elapsed: Partial<Record<InvocationPhase, number>>;
  operationId?: string;
  domain?: string;
  faultLogged: boolean;
}
