import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";

import { ROLES_ENUM, type UserRole } from "../policy/roles.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { createRandomId } from "../../../runtime/utils/random-token.ts";
import { commonColumns } from "../../../runtime/storage/common-columns.ts";

const roleTuple = Object.values(ROLES_ENUM) as [string, ...string[]];

export const userTable = sqliteTable("user", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `usr_${createRandomId()}`).notNull(),
  firstName: text({
    length: 255,
  }),
  lastName: text({
    length: 255,
  }),
  email: text({
    length: 255,
  }),
  name: text({ length: 511 }),
  role: text({
    enum: roleTuple,
  }).$type<UserRole>().$defaultFn(() => ROLES_ENUM.USER).notNull(),
  emailVerified: integer({ mode: "boolean" }).$defaultFn(() => false),
  emailVerifiedAt: integer({ mode: "timestamp_ms" }),
  signUpIpAddress: text({
    length: 100,
  }),
  /**
   * This can either be an absolute or relative path to an image
   */
  avatar: text({
    length: 600,
  }),
  // User's explicit UI language (BCP-47 short code, e.g. "en"/"es"). Null = not set;
  // negotiate from cookie/Accept-Language instead. Validated against LOCALES in app code.
  preferredLocale: text({ length: 10 }).$type<Locale>(),
  // Set when this user starts a free trial on any team, so trials can't be farmed by
  // creating fresh teams. Checked together with team.trialUsedAt for eligibility.
  trialUsedAt: integer({ mode: "timestamp" }),
  // Usage hint, not an audit trail: stamped from getCurrentSession at most every
  // USER_ACTIVITY_UPDATE_INTERVAL (see src/utils/user-activity.ts). Null = never seen.
  lastActiveAt: integer({ mode: "timestamp" }),
  // The authoritative suspension fact. Browser authentication reads this from D1.
  bannedAt: integer({ mode: "timestamp" }),
}, (table) => ([
  index('role_idx').on(table.role),
  index('user_created_at_idx').on(table.createdAt),
  index('user_banned_at_idx').on(table.bannedAt),
  uniqueIndex('user_email_unique').on(table.email),
]));

export const passKeyCredentialTable = sqliteTable("passkey_credential", {
  id: text().primaryKey().$defaultFn(() => `pkey_${createRandomId()}`).notNull(),
  userId: text().notNull().references(() => userTable.id),
  name: text({ length: 255 }),
  credentialID: text().notNull(),
  publicKey: text().notNull(),
  counter: integer().notNull(),
  deviceType: text().notNull(),
  backedUp: integer({ mode: "boolean" }).notNull(),
  transports: text(),
  aaguid: text(),
  createdAt: integer({ mode: "timestamp" }).$defaultFn(() => new Date()).notNull(),
}, (table) => ([
  index('passkey_user_id_idx').on(table.userId),
  uniqueIndex('passkey_credential_id_unique').on(table.credentialID),
]));

export const accountTable = sqliteTable("auth_account", {
  id: text().primaryKey().$defaultFn(() => `acct_${createRandomId()}`).notNull(),
  userId: text().notNull().references(() => userTable.id, { onDelete: "cascade" }),
  accountId: text().notNull(),
  providerId: text().notNull(),
  password: text(),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: integer({ mode: "timestamp" }),
  refreshTokenExpiresAt: integer({ mode: "timestamp" }),
  scope: text(),
  createdAt: integer({ mode: "timestamp" }).$defaultFn(() => new Date()).notNull(),
  updatedAt: integer({ mode: "timestamp" }).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()).notNull(),
}, (table) => [
  index("auth_account_user_idx").on(table.userId),
  uniqueIndex("auth_account_identity_unique").on(table.providerId, table.accountId),
]);

export const authSessionTable = sqliteTable("auth_session", {
  id: text().primaryKey().$defaultFn(() => `ses_${createRandomId()}`).notNull(),
  userId: text().notNull().references(() => userTable.id, { onDelete: "cascade" }),
  token: text().notNull(),
  expiresAt: integer({ mode: "timestamp" }).notNull(),
  createdAt: integer({ mode: "timestamp" }).$defaultFn(() => new Date()).notNull(),
  updatedAt: integer({ mode: "timestamp" }).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()).notNull(),
  ipAddress: text(),
  userAgent: text(),
  selectedTeam: text(),
}, (table) => [
  uniqueIndex("auth_session_token_unique").on(table.token),
  index("auth_session_user_idx").on(table.userId),
  index("auth_session_expires_idx").on(table.expiresAt),
]);

export const authVerificationTable = sqliteTable("auth_verification", {
  id: text().primaryKey().$defaultFn(() => `ver_${createRandomId()}`).notNull(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: integer({ mode: "timestamp" }).notNull(),
  createdAt: integer({ mode: "timestamp" }).$defaultFn(() => new Date()).notNull(),
  updatedAt: integer({ mode: "timestamp" }).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()).notNull(),
}, (table) => [
  index("auth_verification_identifier_idx").on(table.identifier),
  index("auth_verification_expires_idx").on(table.expiresAt),
]);
