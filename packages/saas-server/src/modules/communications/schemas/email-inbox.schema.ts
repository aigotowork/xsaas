import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { EMAIL_PAGE_MAX_SIZE } from "@xsaas/saas-server/modules/email/constants.ts";

const CURSOR_MAX_LENGTH = 1024;

const emailPageSchema = z.object({
  cursor: (maxString(CURSOR_MAX_LENGTH)).nullable(),
  limit: z.number().int().min(1).max(EMAIL_PAGE_MAX_SIZE),
});
export const emailInboxSchema = z.object({ ...emailPageSchema.shape, attentionOnly: z.boolean() });
export const emailConversationSchema = z.object({ ...emailPageSchema.shape, conversationId: idField() });
export const emailMessageSchema = z.object({ messageId: idField() });
export const emailContentSchema = z.object({
  messageId: idField(),
  content: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("raw") }),
    z.object({ kind: z.literal("attachment"), attachmentId: idField() }),
  ]),
});
export const emailCursorSchema = z.object({
  id: idField(),
  at: z.number().int().min(0),
});

export type EmailInboxInput = z.output<typeof emailInboxSchema>;
export type EmailConversationInput = z.output<typeof emailConversationSchema>;
