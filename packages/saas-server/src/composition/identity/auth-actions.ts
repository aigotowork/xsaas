/** @aiPurpose Adapt native auth request and response effects to the trusted invocation transport. */
import "server-only";
import { readRequestTransportHeaders, applyRequestTransportHeaders } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
/** Mutable Action cookies include native mutations earlier in this request. */
export async function getAuthRequestHeaders(): Promise<Headers> {
  return readRequestTransportHeaders();
}
export async function applyAuthResponseCookies(responseHeaders: Headers): Promise<void> {
  await applyRequestTransportHeaders(responseHeaders);
}
