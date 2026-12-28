/** @aiPurpose Persist fixed contact intent and reconcile native email or notification acceptance by its original identity. */
import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { contactFeedbackSchema, getFeedbackContactSchema, listFeedbackContactsSchema, type ContactFeedbackInput } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

import type { FeedbackContactAttempt, FeedbackContactCommand, FeedbackContactPage, FeedbackContactReceipt, FeedbackContactService, FeedbackServiceDependencies } from "./contracts";
import { selectFeedbackContactTarget } from "./rules";
import { feedbackUnavailable, parseFeedbackInput } from "./support";
import type { FeedbackContactRecord } from "./model/index";


const DEFINITIVE_CONTACT_REFUSALS = new Set([
  "notification_recipient_unavailable", "notification_invalid_input", "notification_target_not_allowed",
  "notification_snapshot_capacity_exceeded", "EMAIL_SUPPORT_NOT_READY",
  "EMAIL_INPUT_INVALID", "EMAIL_CONTENT_TOO_LARGE", "PRECONDITION_FAILED",
]);

/** @aiPurpose Implement fixed-source contact and acceptance recovery. @aiUsage The application supplies all I/O; authorization is resolved separately for every operation. */
export function createFeedbackContacts({ repo, access, rateLimiter, emails, notifications, now }: FeedbackServiceDependencies): FeedbackContactService {
  return { contactFeedbackSubmitter, getFeedbackContact, listFeedbackContacts };

  /** @aiPurpose Contact only the original submitter or recover prior acceptance. @aiUsage Preserve requestKey on uncertain results; replayed=true means this call's content was not submitted. */
  async function contactFeedbackSubmitter(input: ContactFeedbackInput): Promise<FeedbackContactAttempt> {
    const actorUserId = await access.requireAdmin("admin:write");
    const parsed = parseFeedbackInput({ schema: contactFeedbackSchema, input });
    try {
      const contact = await loadContactIntent({ input: parsed, actorUserId });
      const recovered = await recoverContact(contact);
      if (recovered.receipt.acceptance.state === "accepted") {
        return { ...recovered.receipt, replayed: true };
      }
      // An unavailable primary lookup cannot prove a prior submission was absent.
      if (!recovered.readable) {
        return { ...recovered.receipt, replayed: false };
      }
      return await attemptContact({ contact: recovered.contact, input: parsed });
    } catch (error) {
      if (error instanceof ActionError || error instanceof RateLimitError) {
        throw error;
      }
      throw feedbackUnavailable();
    }
  }

  async function loadContactIntent({ input, actorUserId }: { input: ContactFeedbackInput; actorUserId: string }): Promise<FeedbackContactRecord> {
    const existing = await repo.findContactByKey({ requestKey: input.requestKey });
    if (existing) {
      assertContactBinding({ contact: existing, input, actorUserId });
      return existing;
    }
    const feedback = await repo.findSubmission({ feedbackId: input.feedbackId });
    if (!feedback) {
      throw new ActionError("NOT_FOUND", { key: "Client.Admin.FeedbackInbox.errorNotFound" });
    }
    const target = selectFeedbackContactTarget({ feedback, channel: input.command.channel, relatedUserExists: await repo.userExists({ userId: feedback.userId }) });
    if ("reason" in target) {
      throw new ActionError("PRECONDITION_FAILED", { key: `Client.Admin.FeedbackInbox.${target.reason}` });
    }
    await rateLimiter.charge({ key: actorUserId, bucket: "contact-admin" });
    await repo.insertContact({ requestKey: input.requestKey, feedbackId: input.feedbackId, actorUserId, target, now: now() });
    const contact = await repo.findContactByKey({ requestKey: input.requestKey });
    if (!contact) {
      throw feedbackUnavailable();
    }
    assertContactBinding({ contact, input, actorUserId });
    return contact;
  }

  async function attemptContact({ contact, input }: { contact: FeedbackContactRecord; input: ContactFeedbackInput }): Promise<FeedbackContactAttempt> {
    try {
      const targetId = await submitContactContent({ contact, input });
      const linked = await linkContactTarget({ contact, targetId });
      return { ...toContactReceipt({ contact: linked }), replayed: false };
    } catch (error) {
      if (error instanceof ActionError && (error.code === "EMAIL_REQUEST_CONFLICT" || error.code === "notification_idempotency_conflict")) {
        throw contactConflict();
      }
      const afterFailure = await recoverContact(contact);
      if (afterFailure.receipt.acceptance.state === "accepted") {
        return { ...afterFailure.receipt, replayed: false };
      }
      const code = error instanceof ActionError ? error.code : "SERVICE_UNAVAILABLE";
      const state = error instanceof ActionError && DEFINITIVE_CONTACT_REFUSALS.has(code) && afterFailure.readable ? "rejected" : "unconfirmed";
      await repo.recordContactFailure({ contactId: contact.id, state, code, now: now() });
      const latest = await repo.findContactByKey({ requestKey: input.requestKey });
      return { ...toContactReceipt({ contact: latest ?? contact }), replayed: false };
    }
  }

  /** @aiPurpose Recover target evidence and repair its local association. @aiUsage Requires admin:read and never submits content. */
  async function getFeedbackContact(input: { feedbackId: string; requestKey: string }): Promise<FeedbackContactReceipt> {
    await access.requireAdmin("admin:read");
    const parsed = parseFeedbackInput({ schema: getFeedbackContactSchema, input });
    try {
      const contact = await repo.findContactByKey({ requestKey: parsed.requestKey });
      if (!contact || contact.feedbackId !== parsed.feedbackId) {
        throw new ActionError("NOT_FOUND", { key: "Client.Admin.FeedbackInbox.contactNotFound" });
      }
      return (await recoverContact(contact)).receipt;
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      throw feedbackUnavailable();
    }
  }

  /** @aiPurpose Read independently paged contact facts. @aiUsage Requires admin:read; query an individual key for current channel evidence. */
  async function listFeedbackContacts(input: { feedbackId: string; page: number; pageSize: number }): Promise<FeedbackContactPage> {
    await access.requireAdmin("admin:read");
    const parsed = parseFeedbackInput({ schema: listFeedbackContactsSchema, input });
    try {
      const { entries, totalCount } = await repo.listContacts(parsed);
      return { entries: entries.map((contact) => toContactReceipt({ contact })), totalCount, page: parsed.page, pageSize: parsed.pageSize };
    } catch {
      throw feedbackUnavailable();
    }
  }

  async function submitContactContent({ contact, input }: { contact: FeedbackContactRecord; input: ContactFeedbackInput }): Promise<string> {
    const requestedAt = contact.createdAt.toISOString();
    const command: FeedbackContactCommand = input.command;
    if (command.channel === "email") {
      if (!contact.recipientEmail) {
        throw new ActionError("PRECONDITION_FAILED", { key: "Client.Admin.FeedbackInbox.feedback_email_missing" });
      }
      const admission = await emails.sendEmail({ source: { kind: "feedback", id: contact.feedbackId }, requestKey: contact.id, requestedAt,
        recipient: { kind: "external", address: contact.recipientEmail }, content: command.content });
      return admission.receipt.messageId;
    }
    if (!contact.recipientUserId) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Admin.FeedbackInbox.feedback_user_missing" });
    }
    const publication = await notifications.publishUserNotification({
      requestKey: contact.id, requestedAt, userId: contact.recipientUserId, category: "account", content: command.content,
      feedbackContext: { feedbackId: contact.feedbackId, contactId: contact.id },
    });
    return publication.notificationId;
  }

  async function recoverContact(contact: FeedbackContactRecord): Promise<{ contact: FeedbackContactRecord; receipt: FeedbackContactReceipt; readable: boolean }> {
    try {
      const target: FeedbackContactReceipt["target"] = contact.channel === "email"
        ? { channel: "email", result: await emails.findEmailRequest({ source: { kind: "feedback", id: contact.feedbackId }, requestKey: contact.id }) }
        : { channel: "notification", result: await notifications.getNotificationByRequest({ requestKey: contact.id }) };
      const targetId = target.channel === "email"
        ? target.result.state === "found" ? target.result.receipt.messageId : target.result.state === "retired" ? target.result.messageId : null
        : target.result?.notificationId ?? null;
      const linked = targetId ? await linkContactTarget({ contact, targetId }) : contact;
      return { contact: linked, receipt: toContactReceipt({ contact: linked, target }), readable: true };
    } catch {
      return { contact, receipt: toContactReceipt({ contact }), readable: false };
    }
  }

  async function linkContactTarget({ contact, targetId }: { contact: FeedbackContactRecord; targetId: string }): Promise<FeedbackContactRecord> {
    if (contact.targetId) {
      if (contact.targetId !== targetId) {
        throw feedbackUnavailable();
      }
      return contact;
    }
    const updated = await repo.linkContactTarget({ contactId: contact.id, targetId, now: now() });
    if (updated) {
      return updated;
    }
    const current = await repo.findContactByKey({ requestKey: contact.requestKey });
    if (!current || current.targetId !== targetId) {
      throw feedbackUnavailable();
    }
    return current;
  }
}

function assertContactBinding({ contact, input, actorUserId }: { contact: FeedbackContactRecord; input: ContactFeedbackInput; actorUserId: string }) {
  if (contact.feedbackId !== input.feedbackId || contact.channel !== input.command.channel || contact.actorUserId !== actorUserId) {
    throw contactConflict();
  }
}

function contactConflict(): ActionError {
  return new ActionError("CONFLICT", { key: "Client.Admin.FeedbackInbox.contactConflict" });
}

function toContactReceipt({ contact, target = { state: "unavailable" } }: { contact: FeedbackContactRecord; target?: FeedbackContactReceipt["target"] }): FeedbackContactReceipt {
  return { contactId: contact.id, requestKey: contact.requestKey, actorUserId: contact.actorUserId,
    createdAt: contact.createdAt, channel: contact.channel, target,
    acceptance: contact.targetId ? { state: "accepted", targetId: contact.targetId }
      : contact.acceptanceState === "rejected" ? { state: "rejected", code: contact.lastErrorCode ?? "SERVICE_UNAVAILABLE" }
        : { state: "unconfirmed", code: contact.lastErrorCode } };
}

