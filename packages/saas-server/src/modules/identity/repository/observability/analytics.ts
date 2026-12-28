/** @aiPurpose Read Identity analytics facts only when the App selects Analytics. */
import "server-only";
import { eq } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable } from "@xsaas/app/db/schema.ts";
import { promotionRegistrationTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { AuthAnalyticsRepo } from "../contracts";

export function createAuthAnalyticsRepo({ db }: { db: ReturnType<typeof getDB> }): AuthAnalyticsRepo {
  return {
    async findRegistration({ userId }) {
      const [registration] = await db.select({ method: promotionRegistrationTable.method, occurredAt: promotionRegistrationTable.registeredAt })
        .from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, userId)).limit(1);
      return registration;
    },
    async findVerification({ userId }) {
      const [user] = await db.select({ emailVerified: userTable.emailVerified, emailVerifiedAt: userTable.emailVerifiedAt })
        .from(userTable).where(eq(userTable.id, userId)).limit(1);
      return user;
    },
  };
}
