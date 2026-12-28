import { createApplicationEmailService } from "@xsaas/saas-server/composition/communications/email.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

import { requireAdmin } from "@xsaas/saas-vinext/utils/auth.ts";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const CONTENT_FAILURE_STATUS: Readonly<Record<string, number>> = {
  EMAIL_FORBIDDEN: 403, EMAIL_NOT_FOUND: 404, EMAIL_CONTENT_EXPIRED: 410, EMAIL_INVALID_INPUT: 400,
};

export async function GET(request: Request, { params }: {
  params: Promise<{ conversationId: string; messageId: string }>;
}): Promise<Response> {
  try {
    if (!await requireAdmin({ doNotThrowError: true })) {
      return new Response(null, { status: 403, headers: PRIVATE_HEADERS });
    }
    const { messageId } = await params;
    const attachmentId = new URL(request.url).searchParams.get("attachment");
    const content = await createApplicationEmailService().admin.openEmailContent({ messageId, content: attachmentId === null ? { kind: "raw" } : { kind: "attachment", attachmentId } });
    const filename = (content.downloadName ?? "download").replace(/[\u0000-\u001f\u007f]/g, "_");
    const encodedName = encodeURIComponent(filename).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
    return new Response(content.stream, { headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "application/octet-stream",
      "Content-Length": String(content.bytes),
      "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodedName}`,
    } });
  } catch (error) {
    const code = error instanceof ActionError ? error.code : null;
    const status = CONTENT_FAILURE_STATUS[code ?? ""] ?? 503;
    return new Response(null, { status, headers: PRIVATE_HEADERS });
  }
}
