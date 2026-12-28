import type Stripe from "stripe";
import type { BillingInterval, TeamAddonQuantities } from "@xsaas/saas-server/modules/billing/subscriptions/model.ts";
import type { BlockedEmailKind } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";
import { BLOCKED_EMAIL_REASON_MAX_LENGTH } from "@xsaas/saas-server/contracts/policy.ts";
import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";

import { ROLES_ENUM, type UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { sql } from "drizzle-orm";

// These declarations match the original Fieldnotes snapshot: no database-level defaults.
const commonColumns = {
  createdAt: integer({ mode: "timestamp" }).$defaultFn(() => new Date()).notNull(),
  updatedAt: integer({ mode: "timestamp" }).$onUpdateFn(() => new Date()).notNull(),
  updateCounter: integer().$defaultFn(() => 0).$onUpdate(() => sql`updateCounter + 1`),
};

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

export const teamTable = sqliteTable("team", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `team_${createRandomId()}`).notNull(),
  name: text({ length: 255 }).notNull(),
  slug: text({ length: 255 }).notNull(),
  // Null denotes a shared tenant; personal ownership never follows session selection.
  personalOwnerId: text({ length: 255 }),
  description: text({ length: 1000 }),
  avatarUrl: text({ length: 600 }),
  settings: text({ length: 10000 }),
  // Stripe customer email; falls back to the acting user's email in ensureStripeCustomer.
  billingEmail: text({ length: 255 }),
  // Stored IDs outlive catalog membership. The original new-column default must stay:
  // changing it would rebuild existing SQLite tables. Billing owns null/unknown interpretation.
  subscriptionPlanId: text({ length: 100 }),
  // Subscription current period end (item-level current_period_end from Stripe).
  planExpiresAt: integer({ mode: "timestamp" }),
  stripeCustomerId: text({ length: 255 }),
  // Doubles as the team's single checkout slot: createSubscriptionAction claims it
  // atomically (WHERE NULL) so concurrent subscribes converge on one subscription.
  stripeSubscriptionId: text({ length: 255 }),
  // Stripe subscription status (active, trialing, past_due, canceled, incomplete,
  // incomplete_expired, unpaid, paused) or null.
  subscriptionStatus: text({ length: 50 }).$type<Stripe.Subscription.Status>(),
  // Billing interval of the current subscription ("month" | "year"), mirrored from the
  // Stripe price so the billing UI can tell yearly from monthly without a Stripe call.
  subscriptionInterval: text({ length: 10 }).$type<BillingInterval>(),
  // JSON object mapping historical add-on ID -> quantity mirrored from
  // the subscription's add-on items by reconcileTeamFromSubscription; null when none.
  subscriptionAddonIds: text({ mode: "json" }).$type<TeamAddonQuantities>(),
  // Mirrors Stripe's cancel_at_period_end (0/1) so billing reads stay DB-only.
  cancelAtPeriodEnd: integer().$defaultFn(() => 0).notNull(),
  // Set the first time a subscription reaches `trialing`; a team gets one free trial ever.
  trialUsedAt: integer({ mode: "timestamp" }),
}, (table) => ([
  uniqueIndex('team_slug_unique').on(table.slug),
  uniqueIndex('team_personal_owner_unique').on(table.personalOwnerId),
  uniqueIndex('team_stripe_customer_id_unique').on(table.stripeCustomerId),
  uniqueIndex('team_stripe_subscription_id_unique').on(table.stripeSubscriptionId),
]));

// Team membership table
export const teamMembershipTable = sqliteTable("team_membership", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `tmem_${createRandomId()}`).notNull(),
  teamId: text().notNull().references(() => teamTable.id),
  userId: text().notNull().references(() => userTable.id),
  roleId: text().notNull(),
  isSystemRole: integer().$defaultFn(() => 1).notNull(),
  invitedBy: text().references(() => userTable.id),
  invitedAt: integer({ mode: "timestamp" }),
  joinedAt: integer({ mode: "timestamp" }),
  expiresAt: integer({ mode: "timestamp" }),
  isActive: integer().$defaultFn(() => 1).notNull(),
}, (table) => ([
  index('team_membership_user_id_idx').on(table.userId),
  // Independent unique index (not a schema-level .unique()) enforces one membership per
  // (team, user) so concurrent invite-accept / direct-add races cannot duplicate seats.
  // If CREATE UNIQUE INDEX fails on a legacy DB, dedupe first (keep active-then-oldest rows;
  // for dup team_role names repoint memberships/invitations to the survivor before deleting;
  // lower(trim()) invitation emails BEFORE deduping pending invites), then re-apply.
  // Renamed from team_membership_unique_idx: the pinned drizzle-kit does not detect an
  // in-place index()->uniqueIndex() flip, so the rename forces the drop+recreate.
  uniqueIndex('team_membership_team_user_unique').on(table.teamId, table.userId),
]));

// Team role table
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle Kit discovers exported tables.
export const teamRoleTable = sqliteTable("team_role", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `trole_${createRandomId()}`).notNull(),
  teamId: text().notNull().references(() => teamTable.id),
  name: text({ length: 255 }).notNull(),
  description: text({ length: 1000 }),
  permissions: text({ mode: 'json' }).notNull().$type<string[]>(),
  metadata: text({ length: 5000 }),
  isEditable: integer().$defaultFn(() => 1).notNull(),
}, (table) => ([
  // Independent unique index enforces one role name per team (not a schema-level .unique()).
  // Renamed from team_role_name_unique_idx: see team_membership_team_user_unique note.
  uniqueIndex('team_role_team_name_unique').on(table.teamId, table.name),
]));

// Team invitation table
export const teamInvitationTable = sqliteTable("team_invitation", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `tinv_${createRandomId()}`).notNull(),
  teamId: text().notNull().references(() => teamTable.id),
  email: text({ length: 255 }).notNull(),
  roleId: text().notNull(),
  isSystemRole: integer().$defaultFn(() => 1).notNull(),
  token: text({ length: 255 }).notNull(),
  invitedBy: text().notNull().references(() => userTable.id),
  expiresAt: integer({ mode: "timestamp" }).notNull(),
  acceptedAt: integer({ mode: "timestamp" }),
  acceptedBy: text().references(() => userTable.id),
}, (table) => ([
  index('team_invitation_team_pending_idx').on(table.teamId, table.acceptedAt, table.expiresAt),
  index('team_invitation_email_pending_idx').on(table.email, table.acceptedAt, table.expiresAt),
  // One PENDING invitation row per (team, email) so concurrent invites cannot create duplicate
  // pending invitations. Scoped `WHERE acceptedAt IS NULL` so accepted history never blocks a new
  // invite: a member removed after accepting can still be re-invited (a fresh pending row coexists
  // with the old accepted rows). Renamed from team_invitation_team_email_unique so the pinned
  // drizzle-kit emits a clean drop+create of an independent index (D1-safe) rather than an in-place
  // change. Email is normalized at the application layer before insert.
  uniqueIndex('team_invitation_team_email_pending_unique')
    .on(table.teamId, table.email)
    .where(sql`${table.acceptedAt} IS NULL`),
  uniqueIndex('team_invitation_token_unique').on(table.token),
  // Ban revokes the pending invitations the banned user sent, so `invitedBy` is a lookup key.
  index('team_invitation_invited_by_idx').on(table.invitedBy),
]));

export const bannedEmailTable = sqliteTable("banned_email", {
  ...commonColumns,
  // Runtime default instead of commonColumns' SQL DEFAULT: new tables must not introduce
  // database-level defaults (see CLAUDE.md D1 schema-change safety).
  updateCounter: integer().$defaultFn(() => 0).$onUpdate(() => sql`updateCounter + 1`),
  id: text().primaryKey().$defaultFn(() => `bmail_${createRandomId()}`).notNull(),
  // "email" | "domain" | "domain-suffix". Plain text, not an enum: a SQLite CHECK constraint
  // would force a table rebuild to extend the set later.
  kind: text({ length: 20 }).$type<BlockedEmailKind>().notNull(),
  // The normalized value the matcher compares against: a full address for "email", a bare
  // domain for the two domain kinds. Never the raw `*@` pattern.
  value: text({ length: 255 }).notNull(),
  // What the admin typed, kept for the UI so the list reads back as it was entered.
  pattern: text({ length: 255 }).notNull(),
  reason: text({ length: BLOCKED_EMAIL_REASON_MAX_LENGTH }),
  createdByUserId: text({ length: 255 }),
}, (table) => ([
  uniqueIndex('banned_email_kind_value_unique').on(table.kind, table.value),
  index('banned_email_created_at_idx').on(table.createdAt),
]));
