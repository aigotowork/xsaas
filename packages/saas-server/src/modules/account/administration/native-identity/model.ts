/** @aiPurpose Define safe incoming identity, browser-session and diagnostic projections. */
import type { AuthProvider } from "@xsaas/app/config/contracts.ts";
import type { EmailDelivery, EmailSubmission } from "@xsaas/saas-server/modules/email/contracts.ts";

export interface AdminAuthenticationMethod {
  id: string;
  kind: "password" | "provider" | "passkey";
  name: string | null;
  providerType: AuthProvider["type"] | null;
  count: number;
  available: boolean;
}

export interface AdminAccountMethodFact {
  providerId: string;
  passwordSet: boolean;
}

export interface AdminBrowserSession {
  /** Database row identifier only; Better Auth authenticates with a separate, excluded token. */
  id: string;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AdminBrowserSessionPage {
  items: AdminBrowserSession[];
  page: number;
  hasMore: boolean;
  capturedAt: Date;
}

export interface AdminAuthenticationEvent {
  id: string;
  name: string;
  method: string | null;
  occurredAt: Date;
}

export interface AdminAuthenticationEmail {
  id: string;
  type: string | null;
  createdAt: Date;
  acceptedAt: Date | null;
  submission: EmailSubmission | null;
  delivery: EmailDelivery | null;
  failureCode: string | null;
}

export interface AdminIdentityDiagnostics {
  events: AdminAuthenticationEvent[];
  emails: AdminAuthenticationEmail[];
  eventsTruncated: boolean;
  emailsTruncated: boolean;
  capturedAt: Date;
}
