/** @aiPurpose Authenticate the private browser-only bridge between Studio and D1. */
import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createApplicationDatabaseStudio } from "@xsaas/saas-server/composition/admin/database-studio.ts";
import { databaseStudioRequestSchema } from "@xsaas/saas-server/modules/diagnostics/schemas/database-studio.schema.ts";
import { requireAdmin, requireCookieSession } from "@xsaas/saas-vinext/utils/auth.ts";
import { readBoundedRequestBody } from "@xsaas/saas-server/runtime/utils/http/bounded-request-body.ts";

const MAX_REQUEST_BYTES = 262_144;
const RESPONSE_HEADERS = { "Cache-Control": "no-store" };

/** @aiUsage Studio posts query or transaction payloads here using the current admin browser session. */
export async function POST(request: Request): Promise<Response> {
  try {
    await requireCookieSession();
    const session = await requireAdmin();
    if (request.headers.get("origin") !== new URL(request.url).origin) {
      return failure({ message: "Cross-origin database requests are forbidden.", status: 403 });
    }
    if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
      return failure({ message: "Expected application/json.", status: 415 });
    }

    const body = await readBoundedRequestBody({ request, maxBytes: MAX_REQUEST_BYTES });
    if (body.exceededLimit) {
      return failure({ message: "Database request is too large.", status: 413 });
    }

    let payload: unknown;
    try {
      payload = JSON.parse(body.text ?? "") as unknown;
    } catch {
      return failure({ message: "Invalid JSON request.", status: 400 });
    }
    const parsed = databaseStudioRequestSchema.safeParse(payload);
    if (!parsed.success) {
      return failure({ message: "Invalid or unsupported database request.", status: 400 });
    }

    const result = await createApplicationDatabaseStudio().execute(parsed.data);
    // SQL and result values may contain credentials; retain only actor and execution counts.
    console.info("admin.database.query", {
      userId: session.user.id,
      procedure: parsed.data.procedure,
      rowsRead: result.rowsRead,
      rowsWritten: result.rowsWritten,
    });
    return Response.json([null, result.rows], { headers: RESPONSE_HEADERS });
  } catch (error) {
    if (error instanceof ActionError) {
      return failure({ message: "Administrator browser session required.", status: error.code === "NOT_AUTHORIZED" ? 401 : 403 });
    }
    return failure({ message: error instanceof Error ? error.message : "Database query failed.", status: 400 });
  }
}

function failure({ message, status }: { message: string; status: number }): Response {
  return Response.json([{ name: "DatabaseStudioError", message }], { status, headers: RESPONSE_HEADERS });
}
