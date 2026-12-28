import { drizzle } from "drizzle-orm/d1";
import { accountTable, userTable } from "@xsaas/app/db/schema.ts";
import { hashPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import { fieldnotesStaff } from "./accounts.ts";

/** This explicit isolated fixture is only for staff. The browser registers the actual Notes owner. */
export async function provisionFieldnotesStaff({ database }: { database: D1Database }) {
  const db = drizzle(database.withSession("first-primary"));
  const [user] = await db.insert(userTable).values({
    email: fieldnotesStaff.email, firstName: "Fieldnotes", lastName: "Staff",
    role: "admin", emailVerified: true, emailVerifiedAt: new Date(),
  }).returning();
  if (!user) {
    throw new Error("Fieldnotes staff fixture insert did not return a user");
  }
  await db.insert(accountTable).values({
    userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword({ password: fieldnotesStaff.password }),
  });
}
