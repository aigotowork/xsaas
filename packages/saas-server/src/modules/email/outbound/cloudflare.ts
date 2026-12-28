/** @aiPurpose Isolates Cloudflare acceptance from delivery and local simulation. */
import "server-only";
import type { EmailTransportResult, PreparedEmailMessage } from "../contracts";

const REJECTION_CODES = new Set([
  "E_VALIDATION_ERROR", "E_FIELD_MISSING", "E_TOO_MANY_RECIPIENTS", "E_TOO_MANY_ATTACHMENTS",
  "E_SENDER_NOT_VERIFIED", "E_RECIPIENT_NOT_ALLOWED", "E_RECIPIENT_SUPPRESSED", "E_ACCOUNT_SUSPENDED",
  "E_SENDER_DOMAIN_NOT_AVAILABLE", "E_CONTENT_TOO_LARGE", "E_HEADER_NOT_ALLOWED", "E_HEADER_USE_API_FIELD",
  "E_HEADER_VALUE_INVALID", "E_HEADER_VALUE_TOO_LONG", "E_HEADER_NAME_INVALID", "E_HEADERS_TOO_LARGE", "E_HEADERS_TOO_MANY",
  "E_RATE_LIMIT_EXCEEDED", "E_DAILY_LIMIT_EXCEEDED",
]);
const TRANSIENT_REJECTIONS = new Set(["E_RATE_LIMIT_EXCEEDED", "E_DAILY_LIMIT_EXCEEDED"]);

/** @aiPurpose Sends one prepared snapshot. @aiUsage Call only after a durable attempt claim; localhost never invokes the remote binding. */
export function createCloudflareEmailTransport({ binding, simulated }: { binding: SendEmail | undefined; simulated: boolean }): (message: PreparedEmailMessage) => Promise<EmailTransportResult> {
  return sendCloudflareEmail;

  async function sendCloudflareEmail(message: PreparedEmailMessage): Promise<EmailTransportResult> {
    if (simulated) {
      return { kind: "simulated" };
    }
    if (!binding) {
      return { kind: "not-accepted", code: "EMAIL_BINDING_MISSING", retryAfterSeconds: null };
    }
    try {
      const result = await binding.send(message);
      if (!result.messageId) {
        return { kind: "unknown", code: "EMAIL_RESULT_MISSING" };
      }
      return { kind: "accepted", providerMessageId: result.messageId };
    } catch (error) {
      return classifyEmailFailure(error);
    }
  }

}

/** @aiPurpose Distinguishes documented pre-acceptance rejection from ambiguous errors. @aiUsage Never log the provider error message; it may contain recipient or content. */
export function classifyEmailFailure(error: unknown): Exclude<EmailTransportResult, { kind: "accepted" } | { kind: "simulated" }> {
  const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : null;
  if (code && REJECTION_CODES.has(code)) {
    return { kind: "not-accepted", code, retryAfterSeconds: TRANSIENT_REJECTIONS.has(code) ? (code === "E_DAILY_LIMIT_EXCEEDED" ? 86_400 : 60) : null };
  }
  return { kind: "unknown", code: code === "E_DELIVERY_FAILED" || code === "E_INTERNAL_SERVER_ERROR" ? code : "EMAIL_TRANSPORT_UNKNOWN" };
}
