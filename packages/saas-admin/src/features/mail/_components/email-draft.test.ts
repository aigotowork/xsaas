/** @aiPurpose Protect original email command identity and target isolation during browser draft recovery. */
import { expect, test } from "vitest";
import { restoreEmailDraft } from "./email-draft";
import type { ComposeEmailInput } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";

const original: ComposeEmailInput = {
  requestKey: "original-request-key", requestedAt: "2026-11-01T00:00:00.000Z", inboundMessageId: null,
  recipient: { kind: "user", userId: "original-user" }, content: { subject: "Original subject", text: "Original text" },
};

test("restores the exact original command instead of generating another key or time", () => {
  expect(restoreEmailDraft({ value: original, inboundMessageId: null, userId: "original-user" })).toEqual(original);
});

test("incomplete drafts remain recoverable before they are valid send commands", () => {
  const incomplete = { ...original, recipient: { kind: "external", address: "unfinished@" }, content: { subject: "", text: "" } };
  expect(restoreEmailDraft({ value: incomplete, inboundMessageId: null, userId: null })).toEqual(incomplete);
});

test("a restored command cannot escape the fixed contextual user or reply", () => {
  expect(restoreEmailDraft({ value: original, inboundMessageId: null, userId: "other-user" })).toBeNull();
  expect(restoreEmailDraft({ value: original, inboundMessageId: "inbound-message", userId: null })).toBeNull();
  const reply = { ...original, inboundMessageId: "inbound-message", recipient: null, content: { subject: "", text: "Reply text" } };
  expect(restoreEmailDraft({ value: reply, inboundMessageId: "inbound-message", userId: null })).toEqual(reply);
  expect(restoreEmailDraft({ value: reply, inboundMessageId: "other-inbound", userId: null })).toBeNull();
});

test.each([null, "malformed stored value", {}, { ...original, requestedAt: "invalid" }, { ...original, requestKey: "" }])("ignores unusable stored drafts without replacing the current input", (value) => {
  expect(restoreEmailDraft({ value, inboundMessageId: null, userId: "original-user" })).toBeNull();
});
