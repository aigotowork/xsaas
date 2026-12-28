/** @aiPurpose Check feedback identity, normalization, handling and fixed target rules without storage mocks. */
import { describe, expect, it } from "vitest";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { contactFeedbackSchema, publicFeedbackBodySchema, submitFeedbackSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { createRandomUuid } from "@xsaas/saas-server/runtime/utils/random-token.ts";

import type { SubmitFeedbackCommand } from "../model/index";
import { isSameFeedbackSubmission, selectFeedbackContactTarget, selectFeedbackHandling } from "../rules";

const submissionKey = "dd1a912b-759c-4c4f-b311-827888df5bbb";

function command(): SubmitFeedbackCommand {
  return {
    submission: submitFeedbackSchema.parse({ submissionKey, message: "  A\r\nproblem\r here  ", contactEmail: " User@Example.COM ", locale: DEFAULT_LOCALE }),
    submitter: { userId: null, source: "web_form" },
    clientIp: null,
  };
}

describe("feedback identity and immutable retry", () => {
  it("accepts browser-generated UUIDs for submissions and contacts without changing the wire contract", () => {
    const requestKey = createRandomUuid();
    expect(submitFeedbackSchema.safeParse({ ...command().submission, submissionKey: requestKey }).success).toBe(true);
    expect(contactFeedbackSchema.safeParse({ feedbackId: "fb_original", requestKey,
      command: { channel: "email", content: { subject: "Reply", text: "Response" } } }).success).toBe(true);
  });

  it("normalizes plain text and optional email without deriving an account", () => {
    const { submission, submitter } = command();
    expect(submission.message).toBe("A\nproblem\n here");
    expect(submission.contactEmail).toBe("user@example.com");
    expect(submitter.userId).toBeNull();
    expect(submitFeedbackSchema.parse({ ...submission, contactEmail: "  " }).contactEmail).toBeNull();
    expect(submitFeedbackSchema.parse({ ...submission, contactEmail: undefined }).contactEmail).toBeNull();
  });

  it("accepts an identical retry across entrypoints and challenge tokens", () => {
    const original = command();
    const existing = { ...original.submission, userId: null };
    expect(isSameFeedbackSubmission({ existing, command: { ...original, submitter: { userId: null, source: "public_api" }, submission: { ...original.submission, captchaToken: "consumed" } } })).toBe(true);
  });

  it("refuses changed trusted identity, body, email, pathname or locale", () => {
    const original = command();
    const existing = { ...original.submission, userId: null };
    expect(isSameFeedbackSubmission({ existing, command: { ...original, submitter: { ...original.submitter, userId: "usr_other" } } })).toBe(false);
    for (const change of [{ message: "other" }, { contactEmail: null }, { sourcePath: "/other" }]) {
      expect(isSameFeedbackSubmission({ existing, command: { ...original, submission: { ...original.submission, ...change } } })).toBe(false);
    }
  });

  it("rejects invented identities and provenance at both entry schemas", () => {
    const input = command().submission;
    for (const field of ["userId", "source", "state", "actor", "handledByUserId"]) {
      expect(submitFeedbackSchema.safeParse({ ...input, [field]: "forged" }).success).toBe(false);
      const { submissionKey: __key, ...body } = input;
      expect(publicFeedbackBodySchema.safeParse({ ...body, [field]: "forged" }).success).toBe(false);
    }
    expect(publicFeedbackBodySchema.safeParse(input).success).toBe(false);
  });

  it("enforces domain length, UUID v4 and pathname limits", () => {
    const input = command().submission;
    for (const value of [{ message: " " }, { message: "a".repeat(4_001) }, { submissionKey: "dd1a912b-759c-1c4f-b311-827888df5bbb" },
      { sourcePath: "//other.example/path" }, { sourcePath: "/path?secret=x" }, { sourcePath: "/path#fragment" }, { sourcePath: "/\\evil" }, { sourcePath: "/bad\npath" }]) {
      expect(submitFeedbackSchema.safeParse({ ...input, ...value }).success).toBe(false);
    }
  });
});

describe("fixed feedback contact targets and commands", () => {
  it("keeps the filled external email independent of the original account", () => {
    const feedback = { contactEmail: "external@example.com", userId: "original-user" };
    expect(selectFeedbackContactTarget({ feedback, channel: "email", relatedUserExists: false })).toEqual({ channel: "email", address: feedback.contactEmail });
    expect(selectFeedbackContactTarget({ feedback, channel: "notification", relatedUserExists: true })).toEqual({ channel: "notification", userId: feedback.userId });
    expect(selectFeedbackContactTarget({ feedback, channel: "notification", relatedUserExists: false })).toEqual({ reason: "feedback_user_missing" });
  });

  it("never fills a missing target from the other identity", () => {
    expect(selectFeedbackContactTarget({ feedback: { contactEmail: null, userId: "original-user" }, channel: "email", relatedUserExists: true })).toEqual({ reason: "feedback_email_missing" });
    expect(selectFeedbackContactTarget({ feedback: { contactEmail: "external@example.com", userId: null }, channel: "notification", relatedUserExists: true })).toEqual({ reason: "feedback_user_missing" });
  });

  it("accepts only explicit content and server-selected targets, identity and request time", () => {
    const input = { feedbackId: "fb_original", requestKey: submissionKey, command: { channel: "email", content: { subject: "Subject", text: "Text" } } };
    expect(contactFeedbackSchema.safeParse(input).success).toBe(true);
    for (const field of ["recipientEmail", "recipientUserId", "actorUserId", "actor", "requestedAt", "contactId"]) {
      expect(contactFeedbackSchema.safeParse({ ...input, [field]: "forged" }).success).toBe(false);
    }
    expect(contactFeedbackSchema.safeParse({ ...input, command: { ...input.command, content: { ...input.command.content, text: "a".repeat(4_001) } } }).success).toBe(false);
  });

  it("rejects notification deep links and arbitrary destinations in this feedback flow", () => {
    const content = { sourceLocale: DEFAULT_LOCALE, variants: [{ locale: DEFAULT_LOCALE, title: "Title", body: "Body" }] };
    const input = { feedbackId: "fb_original", requestKey: submissionKey, command: { channel: "notification", content } };
    expect(contactFeedbackSchema.safeParse(input).success).toBe(true);
    expect(contactFeedbackSchema.safeParse({ ...input, command: { ...input.command, content: { ...content, target: "/admin/feedback/fb_original" } } }).success).toBe(false);
    expect(contactFeedbackSchema.safeParse({ ...input, command: { ...input.command, userId: "other-user" } }).success).toBe(false);
  });
});

describe("administrator handling decision", () => {
  it("preserves an already achieved state even on an old revision", () => {
    expect(selectFeedbackHandling({ current: { state: "handled", revision: 5 }, command: { state: "handled", expectedRevision: 0 } })).toBe("unchanged");
  });
  it("requires a current revision to change or reopen", () => {
    expect(selectFeedbackHandling({ current: { state: "handled", revision: 5 }, command: { state: "new", expectedRevision: 4 } })).toBe("conflict");
    expect(selectFeedbackHandling({ current: { state: "handled", revision: 5 }, command: { state: "new", expectedRevision: 5 } })).toBe("update");
  });
});
