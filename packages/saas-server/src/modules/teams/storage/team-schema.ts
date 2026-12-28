/** @aiPurpose Own workspace, membership, invitation and trial-reservation persistence declarations. */
import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { sql } from "drizzle-orm";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import type Stripe from "stripe";
import type { BillingInterval, TeamAddonQuantities } from "@xsaas/saas-server/modules/billing/subscriptions/model.ts";

// Team table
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
  subscriptionPlanId: text({ length: 100 }).default("free"),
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
  cancelAtPeriodEnd: integer().default(0).notNull(),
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
  isSystemRole: integer().default(1).notNull(),
  invitedBy: text().references(() => userTable.id),
  invitedAt: integer({ mode: "timestamp" }),
  joinedAt: integer({ mode: "timestamp" }),
  expiresAt: integer({ mode: "timestamp" }),
  isActive: integer().default(1).notNull(),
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
  isEditable: integer().default(1).notNull(),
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
  isSystemRole: integer().default(1).notNull(),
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

// Trial reservation table. Reserved atomically BEFORE Stripe subscription creation so the
// once-per-user / once-per-team free trial cannot be farmed across concurrent requests.
// Unique indexes on userId and teamId make the reservation the authoritative eligibility gate.
export const teamTrialReservationTable = sqliteTable("team_trial_reservation", {
  ...commonColumns,
  // Runtime default instead of commonColumns' SQL DEFAULT: new tables must not introduce
  // database-level defaults (see CLAUDE.md D1 schema-change safety).
  updateCounter: integer().$defaultFn(() => 0).$onUpdate(() => sql`updateCounter + 1`),
  id: text().primaryKey().$defaultFn(() => `ttrl_${createRandomId()}`).notNull(),
  userId: text().notNull().references(() => userTable.id),
  teamId: text().notNull().references(() => teamTable.id),
  // Stripe idempotency keys are only reusable with identical parameters. Persist the
  // immutable checkout inputs so an ambiguous attempt can resume, while a different
  // SetupIntent/plan/interval remains blocked by the same trial reservation.
  setupIntentId: text().notNull(),
  planId: text().notNull(),
  interval: text().notNull(),
  customerId: text().notNull(),
  paymentMethodId: text().notNull(),
  priceId: text().notNull(),
  trialDays: integer().notNull(),
  // Recovery bookkeeping (all nullable, no DB defaults per D1 rules). Set once Stripe
  // confirms the trial subscription, so a crashed attempt is settled by retrieving the
  // real subscription instead of blindly re-creating one.
  stripeSubscriptionId: text(),
  // A race-loser subscription that could not be confirmed canceled inline; the recovery
  // sweep cancels it later instead of leaving a silent orphan on Stripe.
  orphanedSubscriptionId: text(),
  // Last error marker and the time of the most recent recovery attempt, so the sweep can
  // throttle repeated Stripe calls against a still-ambiguous reservation.
  lastError: text(),
  lastRecoveryAt: integer({ mode: "timestamp" }),
}, (table) => ([
  uniqueIndex('team_trial_reservation_user_id_unique').on(table.userId),
  uniqueIndex('team_trial_reservation_team_id_unique').on(table.teamId),
]));
