/** @aiPurpose Carry trusted request and response capabilities through one HTTP invocation. */
import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestTransport {
  getRequestHeaders(): Promise<Headers>;
  applyResponseHeaders(headers: Headers): Promise<void>;
}

const requestTransport = new AsyncLocalStorage<RequestTransport>();

/** @aiPurpose Adapt existing service effects to HTTP without ambient framework request APIs. @aiUsage Supply the current admitted transport callbacks; header mutations and identity never escape this invocation. */
export function runWithRequestTransport<T>({ getRequestHeaders, applyResponseHeaders, run }: RequestTransport & { run(): T }): T {
  return requestTransport.run({ getRequestHeaders, applyResponseHeaders }, run);
}

/** Report installation only; domain effect selection must be explicit. */
export function hasRequestTransport(): boolean {
  return requestTransport.getStore() !== undefined;
}

/** Read the current invocation's trusted headers, including mutable cookie writes. */
export async function readRequestTransportHeaders(): Promise<Headers> {
  const transport = requestTransport.getStore();
  if (transport) {
    return transport.getRequestHeaders();
  }
  throw new Error("Request transport is not installed for this invocation.");
}

/** @aiPurpose Forward native response headers through the current HTTP or framework adapter. @aiUsage Every Set-Cookie value is kept separate and applied before the command returns. */
export async function applyRequestTransportHeaders(headers: Headers): Promise<void> {
  const transport = requestTransport.getStore();
  if (transport) {
    await transport.applyResponseHeaders(headers);
    return;
  }
  throw new Error("Request transport is not installed for this invocation.");
}
