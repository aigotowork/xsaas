/** @aiPurpose Recovers durable email work and removes retained content without resending unknown attempts. */
import type { EmailMaintenance, EmailContentAdministration } from "./contracts";
import "server-only";
import type { EmailDependencies } from "./ports";
import type { EmailMessage } from "./model";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import {
  EMAIL_MAINTENANCE_PAGE_SIZE, EMAIL_MAX_ATTEMPTS, EMAIL_METADATA_RETENTION_MS, EMAIL_ORPHAN_MIN_AGE_MS,
  EMAIL_R2_PREFIX, EMAIL_R2_SWEEP_DELETE_LIMIT, EMAIL_R2_SWEEP_PAGES, EMAIL_RETENTION_CURSOR_KEY,
  EMAIL_RETENTION_CURSOR_TTL_SECONDS, EMAIL_UNKNOWN_AFTER_MS, EMAIL_WORK_DELAY_MS,
} from "./constants";
import { mayPurgeEmailContent, selectEmailRetry } from "./rules";
import { markStaleOutboundEmail } from "./outbound/attempts";

export function createEmailMaintenance(dependencies: EmailDependencies): EmailMaintenance & EmailContentAdministration {
  return { recoverEmailWork, retryEmailWork, deleteEmailContent, runEmailRetention };

  /** @aiUsage Runs on existing cron ticks. Queue messages are wakeups; primary D1 owns pending work. */
  async function recoverEmailWork({ now = dependencies.now() }: { now?: Date } = {}): Promise<{ dispatched: number; unknown: number }> {
    const stale = await dependencies.repo.listStaleOutbound({
      before: new Date(now.getTime() - EMAIL_UNKNOWN_AFTER_MS), limit: EMAIL_MAINTENANCE_PAGE_SIZE,
    });
    for (const message of stale) {
      await markStaleOutboundEmail({ message, dependencies });
    }
    await dependencies.repo.failExhaustedInboundParses({ now, limit: EMAIL_MAINTENANCE_PAGE_SIZE });
    const pending = await dependencies.repo.listReadyWork({ now, limit: EMAIL_MAINTENANCE_PAGE_SIZE });
    let dispatched = 0;
    for (const message of pending) {
      if (message.workKind === "send" && message.submission !== "pending") {
        continue;
      }
      const kind = message.workKind ?? "parse";
      await dependencies.wakeup({ kind, messageId: message.id, runAt: now.toISOString() });
      const recordedAt = dependencies.now();
      await dependencies.repo.recordWorkWakeup({
        messageId: message.id, kind, now: recordedAt,
        dispatchAfter: new Date(now.getTime() + EMAIL_WORK_DELAY_MS),
      });
      dispatched += 1;
    }
    return { dispatched, unknown: stale.length };
  }

  /** @aiUsage Explicit admin retry retains the original command. Unknown and exhausted sends are refused. */
  async function retryEmailWork({ messageId, kind }: { messageId: string; kind: "parse" | "send" }): Promise<{ state: "scheduled" | "refused"; reason: string | null }> {
    const message = await dependencies.repo.findMessage({ messageId });
    if (!message) {
      throw new ActionError("EMAIL_NOT_FOUND", { key: "Server.mailOutbound.notFound" });
    }
    if (message.purgingAt || message.bodyState === "expired" || message.contentExpiresAt.getTime() <= dependencies.now().getTime()) {
      return { state: "refused", reason: "EMAIL_CONTENT_EXPIRED" };
    }
    const refusal = kind === "send" ? selectEmailRetry({ submission: message.submission, attempts: message.sendGeneration })
      : message.parseAttempts >= EMAIL_MAX_ATTEMPTS ? "EMAIL_ATTEMPTS_EXHAUSTED" : null;
    if (refusal) {
      return { state: "refused", reason: refusal };
    }
    const scheduled = await dependencies.repo.scheduleRetry({
      messageId, kind, bodyState: message.bodyState, submission: message.submission,
      now: dependencies.now(),
    });
    return scheduled ? { state: "scheduled", reason: null } : { state: "refused", reason: "EMAIL_RETRY_UNSAFE" };
  }

  /** @aiUsage Freezes content before deleting bytes. Sending and unknown support evidence stays retained. */
  async function deleteEmailContent({ messageId }: { messageId: string }): Promise<{ state: "purging" | "expired" }> {
    const message = await dependencies.repo.findMessage({ messageId });
    if (!message) {
      throw new ActionError("EMAIL_NOT_FOUND", { key: "Server.mailOutbound.notFound" });
    }
    if (!mayPurgeEmailContent(message)) {
      throw new ActionError("EMAIL_RETRY_UNSAFE", { key: "Server.mailOutbound.unavailable" });
    }
    return purgeEmailMessage(message);
  }

  /** @aiUsage Runs within the existing retention cadence; failures remain visible to its caller. */
  async function runEmailRetention({ now = dependencies.now() }: { now?: Date } = {}): Promise<{ contentsExpired: number; orphansDeleted: number }> {
    const expired = await dependencies.repo.listExpiredContent({ now, limit: EMAIL_MAINTENANCE_PAGE_SIZE });
    let contentsExpired = 0;
    for (const message of expired) {
      if (mayPurgeEmailContent(message) && (await purgeEmailMessage(message)).state === "expired") {
        contentsExpired += 1;
      }
    }
    const cutoff = new Date(now.getTime() - EMAIL_METADATA_RETENTION_MS);
    await dependencies.repo.pruneExpiredMessages({ before: cutoff, limit: EMAIL_MAINTENANCE_PAGE_SIZE });
    await dependencies.repo.pruneRetiredMetadata({ before: cutoff, limit: EMAIL_MAINTENANCE_PAGE_SIZE });
    return { contentsExpired, orphansDeleted: await sweepEmailOrphans(now) };
  }

  async function purgeEmailMessage(message: EmailMessage): Promise<{ state: "purging" | "expired" }> {
    if (message.bodyState === "expired") {
      return { state: "expired" };
    }
    const frozen = await dependencies.repo.freezeContentForPurge({ message, now: dependencies.now() });
    if (frozen.state === "expired" || frozen.state === "purging") {
      return { state: frozen.state };
    }
    if (frozen.state === "conflict") {
      throw new ActionError("EMAIL_RETRY_UNSAFE", { key: "Server.mailOutbound.unavailable" });
    }
    if (frozen.keys.length > 0) {
      await dependencies.content.delete(frozen.keys);
    }
    await dependencies.repo.completeContentPurge({
      messageId: message.id, conversationId: message.conversationId, now: dependencies.now(),
    });
    return { state: "expired" };
  }

  async function sweepEmailOrphans(now: Date): Promise<number> {
    // Active parser writes are not referenced in D1 until their generation commit.
    if (await dependencies.repo.countActiveParses({ now }) > 0) {
      return 0;
    }
    let cursor = await dependencies.cursor.get(EMAIL_RETENTION_CURSOR_KEY) ?? undefined;
    let deleted = 0;
    for (let page = 0; page < EMAIL_R2_SWEEP_PAGES && deleted < EMAIL_R2_SWEEP_DELETE_LIMIT; page += 1) {
      const objects = await dependencies.content.list({ prefix: EMAIL_R2_PREFIX, cursor, limit: EMAIL_R2_SWEEP_DELETE_LIMIT });
      const candidates = objects.objects.filter((object) => object.uploaded.getTime() <= now.getTime() - EMAIL_ORPHAN_MIN_AGE_MS).map((object) => object.key);
      if (candidates.length > 0) {
        const referenced = new Set(await dependencies.repo.findReferencedContentKeys({ keys: candidates }));
        const orphanKeys = candidates.filter((key) => !referenced.has(key)).slice(0, EMAIL_R2_SWEEP_DELETE_LIMIT - deleted);
        if (orphanKeys.length > 0) {
          await dependencies.content.delete(orphanKeys);
          deleted += orphanKeys.length;
        }
      }
      cursor = objects.truncated ? objects.cursor : undefined;
      if (!cursor) {
        await dependencies.cursor.delete(EMAIL_RETENTION_CURSOR_KEY);
        break;
      }
      await dependencies.cursor.put(EMAIL_RETENTION_CURSOR_KEY, cursor, { expirationTtl: EMAIL_RETENTION_CURSOR_TTL_SECONDS });
    }
    return deleted;
  }
}
