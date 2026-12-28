/** @aiPurpose Reports local configuration and durable failures without asserting remote delivery setup. */
import type { EmailReader, EmailDiagnosticView } from "../contracts";
import { EMAIL_REMOTE_CHECK_KEYS } from "../contracts";
import "server-only";
import type { EmailDependencies } from "../ports";
import { EMAIL_PROVIDER_CONSOLE_URL } from "../constants";

import { buildSupportReplyAddress } from "../rules";

export function createEmailDiagnostics(dependencies: EmailDependencies): Pick<EmailReader, "getEmailDiagnostics"> {
  return { getEmailDiagnostics };

  /** @aiUsage Admin adapters authorize before invoking. A failed D1 read throws; it never becomes zero failures. */
  async function getEmailDiagnostics(): Promise<EmailDiagnosticView> {
    const config = dependencies.config;
    const failures = await dependencies.repo.countFailures();
    return {
      mode: dependencies.simulated ? "local-simulation" : "remote-capable",
      localChecks: [
        { key: "from", state: config.from ? "present" : "missing" },
        { key: "support-reply-address", state: !config.replyTo ? "missing" : buildSupportReplyAddress({ baseAddress: config.replyTo, token: "x".repeat(22) }) ? "present" : "invalid" },
        { key: "email-binding", state: dependencies.bindings.email ? "present" : "missing" },
        { key: "r2-binding", state: dependencies.bindings.content ? "present" : "missing" },
        { key: "queue-binding", state: dependencies.bindings.queue ? "present" : "missing" },
      ],
      remoteChecks: EMAIL_REMOTE_CHECK_KEYS.map((key) => ({ key, state: "unverified", checkedAt: null })),
      failures,
      providerConsoleUrl: EMAIL_PROVIDER_CONSOLE_URL,
    };
  }
}
