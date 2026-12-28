import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { ServerConfig, AuthProvider } from "@xsaas/saas-server/contracts/configuration.ts";
import type { hashPassword, verifyPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import type { consumeRateLimit } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import type { resetRateLimit } from "@xsaas/saas-cloudflare/runtime/rate-limit.ts";
import type { AuthPromotionWrites } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import type { TransactionalEmailSender } from "@xsaas/saas-server/modules/email/contracts.ts";
import type { RegistrationPolicy, AuthAnalytics } from "@xsaas/saas-server/modules/identity/auth/contracts.ts";
import type { StripeWebhookPlugin } from "@xsaas/saas-server/modules/identity/auth/stripe/webhook.ts";

interface AuthServerBaseDependencies {
  /** Finite application-selected origins; omitted inputs retain the canonical site only. */
  trustedOrigins?: readonly string[];
  stripeWebhookPlugin: StripeWebhookPlugin | null;
  db: ReturnType<typeof getDB>;
  config: ServerConfig;
  passwords: { hashPassword: typeof hashPassword; verifyPassword: typeof verifyPassword };
  throttles: { consume: typeof consumeRateLimit; reset: typeof resetRateLimit };
  now: () => Date;
  newRequestKey: () => string;
}

export interface FullAuthServerDependencies extends AuthServerBaseDependencies {
  mode: "full";
  providers(): Promise<readonly AuthProvider[]>;
  validateCaptcha(token: string): Promise<boolean>;
  registrationPolicy: RegistrationPolicy;
  promotion?: AuthPromotionWrites & { recordEmailVerified(input: { userId: string }): Promise<void> };
  readReferralCandidate?(input: { headers?: Headers; explicitCode?: string }): Promise<string | null>;
  email: Pick<TransactionalEmailSender, "sendPasswordResetEmail" | "sendVerificationEmail">;
  analytics?: AuthAnalytics;
}

export interface PasswordSessionAuthServerDependencies extends AuthServerBaseDependencies {
  mode: "password-session";
  stripeWebhookPlugin: null;
}

export type AuthServerDependencies = FullAuthServerDependencies | PasswordSessionAuthServerDependencies;
