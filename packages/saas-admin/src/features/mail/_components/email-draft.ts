/** @aiPurpose Restore an existing support draft only within its original reply or user context. */
import { emailDraftSchema, type ComposeEmailInput } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";

/** @aiPurpose Preserve original request identity and incomplete input when restoring a compatible draft. @aiUsage The caller owns JSON storage and scopes its storage key to the authenticated administrator and target. */
export function restoreEmailDraft({ value, inboundMessageId, userId }: { value: unknown; inboundMessageId: string | null; userId: string | null }): ComposeEmailInput | null {
  const parsed = emailDraftSchema.safeParse(value);
  if (!parsed.success || parsed.data.inboundMessageId !== inboundMessageId) {
    return null;
  }
  if (userId && (parsed.data.recipient?.kind !== "user" || parsed.data.recipient.userId !== userId)) {
    return null;
  }
  return parsed.data;
}
