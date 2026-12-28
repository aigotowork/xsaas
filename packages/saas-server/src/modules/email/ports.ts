/** @aiPurpose State the capabilities required to run email behavior. */
import type { EmailRepo } from "@xsaas/saas-server/modules/email/repository/index.ts";
import type { EmailSendJobPayload, EmailTransportResult, PreparedEmailMessage } from "./contracts";

export interface EmailDependencies {
  repo: EmailRepo;
  content: EmailContentStorage;
  cursor: EmailRetentionCursor;
  wakeup(input: { kind: "parse" | "send"; messageId: string; runAt: string }): Promise<void>;
  transport(message: PreparedEmailMessage): Promise<EmailTransportResult>;
  identities: {
    verifiedRecipient(input: { userId: string }): Promise<string | null>;
    matchVerifiedAddress(input: { address: string }): Promise<string | null>;
    legacyContentExpiry(input: { payload: EmailSendJobPayload }): Promise<{ state: "valid"; expiresAt: string | null } | { state: "expired" }>;
  };
  config: { from: string | undefined; fromName: string | undefined; replyTo: string | undefined; accountId: string | undefined };
  bindings: { email: boolean; content: boolean; queue: boolean };
  simulated: boolean;
  now(): Date;
  renderTransactional(payload: EmailSendJobPayload): Promise<{ to: string; subject: string; text?: string; html?: string }>;
  logSimulation(message: PreparedEmailMessage & { type: string }): void;
}

export interface EmailStoredContent {
  body: ReadableStream<Uint8Array>;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
  json<T>(): Promise<T>;
}

export interface EmailContentStorage {
  get(key: string): Promise<EmailStoredContent | null>;
  put(key: string, value: string | Uint8Array, options?: {
    httpMetadata?: { contentType: string };
    customMetadata?: Record<string, string>;
  }): Promise<{ key: string } | null>;
  head(key: string): Promise<{ key: string } | null>;
  list(options: { prefix: string; cursor?: string; limit: number }): Promise<{
    objects: Array<{ key: string; uploaded: Date }>;
    truncated: boolean;
    cursor?: string;
  }>;
  delete(keys: string | string[]): Promise<void>;
}

export interface EmailRetentionCursor {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
  delete(key: string): Promise<void>;
}
