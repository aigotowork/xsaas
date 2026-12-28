/** @aiPurpose Normalize native errors without importing optional authentication workflows. */
import "server-only";
import { isAPIError } from "better-auth/api";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

/** Native before hooks can throw APIError even when asResponse is requested. */
export async function callAuthApi(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (!isAPIError(error)) {
      throw error;
    }
    return Response.json(error.body, { status: error.statusCode });
  }
}

export async function readAuthErrorCode(response: Response): Promise<string | null> {
  const payload: unknown = await response.json().catch(() => null);
  return payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string" ? payload.code : null;
}

export function throwAuthResponseFailure(response: Response): never {
  if (response.status === 429) {
    throw new ActionError("RATE_LIMITED", { key: "Client.Errors.tooManyRequests" });
  }
  throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Errors.unexpected" });
}
