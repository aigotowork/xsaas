/** @aiPurpose Prepare native credential records and personal workspaces in the owned isolated test database. */
import "server-only";
import { drizzle } from "drizzle-orm/d1";
import { relations, userTable, accountTable } from "@xsaas/app/db/schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { hashPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import { createPersonalWorkspaceService } from "@xsaas/saas-server/modules/workspaces/index.ts";
import { createPersonalWorkspaceRepo } from "@xsaas/saas-server/modules/workspaces/repository/index.ts";
import { createHexId, createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { libraryTestAccounts } from "./library-accounts.ts";

export async function provisionLibraryAccounts({ database }: { database: D1Database }) {
  const db = drizzle(database.withSession("first-primary"), { relations });
  const workspaces = createPersonalWorkspaceService({ repo: createPersonalWorkspaceRepo({ db }), now: () => new Date(), randomId: createRandomId, randomHex: createHexId });
  for (const [kind, credentials] of Object.entries(libraryTestAccounts)) {
    const [user] = await db.insert(userTable).values({ email: credentials.email, name: kind, firstName: kind,
      emailVerified: true, emailVerifiedAt: new Date(), role: kind === "staff" ? "admin" : "user", preferredLocale: DEFAULT_LOCALE }).returning();
    await db.insert(accountTable).values({ userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword({ password: credentials.password }) });
    await workspaces.ensurePersonalWorkspace({ userId: user.id });
  }
}
