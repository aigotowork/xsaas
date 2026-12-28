/** @aiPurpose Keep native proof storage identical for authentication and read-only email projections. */
import "server-only";
import type { BetterAuthOptions, DBAdapter } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { accountTable, authSessionTable, authVerificationTable, passKeyCredentialTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";

export function createAuthStorageAdapter({ db }: { db: ReturnType<typeof getDB> }): (options: BetterAuthOptions) => DBAdapter {
  return drizzleAdapter(db, {
    schema: { user: userTable, account: accountTable, session: authSessionTable, verification: authVerificationTable, passkey: passKeyCredentialTable },
    provider: "sqlite",
    transaction: false,
  });
}

