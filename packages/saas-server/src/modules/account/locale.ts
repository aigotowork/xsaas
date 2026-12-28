/** @aiPurpose Persist the native optional signed-in locale preference independently of profile effects. */
import "server-only";
import type { AccountAccess } from "./access";
import type { AccountProfile } from "./contracts";
import type { AccountProfileRepo } from "./repository/profile/index";

export function createAccountLocalePreference({ access, repo }: {
  access: Pick<AccountAccess, "getCurrentSession">;
  repo: Pick<AccountProfileRepo, "setUserLocale">;
}): Pick<AccountProfile, "setUserLocale"> {
  return {
    async setUserLocale({ locale }) {
      const session = await access.getCurrentSession();
      if (session) {
        await repo.setUserLocale({ userId: session.user.id, locale });
      }
      return { success: true };
    },
  };
}
