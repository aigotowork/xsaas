/** @aiPurpose Queries metadata-only email activity, receipts and attempts. */
import type { EmailReader, EmailActivityInput, EmailActivityItem, EmailAttemptView, EmailReceipt } from "../contracts";
import "server-only";
import type { EmailDependencies } from "../ports";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { timestampString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { emailActivitySchema, emailMessageIdSchema } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";

import { EMAIL_ACTIVITY_WINDOW_MS } from "../constants";
import { emailStorageFailure } from "../errors";
import { emailReceipt } from "../receipt";

export function createEmailActivity(dependencies: EmailDependencies): Pick<EmailReader, "listEmailActivity" | "getEmailReceipt" | "getEmailAttempts"> {
  return { listEmailActivity, getEmailReceipt, getEmailAttempts };

  /** @aiPurpose Lists bounded outbound activity across every transactional and support type. @aiUsage A trusted admin adapter supplies authorization; content and exact recipients are excluded. */
  async function listEmailActivity(input: EmailActivityInput): Promise<{ items: EmailActivityItem[]; nextCursor: string | null }> {
    const parsed = emailActivitySchema.safeParse(input);
    if (!parsed.success) {
      throw new ActionError("EMAIL_INPUT_INVALID", { key: "Server.mailOutbound.invalid" });
    }
    const query = parsed.data;
    const after = new Date(query.createdAfter);
    const before = new Date(query.createdBefore);
    if (before.getTime() <= after.getTime() || before.getTime() - after.getTime() > EMAIL_ACTIVITY_WINDOW_MS) {
      throw new ActionError("EMAIL_INPUT_INVALID", { key: "Server.mailOutbound.invalid" });
    }
    const boundary = query.cursor ? decodeCursor(query.cursor) : null;
    const rows = await dependencies.repo.listOutboundActivity({
      after, before, limit: query.limit + 1, boundary,
      activityType: query.type, submission: query.submission, delivery: query.delivery,
    }).catch(emailStorageFailure);
    const page = rows.slice(0, query.limit);
    const items: EmailActivityItem[] = page.map((row) => ({ type: row.activityType!, createdAt: row.createdAt.toISOString(), maskedRecipient: row.maskedRecipient ?? "***",
      receipt: emailReceipt(row) }));
    const last = page.at(-1);
    return { items, nextCursor: rows.length > query.limit && last ? btoa(JSON.stringify({ createdAt: last.createdAt.toISOString(), id: last.id })) : null };
  }

  /** @aiPurpose Reads the current acceptance and transport axes. @aiUsage Requires an outbound ID and trusted caller authorization. */
  async function getEmailReceipt(input: { messageId: string }): Promise<EmailReceipt> {
    const parsed = emailMessageIdSchema.safeParse(input);
    const message = parsed.success
      ? await dependencies.repo.findMessage(parsed.data).catch(emailStorageFailure)
      : null;
    if (!message || message.direction !== "outbound") {
      throw new ActionError("EMAIL_NOT_FOUND", { key: "Server.mailOutbound.notFound" });
    }
    return emailReceipt(message);
  }

  /** @aiPurpose Exposes attempt facts without provider error text or authentication content. @aiUsage Requires an outbound message visible through the trusted admin adapter. */
  async function getEmailAttempts(input: { messageId: string }): Promise<{ items: EmailAttemptView[] }> {
    const parsed = emailMessageIdSchema.safeParse(input);
    if (!parsed.success) {
      throw new ActionError("EMAIL_INPUT_INVALID", { key: "Server.mailOutbound.invalid" });
    }
    const rows = await dependencies.repo.listOutboundAttempts({ messageId: parsed.data.messageId }).catch(emailStorageFailure);
    return { items: rows.map((row) => ({ attemptNo: row.attemptNo, startedAt: row.startedAt.toISOString(), finishedAt: row.finishedAt?.toISOString() ?? null,
      outcome: row.outcome, providerMessageId: row.providerMessageId, failureCode: row.errorCode })) };
  }

  function decodeCursor(cursor: string): { createdAt: Date; id: string } {
    try {
      const value: unknown = JSON.parse(atob(cursor));
      const parsed = (z.object({ createdAt: z.string().max(40).check(timestampString()), id: z.string().min(1).max(255) })).parse(value);
      return { createdAt: new Date(parsed.createdAt), id: parsed.id };
    } catch {
      throw new ActionError("EMAIL_CURSOR_INVALID", { key: "Server.mailOutbound.invalid" });
    }
  }
}
