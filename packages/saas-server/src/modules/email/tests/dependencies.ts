/** @aiPurpose Supply explicit inert email infrastructure for isolated policy tests. */
import { vi } from "vitest";
import type { EmailDependencies } from "../ports";
import type { EmailRepo } from "@xsaas/saas-server/modules/email/repository/contracts.ts";

export function emailDependencies(overrides: Partial<EmailDependencies> = {}): EmailDependencies {
  return {
    repo: {} as EmailRepo,
    content: { get: vi.fn(), put: vi.fn(), head: vi.fn(), list: vi.fn(), delete: vi.fn() },
    cursor: { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
    wakeup: vi.fn(),
    transport: vi.fn(),
    identities: { verifiedRecipient: vi.fn(), matchVerifiedAddress: vi.fn(), legacyContentExpiry: vi.fn() },
    config: { from: "sender@example.org", fromName: "Test", replyTo: "support@example.org", accountId: "test-account" },
    bindings: { email: true, content: true, queue: true },
    simulated: false,
    now: () => new Date("2026-11-02T12:00:00.000Z"),
    renderTransactional: vi.fn(),
    logSimulation: vi.fn(),
    ...overrides,
  };
}
