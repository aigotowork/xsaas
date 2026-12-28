/// <reference types="@cloudflare/vitest-plugin/types" />
import { expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { authSessionTable, authVerificationTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { createAuthMaintenanceRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";

test("maintenance removes abandoned expired sessions and proofs while preserving active records", async () => {
  const db = getDB();
  const now = new Date();
  const [user] = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.com` }).returning();
  const expired = new Date(now.getTime() - 60_000);
  const active = new Date(now.getTime() + 60_000);
  const [oldSession, liveSession] = await db.insert(authSessionTable).values([
    { userId: user.id, token: crypto.randomUUID(), expiresAt: expired },
    { userId: user.id, token: crypto.randomUUID(), expiresAt: active },
  ]).returning();
  const [oldProof, liveProof] = await db.insert(authVerificationTable).values([
    { identifier: crypto.randomUUID(), value: user.id, expiresAt: expired },
    { identifier: crypto.randomUUID(), value: user.id, expiresAt: active },
  ]).returning();
  await createAuthMaintenanceRepo({ db }).purgeAuthRecords({ now });
  expect(await db.query.authSessionTable.findFirst({ where: { id: oldSession.id } })).toBeUndefined();
  expect(await db.query.authVerificationTable.findFirst({ where: { id: oldProof.id } })).toBeUndefined();
  expect(await db.query.authSessionTable.findFirst({ where: { id: liveSession.id } })).toBeDefined();
  expect(await db.query.authVerificationTable.findFirst({ where: { id: liveProof.id } })).toBeDefined();
});
