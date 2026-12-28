/** @aiPurpose Normalize immutable commands, bound synchronous publication and protect business destinations. */
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { notificationCommandSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { NotificationCommand, NotificationErrorCode } from "./model/index";
import type { NotificationPageBoundary } from "@xsaas/saas-server/modules/notifications/repository/index.ts";

const CONTENT_MAX_BYTES = 64 * 1_024;

/** @aiPurpose Preserve one canonical command for persistence and replay comparison. @aiUsage Normalize before lookup; apply first-publication time rules only after lookup. */
export function normalizeNotificationCommand(input: NotificationCommand): NotificationCommand {
  const result = notificationCommandSchema.safeParse(input);
  if (!result.success) {
    throw notificationError("notification_invalid_input");
  }
  const command = result.data;
  const { variants, sourceLocale, target } = command.content;
  if (new Set(variants.map((variant) => variant.locale)).size !== variants.length
    || !variants.some((variant) => variant.locale === sourceLocale)
    || new TextEncoder().encode(JSON.stringify(command.content)).byteLength > CONTENT_MAX_BYTES) {
    throw notificationError("notification_invalid_input");
  }
  if (target !== undefined && !isNotificationTargetAllowed(target)) {
    throw notificationError("notification_target_not_allowed");
  }
  return {
    ...command,
    requestedAt: new Date(command.requestedAt).toISOString(),
    ...(command.expiresAt ? { expiresAt: new Date(command.expiresAt).toISOString() } : {}),
    content: { sourceLocale, variants: variants.toSorted((a, b) => a.locale.localeCompare(b.locale)), ...(target ? { target } : {}) },
  };
}

/** @aiPurpose Admit only existing unlocalized business destinations. @aiUsage Render accepted paths with localizedPathname/Link; business pages retain authorization. */
export function isNotificationTargetAllowed(target: string): boolean {
  return /^(?:\/dashboard(?:\/billing(?:\/history)?|\/teams(?:\/[a-zA-Z0-9_-]+(?:\/billing)?)?)?|\/settings(?:\/security|\/sessions|\/api-mcp)?)$/.test(target);
}

/** @aiPurpose Expose stable machine codes with deferred UI localization. @aiUsage The safe-action boundary translates the key; machine callers branch on code. */
export function notificationError(code: NotificationErrorCode): ActionError {
  return new ActionError(code, { key: `Client.Notifications.Errors.${code}` });
}

/** @aiPurpose Map invalid runtime inputs to the stable notification error. @aiUsage Share schema validation across injected services. */
export function parseNotificationInput<TSchema extends z.ZodType>({ schema, input }: { schema: TSchema; input: unknown }): z.output<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw notificationError("notification_invalid_input");
  }
  return result.data;
}

/** @aiPurpose Decode a cursor bound to the current actor and filter. @aiUsage Pass its validated boundary to storage. */
export function readNotificationCursor({ cursor, owner, filter }: { cursor?: string; owner: string; filter: string }): NotificationPageBoundary | null {
  if (!cursor) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(atob(cursor));
    if (Array.isArray(value) && value.length === 4 && value[0] === owner && value[1] === filter
      && typeof value[2] === "number" && Number.isSafeInteger(value[2]) && value[2] >= 0
      && typeof value[3] === "string" && /^ntf_[A-Za-z0-9_-]{24}$/.test(value[3])) {
      return { at: value[2], id: value[3] };
    }
  } catch {
    throw notificationError("notification_invalid_input");
  }
  throw notificationError("notification_invalid_input");
}

/** @aiPurpose Encode a descending boundary with its owning actor and filter. @aiUsage Consumers return this value unchanged on the next request. */
export function writeNotificationCursor({ owner, filter, at, id }: { owner: string; filter: string; at: number; id: string }): string {
  return btoa(JSON.stringify([owner, filter, at, id]));
}
