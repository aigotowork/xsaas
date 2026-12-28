/** @aiPurpose Verify that native persistence decisions preserve retention failure and deletion order. */
import { expect, test, vi } from "vitest";
import { createEmailMaintenance } from "../maintenance";
import type { EmailMessage } from "../model";
import type { EmailRepo } from "@xsaas/saas-server/modules/email/repository/contracts.ts";
import { emailDependencies } from "./dependencies";

vi.mock("server-only", () => ({}));

test("a competing purge freeze returns without deleting its objects", async () => {
  const dependencies = emailDependencies({
    repo: {
      findMessage: vi.fn(async () => ({ purpose: "support", submission: "accepted", bodyState: "ready" }) as EmailMessage),
      freezeContentForPurge: vi.fn(async () => ({ state: "purging" })),
      completeContentPurge: vi.fn(),
    } as unknown as EmailRepo,
  });
  await expect(createEmailMaintenance(dependencies).deleteEmailContent({ messageId: "message" })).resolves.toEqual({ state: "purging" });
  expect(dependencies.content.delete).not.toHaveBeenCalled();
  expect(dependencies.repo.completeContentPurge).not.toHaveBeenCalled();
});

test("a frozen manifest is deleted in one array before metadata retirement", async () => {
  const order: string[] = [];
  const keys = ["mail/raw", "mail/body"];
  const dependencies = emailDependencies({
    repo: {
      findMessage: vi.fn(async () => ({ id: "message", conversationId: "conversation", purpose: "support", submission: "accepted", bodyState: "purging" }) as EmailMessage),
      freezeContentForPurge: vi.fn(async () => {
        order.push("freeze");
        return { state: "ready", keys };
      }),
      completeContentPurge: vi.fn(async () => {
        order.push("retire");
      }),
    } as unknown as EmailRepo,
  });
  vi.mocked(dependencies.content.delete).mockImplementation(async () => {
    order.push("delete");
  });
  const maintenance = createEmailMaintenance(dependencies);
  await expect(maintenance.deleteEmailContent({ messageId: "message" })).resolves.toEqual({ state: "expired" });
  expect(order).toEqual(["freeze", "delete", "retire"]);
  expect(dependencies.content.delete).toHaveBeenCalledExactlyOnceWith(keys);

  vi.mocked(dependencies.repo.completeContentPurge).mockClear();
  vi.mocked(dependencies.content.delete).mockRejectedValueOnce(new Error("R2 unavailable"));
  await expect(maintenance.deleteEmailContent({ messageId: "message" })).rejects.toThrow("R2 unavailable");
  expect(dependencies.repo.completeContentPurge).not.toHaveBeenCalled();
});

test("failed primary reference reads abort orphan deletion", async () => {
  const dependencies = emailDependencies({
    repo: {
      listExpiredContent: vi.fn(async () => []),
      pruneExpiredMessages: vi.fn(),
      pruneRetiredMetadata: vi.fn(),
      countActiveParses: vi.fn(async () => 0),
      findReferencedContentKeys: vi.fn(async () => {
        throw new Error("primary unavailable");
      }),
    } as unknown as EmailRepo,
  });
  vi.mocked(dependencies.content.list).mockResolvedValue({ objects: [{ key: "mail/orphan", uploaded: new Date(0) }], truncated: false });
  await expect(createEmailMaintenance(dependencies).runEmailRetention()).rejects.toThrow("primary unavailable");
  expect(dependencies.content.delete).not.toHaveBeenCalled();
  expect(dependencies.cursor.put).not.toHaveBeenCalled();
  expect(dependencies.cursor.delete).not.toHaveBeenCalled();
});
