import { beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
const ports = { put: vi.fn(), accept: vi.fn() };
import { emailDependencies } from "../dependencies";
import type { EmailRepo } from "@xsaas/saas-server/modules/email/repository/contracts.ts";
const { createEmailReceiver } = await import("../../inbound/ingest");
const dependencies = emailDependencies();
const { ingestEmail } = createEmailReceiver({
  ...dependencies,
  content: { ...dependencies.content, put: ports.put },
  repo: { acceptInboundEmail: ports.accept } as unknown as EmailRepo,
});

beforeEach(() => {
  ports.put.mockReset();
  ports.accept.mockReset();
});

test.each(["reject", "null"])("R2 %s cannot create a D1 receipt", async (fault) => {
  if (fault === "reject") {
    ports.put.mockRejectedValue(new Error("R2 unavailable"));
  } else {
    ports.put.mockResolvedValue(null);
  }
  await expect(ingestEmail({ envelopeFrom: null, envelopeTo: "support@example.org", receivedAt: new Date().toISOString(), rawBytesHint: 1, raw: new Blob(["\r\nbody"]).stream() })).rejects.toThrow();
  expect(ports.accept).not.toHaveBeenCalled();
});
