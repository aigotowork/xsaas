/** @aiPurpose Own identity and database reads across one readonly Worker page invocation. */
import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

const requestReads = new AsyncLocalStorage<Map<symbol, unknown> | undefined>();

/** Detached Vinext probes retain this outer scope; mutation invocations mask inherited reads. */
export function runWithRequestReadScope<T>({ method, run }: { method: string; run: () => T }): T {
  return requestReads.run(method === "GET" || method === "HEAD" ? new Map() : undefined, run);
}

export function hasRequestReadScope(): boolean {
  return requestReads.getStore() !== undefined;
}

/** No scope means no memoization, including Actions that read identity again after a write. */
export function readInRequestScope<T>({ key, read }: { key: symbol; read: () => T }): T {
  const reads = requestReads.getStore();
  if (!reads) {
    return read();
  }
  if (!reads.has(key)) {
    reads.set(key, read());
  }
  return reads.get(key) as T;
}
