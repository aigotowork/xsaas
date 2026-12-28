import "server-only";

import { inArray, lt } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { AuthMaintenanceRepo } from "./contracts";
import { authSessionTable, authVerificationTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";

const EXPIRED_AUTH_BATCH_SIZE = 1000;

/** D1 has no TTL; drain expired authentication records even when their owner never returns. */
export function createAuthMaintenanceRepo({ db }: { db: ReturnType<typeof getDB> }): AuthMaintenanceRepo {
  return { purgeAuthRecords };
  async function purgeAuthRecords({ now }: { now: Date }): Promise<void> {
    await db.batch([
      db.delete(authSessionTable).where(inArray(authSessionTable.id,
        db.select({ id: authSessionTable.id }).from(authSessionTable).where(lt(authSessionTable.expiresAt, now)).limit(EXPIRED_AUTH_BATCH_SIZE))),
      db.delete(authVerificationTable).where(inArray(authVerificationTable.id,
        db.select({ id: authVerificationTable.id }).from(authVerificationTable).where(lt(authVerificationTable.expiresAt, now)).limit(EXPIRED_AUTH_BATCH_SIZE))),
    ]);
  }
}
