import type { AuthProofUserRepo, AuthAnalyticsRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
/** @aiPurpose Require explicit committed facts and native proof authority for auth policies. */

import type { AccountWorkspaceAnalytics } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/contracts.ts";
import type { AccountWorkspaceAttribution } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/facts.ts";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";

export interface CurrentSessionDependencies {
  readCookieSession(): Promise<CookieSession | null>;
  touchUserLastActiveAt(userId: string): void;
}

export interface AuthAnalyticsDependencies {
  facts: AuthAnalyticsRepo;
  accountWorkspace: AccountWorkspaceAnalytics;
  readAttribution(input: { headers: Headers; userId: string | null }): Promise<AccountWorkspaceAttribution>;
  now: () => Date;
}

export interface AuthEmailProofDependencies {
  authority: Promise<{
    secret: string;
    internalAdapter: { findVerificationValue(identifier: string): Promise<{ value: string; expiresAt: Date } | null> };
  }>;
  users: AuthProofUserRepo;
  now: () => number;
}
