/** @aiPurpose Exercise auth-owned atomic user/registration persistence in promotion D1 scenarios. */
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { getConfiguredAuthProviders } from "@xsaas/app/config/auth-providers.ts";
import { createAuthDatabase } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { createApplicationPromotionAccountFacts } from "@xsaas/saas-server/composition/promotion/accounts.ts";
import type { ReferralRegistration } from "@xsaas/saas-server/modules/promotion/referrals/contracts.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

export async function createRegistrationAccount({ email, method = "password", candidate = null, verified = false, admissionsEnabled }: {
  email: string;
  method?: ReferralRegistration["method"];
  candidate?: string | null;
  verified?: boolean;
  admissionsEnabled?: boolean;
}): Promise<{ id: string }> {
  const adapter = registrationAdapter({ method, candidate, admissionsEnabled });
  const data = { email, emailVerified: verified };
  return adapter.create<typeof data, { id: string }>({ model: "user", data });
}

export async function verifyRegistrationAccount({ userId, admissionsEnabled }: { userId: string; admissionsEnabled?: boolean }): Promise<void> {
  const adapter = registrationAdapter({ method: "password", candidate: null, admissionsEnabled });
  await adapter.update({ model: "user", where: [{ field: "id", value: userId }], update: { emailVerified: true } });
}

function registrationAdapter({ method, candidate, admissionsEnabled }: {
  method: ReferralRegistration["method"];
  candidate: string | null;
  admissionsEnabled: boolean | undefined;
}) {
  const db = getDB();
  return createAuthDatabase({
    readPasskeyDeletion: () => ({ active: false }),
    db,
    registration: async () => ({ method, candidate }),
    availableProviderIds: async () => (await getConfiguredAuthProviders()).map((provider) => provider.id),
    promotion: createApplicationPromotionAccountFacts({
      database: db.$client,
      now: Date.now,
      newId: createRandomId,
      admissionsEnabled: () => admissionsEnabled ?? getServerConfig().switches.promotionAdmissions,
      wakeOnboarding: () => {},
    }),
    now: () => new Date(),
  })({
    advanced: { database: { generateId: false } },
    user: { fields: { image: "avatar" }, additionalFields: { emailVerifiedAt: { type: "date" } } },
  });
}
