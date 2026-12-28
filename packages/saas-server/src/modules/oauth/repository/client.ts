import "server-only";

import { and, eq, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";

import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { oauthAppTable, type OAuthAppRegistrationSource } from "@xsaas/app/db/schema.ts";
import { isCimdClientId } from "@xsaas/saas-server/modules/oauth/protocol/client-identity.ts";
import type { OAuthAppSummary, UpsertOAuthAppParams } from "@xsaas/saas-server/modules/oauth/model.ts";
import type { OAuthAppRepo } from "./contracts";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";

// D1 caps bound parameters per statement at SQLite's 100, and a client id costs one. Sweep page
// sizes are tuned against the Worker subrequest budget, so every id list chunks itself instead of
// making that cap a second, invisible ceiling on the page size.
const CLIENT_ID_CHUNK_SIZE = 50;

const SUMMARY_COLUMNS = {
  id: true,
  clientId: true,
  name: true,
  logoUri: true,
  redirectUris: true,
  registrationSource: true,
  verifiedAt: true,
  lastRenewedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

type DB = ReturnType<typeof getDB>;

type OAuthAppQuery = Parameters<DB["query"]["oauthAppTable"]["findMany"]>[0];

export function createOAuthAppRepo({ db, now }: { db: DB; now: () => Date }): OAuthAppRepo {
  // The summary-shaped listing every paged read shares; only `where`/`orderBy`/`limit` ever differ.
  async function listApps(
    query: Pick<NonNullable<OAuthAppQuery>, "where" | "orderBy" | "limit">,
  ): Promise<OAuthAppSummary[]> {
    const rows = await db.query.oauthAppTable.findMany({ columns: SUMMARY_COLUMNS, ...query });

    return rows.map(toSummary);
  }

  function toSummary(row: {
    id: string;
    clientId: string;
    name: string | null;
    logoUri: string | null;
    redirectUris: string[] | null;
    registrationSource: OAuthAppRegistrationSource | null;
    verifiedAt: Date | null;
    lastRenewedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }): OAuthAppSummary {
    return { ...row, redirectUris: row.redirectUris ?? [] };
  }

  // Sequential D1 writes, and every chunk is attempted even after one throws: the callers below both
  // stamp or correct a whole sweep page, and a chunk left untouched stays at the head of the next
  // page. The first error is rethrown once the rest are done, so the caller still sees the failure.
  async function updateOAuthAppsByClientIds({
    clientIds,
    values,
    condition,
  }: {
    clientIds: string[];
    values: Partial<typeof oauthAppTable.$inferInsert>;
    condition?: SQL;
  }): Promise<void> {
    let failure: unknown;

    for (const batch of chunk({ items: clientIds, size: CLIENT_ID_CHUNK_SIZE })) {
      try {
        await db
          .update(oauthAppTable)
          .set({ ...values, updatedAt: now() })
          .where(and(inArray(oauthAppTable.clientId, batch), ...(condition ? [condition] : [])));
      } catch (error) {
        failure ??= error;
      }
    }

    if (failure !== undefined) {
      throw new Error("OAuth app chunk update failed", { cause: failure });
    }
  }

  // Early CIMD mirrors were labelled DCR by the consent backstop. URL-shaped DCR IDs are never
  // issued, so this correction is deterministic and leaves the row's verification decision intact.
  async function correctLegacyCimdOAuthAppSources(clientIds: string[]): Promise<void> {
    const cimdClientIds = clientIds.filter(isCimdClientId);
    if (cimdClientIds.length === 0) {
      return;
    }

    await updateOAuthAppsByClientIds({
      clientIds: cimdClientIds,
      values: { registrationSource: "cimd" },
      condition: eq(oauthAppTable.registrationSource, "dcr"),
    });
  }

  // Idempotent mirror of a client registration. Called from the DCR response interceptor and again
  // as a backstop at first consent, so a row exists even if the interception was missed.
  // `verifiedAt` is never written here — verification is an explicit admin decision.
  async function upsertOAuthApp(params: UpsertOAuthAppParams): Promise<void> {
    const values = {
      createdAt: now(),
      updatedAt: now(),
      clientId: params.clientId,
      name: params.name ?? null,
      logoUri: params.logoUri ?? null,
      redirectUris: params.redirectUris ?? null,
      tokenEndpointAuthMethod: params.tokenEndpointAuthMethod ?? null,
      registrationSource: params.registrationSource,
    };

    await db
      .insert(oauthAppTable)
      .values(values)
      .onConflictDoUpdate({
        // Client ID is the only identity key. Similar names, logos, or redirects must never merge
        // registrations or inherit the existing row's source or verification decision.
        target: oauthAppTable.clientId,
        set: {
          name: values.name,
          logoUri: values.logoUri,
          redirectUris: values.redirectUris,
          tokenEndpointAuthMethod: values.tokenEndpointAuthMethod,
          updatedAt: now(),
        },
      });
  }

  async function getOAuthAppByClientId(clientId: string): Promise<OAuthAppSummary | null> {
    const row = await db.query.oauthAppTable.findFirst({
      columns: SUMMARY_COLUMNS,
      where: { clientId },
    });

    return row ? toSummary(row) : null;
  }

  // Grants outlive the provider's KV client record (DCR entries expire after 90 days), so the
  // connected-apps list joins identity from D1 rather than lookupClient().
  async function getOAuthAppsByClientIds(
    clientIds: string[],
  ): Promise<Map<string, OAuthAppSummary>> {
    if (clientIds.length === 0) {
      return new Map();
    }

    const apps = new Map<string, OAuthAppSummary>();

    for (const batch of chunk({ items: clientIds, size: CLIENT_ID_CHUNK_SIZE })) {
      const rows = await db.query.oauthAppTable.findMany({
        columns: SUMMARY_COLUMNS,
        where: { clientId: { in: batch } },
      });

      for (const row of rows) {
        apps.set(row.clientId, toSummary(row));
      }
    }

    return apps;
  }

  async function listOAuthApps({
    page,
    pageSize,
  }: {
    page: number;
    pageSize: number;
  }): Promise<{ apps: OAuthAppSummary[]; totalCount: number }> {

    const [[{ count }], rows] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(oauthAppTable),
      db.query.oauthAppTable.findMany({
        columns: SUMMARY_COLUMNS,
        orderBy: { createdAt: "desc" },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    ]);

    return { apps: rows.map(toSummary), totalCount: count };
  }

  // Verification switches the app's consent scope tier. Only DCR rows also need cron renewal;
  // stable CIMD and operator-created identities have no expiring DCR lease to renew.
  //
  // Returns the updated row, or null when no client carries that id: the UPDATE already knows, so a
  // caller that must answer 404 spends no extra D1 round trip on a read.
  async function setOAuthAppVerified({
    clientId,
    isVerified,
  }: {
    clientId: string;
    isVerified: boolean;
  }): Promise<OAuthAppSummary | null> {

    const [row] = await db
      .update(oauthAppTable)
      .set({ verifiedAt: isVerified ? now() : null, updatedAt: now() })
      .where(eq(oauthAppTable.clientId, clientId))
      .returning();

    return row ? toSummary(row) : null;
  }

  async function deleteOAuthApp(clientId: string): Promise<void> {
    await db.delete(oauthAppTable).where(eq(oauthAppTable.clientId, clientId));
  }

  // Renewal candidates for the scheduler: verified rows the sweep has not attempted since
  // `dueBefore` (null = never attempted), oldest attempt first, capped so one cron tick stays well
  // inside the subrequest budget. The cutoff lives in SQL so a page is never spent on rows that are
  // not due yet.
  async function listOAuthAppsDueForRenewal({
    limit,
    dueBefore,
  }: {
    limit: number;
    dueBefore: Date;
  }): Promise<OAuthAppSummary[]> {
    return listApps({
      where: {
        registrationSource: "dcr",
        verifiedAt: { isNotNull: true },
        lastRenewedAt: { OR: [{ isNull: true }, { lt: dueBefore }] },
      },
      orderBy: { lastRenewedAt: "asc" },
      limit,
    });
  }

  // Candidates are deliberately narrower than "missing from provider KV": CIMD has no client KV
  // record, operator-created clients do not use the DCR lease, and verified rows are never pruned.
  async function listExpiredUnverifiedDcrOAuthApps({
    limit,
    expiredBefore,
  }: {
    limit: number;
    expiredBefore: Date;
  }): Promise<OAuthAppSummary[]> {
    return listApps({
      where: {
        registrationSource: "dcr",
        verifiedAt: { isNull: true },
        createdAt: { lt: expiredBefore },
      },
      orderBy: { createdAt: "asc" },
      limit,
    });
  }

  async function deleteUnverifiedOAuthApps({
    clientIds,
    registrationSource,
    inactiveBefore,
  }: {
    clientIds: string[];
    registrationSource: Extract<OAuthAppRegistrationSource, "cimd" | "dcr">;
    inactiveBefore?: Date;
  }): Promise<number> {
    if (clientIds.length === 0) {
      return 0;
    }

    let deletedCount = 0;

    for (const batch of chunk({ items: clientIds, size: CLIENT_ID_CHUNK_SIZE })) {
      const deleted = await db
        .delete(oauthAppTable)
        .where(and(
          inArray(oauthAppTable.clientId, batch),
          eq(oauthAppTable.registrationSource, registrationSource),
          isNull(oauthAppTable.verifiedAt),
          ...(inactiveBefore ? [lt(oauthAppTable.updatedAt, inactiveBefore)] : []),
        ))
        .returning({ clientId: oauthAppTable.clientId });

      deletedCount += deleted.length;
    }

    return deletedCount;
  }

  // Re-checks the safety predicates in the DELETE so a concurrent admin verification wins over
  // cleanup. The caller has already established that provider GC completed before selecting rows.
  function deleteUnverifiedDcrOAuthApps(clientIds: string[]): Promise<number> {
    return deleteUnverifiedOAuthApps({ clientIds, registrationSource: "dcr" });
  }

  // updatedAt advances on every approval. Once it is older than the maximum grant lifetime, no
  // grant for this client can still exist; this avoids an unsafe, bounded scan of global grants.
  async function listExpiredUnverifiedCimdOAuthApps({
    limit,
    inactiveBefore,
  }: {
    limit: number;
    inactiveBefore: Date;
  }): Promise<OAuthAppSummary[]> {
    return listApps({
      where: {
        registrationSource: "cimd",
        verifiedAt: { isNull: true },
        updatedAt: { lt: inactiveBefore },
      },
      orderBy: { updatedAt: "asc" },
      limit,
    });
  }

  // Re-checks every safety predicate so a concurrent approval or admin verification wins over
  // cleanup. The cutoff includes the provider's authorization-code window plus a safety margin.
  async function deleteExpiredUnverifiedCimdOAuthApps({
    clientIds,
    inactiveBefore,
  }: {
    clientIds: string[];
    inactiveBefore: Date;
  }): Promise<number> {
    return deleteUnverifiedOAuthApps({
      clientIds,
      registrationSource: "cimd",
      inactiveBefore,
    });
  }

  // Stamps the last renewal ATTEMPT, not the last success: `lastRenewedAt` is the sweep's scan
  // order, so a client whose provider record is permanently gone must advance too or it pins the
  // head of every future page and starves the healthy clients behind it.
  async function markOAuthAppsRenewalAttempted(clientIds: string[]): Promise<void> {
    if (clientIds.length === 0) {
      return;
    }

    // One timestamp for the whole page, so chunking cannot reorder rows that were attempted together.
    await updateOAuthAppsByClientIds({ clientIds, values: { lastRenewedAt: now() } });
  }

  return { correctLegacyCimdOAuthAppSources, upsertOAuthApp, getOAuthAppByClientId, getOAuthAppsByClientIds, listOAuthApps, setOAuthAppVerified, deleteOAuthApp, listOAuthAppsDueForRenewal, listExpiredUnverifiedDcrOAuthApps, deleteUnverifiedDcrOAuthApps, listExpiredUnverifiedCimdOAuthApps, deleteExpiredUnverifiedCimdOAuthApps, markOAuthAppsRenewalAttempted };
}
