/** @aiPurpose Read bounded object-only JSON input and send the local host JSON responses. */
import type { IncomingMessage, ServerResponse } from "node:http";

const BODY_LIMIT = 16_384;

/** @aiPurpose Read one bounded JSON object from the request stream.
 * @aiUsage Call after admission; malformed, oversized or non-object input throws.
 */
export async function readInput(
  request: IncomingMessage,
): Promise<Record<string, unknown>> {
  let body = "";
  for await (const chunk of request) {
    body += String(chunk);
    if (Buffer.byteLength(body) > BODY_LIMIT) {
      throw new Error("Input too large.");
    }
  }
  const value: unknown = JSON.parse(body);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Expected an object.");
  }
  return value as Record<string, unknown>;
}

/** @aiPurpose Send the local host JSON response with its status and content type.
 * @aiUsage Pass an admitted response and safe DTO; status defaults to 200.
 */
export function sendJson({
  response,
  status = 200,
  data,
}: {
  response: ServerResponse;
  status?: number;
  data: unknown;
}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(data));
}
