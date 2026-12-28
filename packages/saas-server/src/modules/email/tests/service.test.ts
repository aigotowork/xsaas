/** @aiPurpose Verify instance clocks, identity isolation and failed recovery with native injected dependencies. */
import { expect, test, vi } from "vitest";
import { createEmailService } from "../service";
import type { EmailMessage } from "../model";
import type { EmailRepo } from "@xsaas/saas-server/modules/email/repository/contracts.ts";
import { emailDependencies } from "./dependencies";

vi.mock("server-only", () => ({}));

test("two service instances apply their own clock before resolving an identity", async () => {
  const firstDependencies = emailDependencies({
    repo: { findRequest: vi.fn(async () => null) } as unknown as EmailRepo,
    config: { from: undefined, fromName: undefined, replyTo: undefined, accountId: undefined },
  });
  const secondDependencies = emailDependencies({ ...firstDependencies, now: () => new Date("2026-12-02T12:00:00.000Z"), identities: { ...firstDependencies.identities, verifiedRecipient: vi.fn() } });
  vi.mocked(firstDependencies.identities.verifiedRecipient).mockResolvedValue("verified@example.org");
  const first = createEmailService(firstDependencies);
  const second = createEmailService(secondDependencies);
  const command = { source: { kind: "test", id: "test" }, requestKey: "original", requestedAt: "2026-11-02T12:00:00.000Z", recipient: { kind: "user" as const, userId: "user" }, content: { subject: "Subject", text: "Message" } };
  await expect(first.sender.sendEmail(command)).rejects.toMatchObject({ code: "EMAIL_SUPPORT_NOT_READY" });
  await expect(second.sender.sendEmail(command)).rejects.toMatchObject({ code: "EMAIL_REQUEST_EXPIRED" });
  expect(firstDependencies.identities.verifiedRecipient).toHaveBeenCalledExactlyOnceWith({ userId: "user" });
  expect(secondDependencies.identities.verifiedRecipient).not.toHaveBeenCalled();
});

test("an unreadable original key never becomes absence or authorizes new content", async () => {
  const dependencies = emailDependencies({
    repo: { findRequest: vi.fn(async () => { throw new Error("private SQL failure"); }) } as unknown as EmailRepo,
  });
  const email = createEmailService(dependencies);
  const key = { source: { kind: "feedback", id: "feedback" }, requestKey: "original" };
  await expect(email.sender.findEmailRequest(key)).rejects.toMatchObject({ code: "EMAIL_STORAGE_UNAVAILABLE" });
  await expect(email.sender.sendEmail({ ...key, requestedAt: dependencies.now().toISOString(), recipient: { kind: "external", address: "recipient@example.org" }, content: { subject: "Subject", text: "Body" } })).rejects.toMatchObject({ code: "EMAIL_STORAGE_UNAVAILABLE" });
  expect(dependencies.content.put).not.toHaveBeenCalled();
  expect(dependencies.wakeup).not.toHaveBeenCalled();
  expect(dependencies.transport).not.toHaveBeenCalled();
});

test.each(["unknown", "accepted", "simulated"])("redelivery of %s never reaches the transport", async (submission) => {
  const message = { direction: "outbound", submission } as EmailMessage;
  const dependencies = emailDependencies({ repo: { findMessage: vi.fn(async () => message) } as unknown as EmailRepo });
  await createEmailService(dependencies).worker.dispatchEmail({ messageId: "original-message" });
  expect(dependencies.transport).not.toHaveBeenCalled();
  expect(dependencies.content.get).not.toHaveBeenCalled();
});
