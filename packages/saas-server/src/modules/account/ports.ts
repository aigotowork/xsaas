import type { AccountProfileRepo, AccountSessionRepo } from "@xsaas/saas-server/modules/account/repository/profile/index.ts";
/** @aiPurpose State account persistence, current identity and post-commit effects. */

import type { CmsAuthorService } from "@xsaas/saas-server/modules/cms/index.ts";
import type { AccountAccess } from "./access";
import type { AccountRecoveryAuth } from "./contracts";
export type { AccountRecoveryAuth } from "./contracts";
export type { AccountAccess } from "./access";

export interface AccountProfileEffects {
  invalidateAuthor: CmsAuthorService["invalidateCmsAuthorAfterUserWrite"];
  refreshSessions(input: { userId: string }): Promise<void>;
  runInBackground(task: Promise<unknown>): void;
}
export interface AccountDependencies {
  access: AccountAccess;
  profiles: AccountProfileRepo;
  sessions: AccountSessionRepo;
  effects: AccountProfileEffects;
  now: () => Date;
}

export interface AccountRecoveryDependencies {
  auth: AccountRecoveryAuth;
  captcha: {
    isEnabled(): Promise<boolean>;
    validate(token: string): Promise<boolean>;
  };
}
