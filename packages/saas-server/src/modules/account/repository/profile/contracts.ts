/** @aiPurpose Define owner-scoped profile and session storage. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { UserSettingsSchema } from "@xsaas/saas-server/modules/identity/schemas/settings.schema.ts";
import type { SessionUser } from "@xsaas/saas-server/modules/account/model.ts";

export interface AccountProfileRepo {
  setUserLocale(input: { userId: string; locale: Locale }): Promise<void>;
  writeUserProfile(input: { userId: string; input: UserSettingsSchema }): Promise<{
    previousUser: SessionUser | undefined; updatedUser: SessionUser | undefined;
  }>;
}

export interface AccountSessionRepo {
  listLive(input: { userId: string; now: Date }): Promise<AccountSessionRecord[]>;
  delete(input: { sessionId: string; userId: string }): Promise<void>;
}

interface AccountSessionRecord {
  id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
  selectedTeam: string | null;
}
