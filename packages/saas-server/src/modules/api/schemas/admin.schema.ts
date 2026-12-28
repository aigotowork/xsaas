import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { BAN_REASON_MAX_LENGTH, DEFAULT_ADMIN_TABLE_PAGE_SIZE, EMAIL_MAX_LENGTH, MAX_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import { EDGE_HTML_ZONE_PURGE_OUTCOME } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import { collectionSchema } from "@xsaas/app/config/cms-collections.ts";
import { CMS_EFFECTS, CMS_EFFECT_STATUSES } from "@xsaas/saas-server/modules/cms/cache/cms-mutation-report.ts";
import { maxString, minMaxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { booleanQueryField, integerQueryField, isoDateSchema, nullableIsoDateSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { banDecisionFields } from "@xsaas/saas-server/modules/identity/schemas/admin-users.schema.ts";
import { createBlockedEmailFields } from "@xsaas/saas-server/modules/identity/schemas/admin-blocked-emails.schema.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { BLOCKED_EMAIL_KINDS } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";

// Request and response shapes for the *internal* admin API. Machine-facing like the public ones:
// every handler types its mapper as `z.output<typeof schema>`, and nothing here is translated.
//
// These schemas never reach the published document — they are compiled into the internal one only.

const USER_ROLES = Object.values(ROLES_ENUM);

// A page cursor pair shared by the internal listings, bounded by the same admin-table ceilings the
// panel uses so a machine caller cannot ask for a larger page than a person can.
const pageField = integerQueryField({ min: 1, fallback: 1 });
const pageSizeField = integerQueryField({
  min: 1,
  max: MAX_ADMIN_TABLE_PAGE_SIZE,
  fallback: DEFAULT_ADMIN_TABLE_PAGE_SIZE,
});

export const adminListUsersQuerySchema = z.object({
  page: pageField,
  pageSize: pageSizeField,
  emailFilter: (maxString(EMAIL_MAX_LENGTH)).optional(),
  bannedOnly: booleanQueryField().optional(),
});

export const adminUserIdParamSchema = z.object({
  userId: idField("User ID is required"),
});

export const adminSetUserRoleSchema = z.object({
  role: z.enum(USER_ROLES),
});

export const adminUserSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  name: z.string().nullable(),
  role: z.enum(USER_ROLES),
  // Email verification only. `bannedAt` is the separate, additive field: widening the meaning of
  // `status` would break every already-configured client that reads it.
  status: z.enum(["active", "inactive"]),
  createdAt: isoDateSchema,
  lastActiveAt: nullableIsoDateSchema,
  bannedAt: nullableIsoDateSchema,
});

export const adminUserListSchema = z.object({
  users: z.array(adminUserSchema),
  totalCount: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});

export const adminListOAuthAppsQuerySchema = z.object({
  page: pageField,
  pageSize: pageSizeField,
});

export const adminOAuthAppClientIdParamSchema = z.object({
  clientId: idField("Client ID is required"),
});

export const adminSetOAuthAppVerifiedSchema = z.object({
  isVerified: z.boolean(),
});

export const adminOAuthAppSchema = z.object({
  clientId: z.string(),
  name: z.string().nullable(),
  isVerified: z.boolean(),
  registrationSource: z.string().nullable(),
  redirectUris: z.array(z.string()),
  verifiedAt: nullableIsoDateSchema,
  createdAt: isoDateSchema,
});

export const adminOAuthAppListSchema = z.object({
  apps: z.array(adminOAuthAppSchema),
  totalCount: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});

// Validated against the deployment's configured collections, never a hard-coded list: a fork that
// renames or adds a collection gets a correct schema without touching this file.
export const adminListCmsEntriesQuerySchema = z.object({
  collection: collectionSchema,
  page: pageField,
  pageSize: pageSizeField,
});

export const adminCmsEntryIdParamSchema = z.object({
  entryId: idField("Entry ID is required"),
});

export const adminCmsEntrySchema = z.object({
  id: z.string(),
  collection: z.string(),
  slug: z.string(),
  title: z.string(),
  status: z.string(),
  locale: z.string().nullable(),
  publishedAt: nullableIsoDateSchema,
  updatedAt: nullableIsoDateSchema,
});

export const adminCmsPublishResultSchema = z.object({
  ...adminCmsEntrySchema.shape,
  cmsMutation: (z.object({
    commit: z.literal("committed"),
    effects: (z.object(Object.fromEntries(CMS_EFFECTS.map((key) => [key, z.enum(CMS_EFFECT_STATUSES)])))).partial(),
  })).optional(),
});

export const adminCmsEntryListSchema = z.object({
  entries: z.array(adminCmsEntrySchema),
  totalCount: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});

// ---------------------------------------------------------------------------
// Suspension and the registration blocklist.
//
// The two request bodies spread `banDecisionFields`, the same field set the admin form and the
// server actions use, so the notification default is declared exactly once in the codebase.
// ---------------------------------------------------------------------------

export const adminBanUserBodySchema = z.object(banDecisionFields);
export const adminUnbanUserBodySchema = z.object(banDecisionFields);

// Declared once: ban and unban report the same set, so a new outcome cannot reach one door only.
// `queue-failed` means the notice was asked for and the queue write rejected — nothing was sent.
const noticeOutcomeField = z.enum([
  "queued",
  "queue-failed",
  "not-requested",
  "no-email-address",
]);

export const adminBanResultSchema = z.object({
  userId: z.string(),
  bannedAt: isoDateSchema,
  alreadyBanned: z.boolean(),
  revokedApiKeyCount: z.number(),
  revokedGrantCount: z.number(),
  revokedInvitationCount: z.number(),
  cancelledSubscriptionCount: z.number(),
  // Subscriptions neither Stripe nor the retry queue took. Nothing will cancel them by itself.
  subscriptionCancellationFailedCount: z.number(),
  noticeOutcome: noticeOutcomeField,
});

export const adminUnbanResultSchema = z.object({
  userId: z.string(),
  wasNotBanned: z.boolean(),
  cancelledSubscriptionCount: z.number(),
  noticeOutcome: noticeOutcomeField,
});

const adminBanEventSchema = z.object({
  id: z.string(),
  action: z.enum(["ban", "unban"]),
  internalReason: z.string(),
  externalReason: z.string().nullable(),
  actorUserId: z.string().nullable(),
  actorName: z.string().nullable(),
  noticeQueuedAt: nullableIsoDateSchema,
  cancelledSubscriptionCount: z.number().nullable(),
  createdAt: isoDateSchema,
});

export const adminBanEventListSchema = z.object({
  events: z.array(adminBanEventSchema),
});

export const adminListBlockedEmailsQuerySchema = z.object({
  page: pageField,
  pageSize: pageSizeField,
});

export const adminBlockedEmailIdParamSchema = z.object({
  id: idField("Blocked email ID is required"),
});

export const adminCreateBlockedEmailSchema = z.object(createBlockedEmailFields);

export const adminBlockedEmailSchema = z.object({
  id: z.string(),
  kind: z.enum(Object.values(BLOCKED_EMAIL_KINDS)),
  value: z.string(),
  pattern: z.string(),
  reason: z.string().nullable(),
  createdByUserId: z.string().nullable(),
  createdAt: isoDateSchema,
});

export const adminBlockedEmailListSchema = z.object({
  entries: z.array(adminBlockedEmailSchema),
  totalCount: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});

// ---------------------------------------------------------------------------
// System maintenance.
//
// Only the two collection-scoped routes document a body. A route that documents one rejects a
// request without it, so the routes with no field to fill take none at all — and `collection` is
// optional, so a caller that wants every collection still has to send `{}`.
// ---------------------------------------------------------------------------

export const adminSystemCollectionBodySchema = z.object({
  collection: collectionSchema.optional(),
});

// The panel puts both purges behind a destructive dialog. A machine caller has no dialog, so it
// states the same intent in the body: without `confirm: true` the request is a rejected field.
export const adminSystemPurgeConfirmBodySchema = z.object({
  confirm: z.literal(true),
});

export const adminSystemActionResultSchema = z.object({
  message: z.string(),
});

// Shared by the two purges that report how much they deleted: the KV page cache and the stored
// edge HTML pages.
export const adminPurgeCountResultSchema = z.object({
  message: z.string(),
  deletedKeyCount: z.number(),
});

// The edge HTML purge also reports its zone-wide half, so a caller can tell a partial purge apart.
export const adminEdgeHtmlPurgeResultSchema = z.object({
  ...adminPurgeCountResultSchema.shape,
  zonePurge: z.enum(Object.values(EDGE_HTML_ZONE_PURGE_OUTCOME)),
});

export const adminTeamIdParamSchema = z.object({
  teamId: idField("Team ID is required"),
});

export const adminCancelTeamSubscriptionSchema = z.object({
  reason: minMaxString({ min: 1, max: BAN_REASON_MAX_LENGTH }),
});

export const adminCancelTeamSubscriptionResultSchema = z.object({
  cancelled: z.boolean(),
});
