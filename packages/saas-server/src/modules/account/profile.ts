/** @aiPurpose Update the caller's profile while isolating committed data from effect failures. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { UserSettingsSchema } from "@xsaas/saas-server/modules/identity/schemas/settings.schema.ts";
import type { AccountProfile } from "./contracts";
import type { AccountAccess, AccountProfileEffects } from "./ports";
import type { AccountProfileRepo } from "@xsaas/saas-server/modules/account/repository/profile/index.ts";
import { createAccountLocalePreference } from "./locale";
/** @aiPurpose Bind profile policy to explicit collaborators. @aiUsage Create within a request; identity resolves per call. */
export function createAccountProfile({ access, repo, effects }: {
  access: AccountAccess; repo: AccountProfileRepo; effects: AccountProfileEffects;
}): AccountProfile {
  return { updateUserProfile, ...createAccountLocalePreference({ access, repo }), getCurrentUser: async () => (await access.requireVerifiedEmail()).user };

  async function updateUserProfile(input: UserSettingsSchema) {
    const session = await access.requireVerifiedEmail();

    const { previousUser, updatedUser } = await repo.writeUserProfile({ userId: session.user.id, input }).catch(() => {
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Settings.Profile.errorUpdateFailed" });
    });

    // Defensive: requireVerifiedEmail resolved a session for this id, so the row is only missing if
    // the account is deleted in the race window between that check and the update.
    if (!previousUser || !updatedUser) {
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Settings.Profile.errorUpdateFailed" });
    }

    // D1 has no transactions, so the row above is already durable, and no post-commit effect may fail
    // it. The next request reads the session, so the save waits for it but not for the author purge.
    effects.runInBackground(
      effects.invalidateAuthor({ userId: session.user.id, before: previousUser, after: updatedUser })
        .catch((error: unknown) => {
          console.error("Profile update follow-up failed: author invalidation", error);
        }),
    );
    await effects.refreshSessions({ userId: session.user.id }).catch((error: unknown) => {
      console.error("Profile update follow-up failed: session refresh", error);
    });

    return { success: true as const, user: updatedUser };
  }
}
