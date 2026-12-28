/** @aiPurpose Exercise feedback substitution, authorization and unknown-result recovery with native injected collaborators. */
import { describe, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { EmailSender } from "@xsaas/saas-server/modules/email/index.ts";
import type { NotificationPublisher, Publication } from "@xsaas/saas-server/modules/notifications/index.ts";
import { submitFeedbackSchema, type ContactFeedbackInput } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import type { SubmitFeedbackCommand, FeedbackContactRecord, FeedbackRecord } from "../model/index";

import type { FeedbackRepo } from "@xsaas/saas-server/modules/feedback/repository/index.ts";
import { createFeedbackService } from "../factory";

vi.mock("server-only", () => ({}));

const INITIAL_TIME = "2026-11-02T12:00:00.000Z";
const SUBMISSION_KEY = "62b687dd-97ac-41db-9046-bc9727ea9351";
const CONTACT_KEY = "2d6164bb-f49a-4f22-b791-58841036f936";

// Only the server-only marker is mocked; all effects enter through the native dependencies.
describe("feedback injected service", () => {
  test("independent stores, clocks and actors stay with their application instance", async () => {
    const first = fixture({ actor: "first-admin" });
    const second = fixture({ actor: "second-admin", instant: "2026-11-03T12:00:00.000Z" });
    expect(first.repo.findSubmission).not.toHaveBeenCalled();
    await first.service.submitFeedback(command());
    expect((await second.service.listFeedback({ page: 1, pageSize: 10 })).entries).toEqual([]);
    await second.service.submitFeedback(command());
    const firstHandled = await first.service.setFeedbackHandling({ feedbackId: "fb_1", expectedRevision: 0, state: "handled" });
    const secondHandled = await second.service.setFeedbackHandling({ feedbackId: "fb_1", expectedRevision: 0, state: "handled" });
    expect(firstHandled).toMatchObject({ handledByUserId: "first-admin", handledAt: new Date(INITIAL_TIME) });
    expect(secondHandled).toMatchObject({ handledByUserId: "second-admin", handledAt: new Date("2026-11-03T12:00:00.000Z") });
  });

  test("admin authorization precedes malformed input and every business read", async () => {
    const context = fixture();
    context.access.requireAdmin.mockRejectedValue(new ActionError("FORBIDDEN", "Refused"));
    await expect(context.service.listFeedback({ page: -1, pageSize: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(context.service.getFeedback({ feedbackId: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(context.service.setFeedbackHandling({ feedbackId: "", expectedRevision: -1, state: "handled" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(context.service.contactFeedbackSubmitter(contactCommand())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(context.service.getFeedbackContact({ feedbackId: "", requestKey: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(context.service.listFeedbackContacts({ feedbackId: "", page: -1, pageSize: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(context.repo.findSubmission).not.toHaveBeenCalled();
    expect(context.repo.findContactByKey).not.toHaveBeenCalled();
    expect(context.repo.listSubmissions).not.toHaveBeenCalled();
    expect(context.repo.listContacts).not.toHaveBeenCalled();
  });

  test("normalized replay consumes both budgets but preserves source, time and the consumed challenge", async () => {
    const context = fixture();
    context.challenge.isEnabled.mockResolvedValue(true);
    const input = command();
    await context.service.submitFeedback(input);
    context.now.mockReturnValue(new Date("2026-11-04T12:00:00.000Z"));
    await context.service.submitFeedback({ ...input, submitter: { ...input.submitter, source: "web_form" } });
    expect(context.records.size).toBe(1);
    expect(context.records.get(SUBMISSION_KEY)).toMatchObject({ message: "Original report", source: "public_api", createdAt: new Date(INITIAL_TIME) });
    expect(context.challenge.validate).toHaveBeenCalledTimes(1);
    expect(context.rateLimiter.charge.mock.calls.map(([input]) => input.bucket)).toEqual(["submit-ip", "submit-user", "submit-ip", "submit-user"]);
    await expect(context.service.submitFeedback({ ...input, submitter: { ...input.submitter, userId: null } })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(context.emails.sendEmail).not.toHaveBeenCalled();
    expect(context.notifications.publishUserNotification).not.toHaveBeenCalled();
  });

  test("a challenge loser recovers the concurrently committed key", async () => {
    const context = fixture();
    context.challenge.isEnabled.mockResolvedValue(true);
    context.challenge.validate.mockImplementationOnce(async () => {
      const input = command();
      const { captchaToken: __token, ...submission } = input.submission;
      await context.repo.insertSubmission({ submission, submitter: input.submitter, now: new Date(INITIAL_TIME) });
      return false;
    });
    expect(await context.service.submitFeedback(command())).toEqual({ success: true });
    expect(context.records.size).toBe(1);
  });

  test("unreadable keys, challenge outages and KV outages never report success", async () => {
    const context = fixture();
    context.repo.findSubmissionByKey.mockRejectedValueOnce(new Error("primary down"));
    await expect(context.service.submitFeedback(command())).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    context.challenge.isEnabled.mockResolvedValue(true);
    context.challenge.validate.mockRejectedValueOnce(new Error("challenge down"));
    await expect(context.service.submitFeedback(command())).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    context.rateLimiter.charge.mockRejectedValueOnce(new Error("KV down"));
    await expect(context.service.submitFeedback(command())).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(context.repo.insertSubmission).not.toHaveBeenCalled();
    expect(context.records.size).toBe(0);
  });

  test("unique-key arbitration compares the committed winner instead of reporting a second acceptance", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    context.repo.findSubmissionByKey.mockResolvedValueOnce(undefined);
    const input = command();
    await expect(context.service.submitFeedback({ ...input, submission: { ...input.submission, message: "Changed" } })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(context.records.size).toBe(1);
  });

  test("handling checks revision/state in storage and a write operation never requires read scope", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    context.access.requireAdmin.mockImplementation(async (scope: "admin:read" | "admin:write") => {
      if (scope !== "admin:write") {
        throw new ActionError("FORBIDDEN", "Write only");
      }
      return "writer";
    });
    const result = await context.service.setFeedbackHandling({ feedbackId: "fb_1", expectedRevision: 0, state: "handled" });
    expect(result).toMatchObject({ revision: 1, handledByUserId: "writer" });
    expect(context.repo.setHandling).toHaveBeenCalledWith({ feedbackId: "fb_1", revision: 0, previousState: "new", state: "handled", actorUserId: "writer", now: new Date(INITIAL_TIME) });
    const replay = await context.service.setFeedbackHandling({ feedbackId: "fb_1", expectedRevision: 0, state: "handled" });
    expect(replay).toEqual(result);
    expect(context.repo.setHandling).toHaveBeenCalledTimes(1);
    await expect(context.service.setFeedbackHandling({ feedbackId: "fb_1", expectedRevision: 0, state: "new" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  test("a lost handling CAS observes the winner without replacing its actor or timestamp", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    context.repo.setHandling.mockImplementationOnce(async () => {
      const entry = context.records.get(SUBMISSION_KEY);
      if (!entry) {
        throw new Error("Missing fixture feedback");
      }
      context.records.set(SUBMISSION_KEY, { ...entry, state: "handled", revision: 1, handledByUserId: "winner", handledAt: new Date(INITIAL_TIME) });
      return false;
    });
    expect(await context.service.setFeedbackHandling({ feedbackId: "fb_1", expectedRevision: 0, state: "handled" })).toMatchObject({ revision: 1, handledByUserId: "winner" });
  });

  test("notification contacts use the persisted original target, key, clock and source binding", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    const result = await context.service.contactFeedbackSubmitter(contactCommand());
    expect(result.acceptance).toEqual({ state: "accepted", targetId: "ntf_original" });
    expect(context.notifications.publishUserNotification).toHaveBeenCalledWith(expect.objectContaining({
      userId: "submitter", requestKey: "fbc_1", requestedAt: INITIAL_TIME,
      feedbackContext: { feedbackId: "fb_1", contactId: "fbc_1" },
    }));
    context.notifications.getNotificationByRequest.mockResolvedValue(null);
    const changed = contactCommand();
    changed.command = { channel: "notification", content: { sourceLocale: DEFAULT_LOCALE, variants: [{ locale: DEFAULT_LOCALE, title: "Changed", body: "Do not republish" }] } };
    expect((await context.service.contactFeedbackSubmitter(changed)).replayed).toBe(true);
    expect(context.notifications.publishUserNotification).toHaveBeenCalledTimes(1);
    context.notifications.getNotificationByRequest.mockRejectedValueOnce(new Error("primary unavailable"));
    expect(await context.service.contactFeedbackSubmitter(changed)).toMatchObject({ replayed: true, acceptance: result.acceptance });
    expect(context.notifications.publishUserNotification).toHaveBeenCalledTimes(1);
    context.access.requireAdmin.mockResolvedValue("other-admin");
    await expect(context.service.contactFeedbackSubmitter(contactCommand())).rejects.toMatchObject({ code: "CONFLICT" });
    expect(context.records.get(SUBMISSION_KEY)).toMatchObject({ state: "new", revision: 0 });
  });

  test("an unreadable channel key cannot authorize a new publication", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    context.notifications.getNotificationByRequest.mockRejectedValue(new Error("primary down"));
    const result = await context.service.contactFeedbackSubmitter(contactCommand());
    expect(result.acceptance.state).toBe("unconfirmed");
    expect(context.notifications.publishUserNotification).not.toHaveBeenCalled();
  });

  test("a target commit followed by a lost response repairs acceptance from primary", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    context.notifications.getNotificationByRequest.mockResolvedValueOnce(null).mockResolvedValue(publication());
    context.notifications.publishUserNotification.mockRejectedValueOnce(new Error("response lost"));
    const result = await context.service.contactFeedbackSubmitter(contactCommand());
    expect(result.acceptance).toEqual({ state: "accepted", targetId: "ntf_original" });
    expect(context.notifications.publishUserNotification).toHaveBeenCalledTimes(1);
  });

  test("a definitive contact refusal is rejected only when its primary recovery remains readable", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    context.notifications.publishUserNotification.mockRejectedValue(new ActionError("notification_recipient_unavailable", "Refused"));
    const rejected = await context.service.contactFeedbackSubmitter(contactCommand());
    expect(rejected.acceptance).toEqual({ state: "rejected", code: "notification_recipient_unavailable" });
    context.notifications.getNotificationByRequest.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("primary unavailable"));
    const uncertain = await context.service.contactFeedbackSubmitter(contactCommand());
    expect(uncertain.acceptance).toEqual({ state: "unconfirmed", code: "notification_recipient_unavailable" });
    expect(context.repo.recordContactFailure).toHaveBeenLastCalledWith(expect.objectContaining({ state: "unconfirmed" }));
  });

  test("a channel idempotency conflict stays a conflict without recording failure or recovering again", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    context.notifications.publishUserNotification.mockRejectedValue(new ActionError("notification_idempotency_conflict", "Conflict"));
    await expect(context.service.contactFeedbackSubmitter(contactCommand())).rejects.toMatchObject({ code: "CONFLICT" });
    expect(context.notifications.getNotificationByRequest).toHaveBeenCalledTimes(1);
    expect(context.repo.recordContactFailure).not.toHaveBeenCalled();
  });

  test("unconfirmed email retries preserve the persisted requestedAt and external recipient", async () => {
    const context = fixture();
    const input = command();
    input.submission.contactEmail = "original@example.com";
    await context.service.submitFeedback(input);
    context.emails.sendEmail.mockRejectedValue(new Error("unknown result"));
    const first = await context.service.contactFeedbackSubmitter(contactCommand("email"));
    expect(first.acceptance.state).toBe("unconfirmed");
    context.now.mockReturnValue(new Date("2026-11-05T12:00:00.000Z"));
    await context.service.contactFeedbackSubmitter(contactCommand("email"));
    expect(context.emails.sendEmail).toHaveBeenCalledTimes(2);
    for (const [sent] of context.emails.sendEmail.mock.calls) {
      expect(sent).toMatchObject({ requestedAt: INITIAL_TIME, requestKey: "fbc_1", source: { kind: "feedback", id: "fb_1" }, recipient: { kind: "external", address: "original@example.com" } });
    }
    expect(context.contacts.size).toBe(1);
  });

  test("a failed local association is repaired on read without submitting more content", async () => {
    const context = fixture();
    await context.service.submitFeedback(command());
    context.repo.linkContactTarget.mockRejectedValueOnce(new Error("association down")).mockRejectedValueOnce(new Error("association down"));
    context.notifications.getNotificationByRequest.mockResolvedValueOnce(null).mockResolvedValue(publication());
    const first = await context.service.contactFeedbackSubmitter(contactCommand());
    expect(first.acceptance.state).toBe("unconfirmed");
    const repaired = await context.service.getFeedbackContact({ feedbackId: "fb_1", requestKey: CONTACT_KEY });
    expect(repaired.acceptance).toEqual({ state: "accepted", targetId: "ntf_original" });
    expect(context.notifications.publishUserNotification).toHaveBeenCalledTimes(1);
  });

  test("retired email evidence repairs an unconfirmed contact without sending replacement content", async () => {
    const context = fixture();
    const input = command();
    input.submission.contactEmail = "original@example.com";
    await context.service.submitFeedback(input);
    context.emails.findEmailRequest.mockResolvedValue({ state: "retired", messageId: "email_original", conversationId: null, acceptedAt: INITIAL_TIME, retiredAt: INITIAL_TIME });
    const result = await context.service.contactFeedbackSubmitter(contactCommand("email"));
    expect(result).toMatchObject({ replayed: true, acceptance: { state: "accepted", targetId: "email_original" }, target: { channel: "email", result: { state: "retired" } } });
    expect(context.emails.findEmailRequest).toHaveBeenCalledWith({ source: { kind: "feedback", id: "fb_1" }, requestKey: "fbc_1" });
    expect(context.emails.sendEmail).not.toHaveBeenCalled();
  });

  test("deleted users are unavailable for notification even when an external email remains", async () => {
    const context = fixture();
    const input = command();
    input.submission.contactEmail = "original@example.com";
    await context.service.submitFeedback(input);
    context.repo.userExists.mockResolvedValue(false);
    const detail = await context.service.getFeedback({ feedbackId: "fb_1" });
    expect(detail.contactOptions).toEqual({ email: { available: true, reason: null }, notification: { available: false, reason: "feedback_user_missing" } });
    await expect(context.service.contactFeedbackSubmitter(contactCommand())).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(context.repo.insertContact).not.toHaveBeenCalled();
    expect(context.notifications.publishUserNotification).not.toHaveBeenCalled();
  });
});

function command(): SubmitFeedbackCommand {
  return {
    submission: submitFeedbackSchema.parse({ submissionKey: SUBMISSION_KEY, message: "  Original report  ", locale: DEFAULT_LOCALE, captchaToken: "challenge" }),
    submitter: { userId: "submitter", source: "public_api" }, clientIp: "203.0.113.1",
  };
}

function contactCommand(channel: "email" | "notification" = "notification"): ContactFeedbackInput {
  return {
    feedbackId: "fb_1", requestKey: CONTACT_KEY,
    command: channel === "email" ? { channel, content: { subject: "Explicit message", text: "Contact original submitter" } }
      : { channel, content: { sourceLocale: DEFAULT_LOCALE, variants: [{ locale: DEFAULT_LOCALE, title: "Explicit message", body: "Contact original submitter" }] } },
  };
}

function publication(): Publication {
  return { notificationId: "ntf_original", status: "completed", publishedAt: INITIAL_TIME, expiresAt: "2026-12-02T12:00:00.000Z", recipientCount: 1 };
}

function fixture({ actor = "admin", instant = INITIAL_TIME }: { actor?: string; instant?: string } = {}) {
  const records = new Map<string, FeedbackRecord>();
  const contacts = new Map<string, FeedbackContactRecord>();
  const now = vi.fn(() => new Date(instant));
  const access = { requireAdmin: vi.fn<(scope: "admin:read" | "admin:write") => Promise<string>>().mockResolvedValue(actor) };
  const challenge = { isEnabled: vi.fn().mockResolvedValue(false), validate: vi.fn().mockResolvedValue(true) };
  const rateLimiter = { charge: vi.fn<(input: { bucket: "submit-ip" | "submit-user" | "contact-admin"; key: string }) => Promise<void>>().mockResolvedValue(undefined) };
  const emails = {
    sendEmail: vi.fn<EmailSender["sendEmail"]>(),
    findEmailRequest: vi.fn<EmailSender["findEmailRequest"]>().mockResolvedValue({ state: "not-found" }),
  };
  const notifications = {
    publishUserNotification: vi.fn<NotificationPublisher["publishUserNotification"]>().mockResolvedValue(publication()),
    getNotificationByRequest: vi.fn<NotificationPublisher["getNotificationByRequest"]>().mockResolvedValue(null),
  };
  const repo = {
    findSubmissionByKey: vi.fn<FeedbackRepo["findSubmissionByKey"]>(async ({ submissionKey }) => records.get(submissionKey)),
    findSubmission: vi.fn<FeedbackRepo["findSubmission"]>(async ({ feedbackId }) => [...records.values()].find((entry) => entry.id === feedbackId)),
    insertSubmission: vi.fn<FeedbackRepo["insertSubmission"]>(async ({ submission, submitter, now }) => {
      if (records.has(submission.submissionKey)) {
        return false;
      }
      records.set(submission.submissionKey, { ...submission, ...submitter, id: `fb_${records.size + 1}`, state: "new", revision: 0, createdAt: now, updatedAt: now, handledAt: null, handledByUserId: null });
      return true;
    }),
    userExists: vi.fn<FeedbackRepo["userExists"]>(async ({ userId }) => userId !== null),
    listSubmissions: vi.fn<FeedbackRepo["listSubmissions"]>(async () => ({ entries: [...records.values()], totalCount: records.size })),
    setHandling: vi.fn<FeedbackRepo["setHandling"]>(async ({ feedbackId, revision, previousState, state, actorUserId, now }) => {
      const entry = [...records.values()].find((record) => record.id === feedbackId);
      if (!entry || entry.revision !== revision || entry.state !== previousState) {
        return false;
      }
      records.set(entry.submissionKey, { ...entry, state, revision: revision + 1, updatedAt: now, handledAt: state === "handled" ? now : null, handledByUserId: state === "handled" ? actorUserId : null });
      return true;
    }),
    findContactByKey: vi.fn<FeedbackRepo["findContactByKey"]>(async ({ requestKey }) => contacts.get(requestKey)),
    insertContact: vi.fn<FeedbackRepo["insertContact"]>(async ({ requestKey, feedbackId, actorUserId, target, now }) => {
      if (!contacts.has(requestKey)) {
        contacts.set(requestKey, { id: `fbc_${contacts.size + 1}`, requestKey, feedbackId, actorUserId, channel: target.channel,
          recipientEmail: target.channel === "email" ? target.address : null, recipientUserId: target.channel === "notification" ? target.userId : null,
          acceptanceState: "unconfirmed", targetId: null, lastErrorCode: null, createdAt: now, updatedAt: now });
      }
    }),
    listContacts: vi.fn<FeedbackRepo["listContacts"]>(async () => ({ entries: [...contacts.values()], totalCount: contacts.size })),
    linkContactTarget: vi.fn<FeedbackRepo["linkContactTarget"]>(async ({ contactId, targetId, now }) => {
      const entry = [...contacts.values()].find((contact) => contact.id === contactId);
      if (!entry || entry.targetId) {
        return undefined;
      }
      const updated: FeedbackContactRecord = { ...entry, targetId, acceptanceState: "accepted", lastErrorCode: null, updatedAt: now };
      contacts.set(entry.requestKey, updated);
      return updated;
    }),
    recordContactFailure: vi.fn<FeedbackRepo["recordContactFailure"]>(async ({ contactId, state, code, now }) => {
      const entry = [...contacts.values()].find((contact) => contact.id === contactId);
      if (entry && !entry.targetId) {
        contacts.set(entry.requestKey, { ...entry, acceptanceState: state, lastErrorCode: code, updatedAt: now });
      }
    }),
  } satisfies FeedbackRepo;
  return { service: createFeedbackService({ repo, access, challenge, rateLimiter, emails, notifications, now }), records, contacts, repo, access, challenge, rateLimiter, emails, notifications, now };
}
