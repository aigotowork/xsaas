/** @aiPurpose Own OAuth application registration and verification mirrors without duplicating provider KV authority. */
import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { sql } from "drizzle-orm";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { teamTable } from "@xsaas/saas-server/modules/teams/storage/team-schema.ts";

export type OAuthAppRegistrationSource = "cimd" | "dcr" | "portal";

// Administrative identity and verification mirror for OAuth clients. Provider KV authenticates
// DCR clients; its separate client and grant records hold data this row cannot reconstruct. Each
// client ID stays distinct, so verification never transfers between similar registrations.
export const oauthAppTable = sqliteTable("oauth_app", {
  ...commonColumns,
  // Runtime default instead of commonColumns' SQL DEFAULT: new tables must not introduce
  // database-level defaults (see CLAUDE.md D1 schema-change safety).
  updateCounter: integer().$defaultFn(() => 0).$onUpdate(() => sql`updateCounter + 1`),
  id: text().primaryKey().$defaultFn(() => `oapp_${createRandomId()}`).notNull(),
  // The provider's client identifier; for CIMD clients this is the metadata document URL.
  clientId: text().notNull(),
  ownerUserId: text().references(() => userTable.id),
  ownerTeamId: text().references(() => teamTable.id),
  name: text(),
  logoUri: text(),
  // JSON array, mirrored from the registration so the consent screen can show the callback
  // domain even after the KV client record has expired.
  redirectUris: text({ mode: "json" }).$type<string[]>(),
  tokenEndpointAuthMethod: text(),
  secretHash: text(),
  // 'cimd' (URL identity), 'dcr' (self-registered), or 'portal' (operator-created). Plain text,
  // not an enum: SQLite CHECK constraints would force a rebuild to extend the set.
  registrationSource: text().$type<OAuthAppRegistrationSource>(),
  /** Null = unverified. Admin verification unlocks all scopes and renews DCR registrations. */
  verifiedAt: integer({ mode: "timestamp" }),
  /** Last renewal ATTEMPT (null = never): the sweep's scan order, advanced even when it failed. */
  lastRenewedAt: integer({ mode: "timestamp" }),
}, (table) => ([
  // Independent unique index rather than a column constraint: index changes never rebuild.
  uniqueIndex('oauth_app_client_id_unique').on(table.clientId),
  index('oauth_app_verified_at_idx').on(table.verifiedAt),
  index('oauth_app_source_verified_updated_at_idx').on(
    table.registrationSource,
    table.verifiedAt,
    table.updatedAt,
  ),
]));
