/** @aiPurpose Owns deterministic address, delivery and content-retention decisions. */
import { normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";
import type { EmailMessage, EmailSubmission } from "./model";
import { EMAIL_MAX_ATTEMPTS, EMAIL_PROTECTED_SUPPORT_SUBMISSIONS, EMAIL_UNKNOWN_AFTER_MS } from "./constants";

/** @aiPurpose Recognizes support addresses without treating a reply token as identity. @aiUsage Call for envelope routing before durable ingest. */
export function parseSupportRecipient({ address, baseAddress }: { address: string; baseAddress: string }): { detail: string | null } | null {
  const base = normalizeEmail(baseAddress);
  const recipient = normalizeEmail(address);
  if (recipient === base) {
    return { detail: null };
  }
  const at = base.lastIndexOf("@");
  if (at < 1 || at === base.length - 1) {
    return null;
  }
  const local = base.slice(0, at);
  const domain = base.slice(at + 1);
  const prefix = `${local}+`;
  const suffix = `@${domain}`;
  if (!recipient.startsWith(prefix) || !recipient.endsWith(suffix)) {
    return null;
  }
  const detail = address.trim().slice(prefix.length, -suffix.length);
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(detail) || local.length + detail.length + 1 > 64) {
    return null;
  }
  return { detail };
}

/** @aiPurpose Constructs a routable plus reply address from a configured mailbox. @aiUsage Null means support configuration cannot express the conversation token. */
export function buildSupportReplyAddress({ baseAddress, token }: { baseAddress: string; token: string }): string | null {
  const base = normalizeEmail(baseAddress);
  const at = base.lastIndexOf("@");
  if (at < 1 || !/^[A-Za-z0-9_-]{1,32}$/.test(token) || at + token.length + 1 > 64) {
    return null;
  }
  return `${base.slice(0, at)}+${token}${base.slice(at)}`;
}

/** @aiPurpose Refuses retries when a transport effect may already have happened. @aiUsage This decision never grants another SMTP attempt after a lost result. */
export function selectEmailRetry({ submission, attempts }: { submission: EmailSubmission | null; attempts: number }): string | null {
  if (submission === "sending" || submission === "unknown" || submission === "accepted" || submission === "simulated") {
    return "EMAIL_RETRY_UNSAFE";
  }
  if (attempts >= EMAIL_MAX_ATTEMPTS) {
    return "EMAIL_ATTEMPTS_EXHAUSTED";
  }
  return null;
}

/** @aiPurpose Select the original claim when its sending result has been lost past the recovery boundary. */
export function selectStaleEmailAttempt({ message, now }: {
  message: Pick<EmailMessage, "submission" | "activeAttemptToken" | "updatedAt">; now: Date;
}): string | null {
  return message.submission === "sending" && message.updatedAt.getTime() <= now.getTime() - EMAIL_UNKNOWN_AFTER_MS
    ? message.activeAttemptToken : null;
}

/** @aiPurpose Keeps unknown support evidence while allowing expired authentication secrets to disappear. @aiUsage Use the same predicate for deletion admission and the sweep. */
export function mayPurgeEmailContent({ purpose, submission }: { purpose: "support" | "transactional"; submission: EmailSubmission | null }): boolean {
  return purpose === "transactional" || !EMAIL_PROTECTED_SUPPORT_SUBMISSIONS.some((protectedSubmission) => protectedSubmission === submission);
}
