import type { FieldDescription, TableMetadata } from "./types";
import { billingDictionary } from "./billing";
import { communicationsDictionary } from "./communications";
import { analyticsDictionary } from "./analytics";
import { promotionDictionary } from "./promotion";

export const dictionaryMetadata = {
  ...billingDictionary,
  ...communicationsDictionary,
  ...analyticsDictionary,
  ...promotionDictionary,
  userTable: {
    source: "packages/saas-server/src/modules/identity/storage/user-schema.ts; packages/saas-vinext/src/utils/auth.ts; packages/saas-server/src/composition/identity/user-activity.ts",
    columns: {
      ...commonColumns(), firstName: "firstName", lastName: "lastName", name: "accountName", email: "email",
      role: "userRole", emailVerified: "emailVerified", emailVerifiedAt: "emailVerifiedAt",
      signUpIpAddress: "signUpIp", avatar: "avatar",
      preferredLocale: "preferredLocale", trialUsedAt: "userTrial", lastActiveAt: "lastActive",
      bannedAt: "bannedAt",
    },
  },
  passKeyCredentialTable: {
    source: "packages/saas-server/src/modules/identity/storage/user-schema.ts; packages/saas-server/src/composition/identity/auth-server.ts; packages/saas-client/src/features/settings/security/passkey.client.tsx",
    columns: {
      id: "id", createdAt: "createdAt", userId: "userId", name: "passkeyName", credentialID: "credentialId",
      publicKey: "credentialPublicKey", counter: "credentialCounter", deviceType: "passkeyDeviceType",
      backedUp: "passkeyBackedUp", transports: "transports", aaguid: "aaguid",
    },
  },
  accountTable: {
    source: "packages/saas-server/src/modules/identity/storage/user-schema.ts; packages/saas-vinext/src/utils/auth.ts",
    columns: {
      id: "id", userId: "userId", accountId: "authAccountId", providerId: "authProviderId",
      password: "passwordHash", accessToken: "authAccessToken", refreshToken: "authRefreshToken", idToken: "authIdToken",
      accessTokenExpiresAt: "authAccessExpires", refreshTokenExpiresAt: "authRefreshExpires", scope: "authScope",
      createdAt: "createdAt", updatedAt: "updatedAt",
    },
  },
  authSessionTable: {
    source: "packages/saas-server/src/modules/identity/storage/user-schema.ts; packages/saas-vinext/src/utils/auth.ts",
    columns: {
      id: "id", userId: "userId", token: "authSessionToken", expiresAt: "authExpires",
      createdAt: "createdAt", updatedAt: "updatedAt", ipAddress: "authSessionIp", userAgent: "userAgent",
      selectedTeam: { message: "authSelectedTeam", references: "team.id" },
    },
  },
  authVerificationTable: {
    source: "packages/saas-server/src/modules/identity/storage/user-schema.ts; packages/saas-vinext/src/utils/auth.ts",
    columns: {
      id: "id", identifier: "authVerificationIdentifier", value: "authVerificationValue", expiresAt: "authExpires",
      createdAt: "createdAt", updatedAt: "updatedAt",
    },
  },
  userBanEventTable: {
    source: "packages/saas-server/src/modules/account/storage/ban-schema.ts; packages/saas-server/src/modules/account/administration/ban.ts",
    columns: {
      ...commonColumns(), userId: "userId", action: "banAction", internalReason: "internalReason",
      externalReason: "externalReason", actorUserId: "optionalActor", noticeQueuedAt: "noticeQueuedAt",
      cancelledSubscriptionCount: "cancelledSubscriptions",
    },
  },
  bannedEmailTable: {
    source: "packages/saas-server/src/modules/identity/storage/registration-schema.ts; packages/saas-server/src/modules/identity/auth/registration-pattern.ts",
    columns: {
      ...commonColumns(), kind: "blockKind", value: "blockValue", pattern: "blockPattern",
      reason: "blockReason", createdByUserId: "optionalActor",
    },
  },
  teamTable: {
    source: "packages/saas-server/src/modules/teams/storage/team-schema.ts; packages/saas-server/src/modules/teams/service.ts; packages/saas-server/src/modules/billing/stripe.ts",
    columns: {
      ...commonColumns(), name: "teamName", slug: "teamSlug", personalOwnerId: { message: "personalOwner", references: "user.id" },
      description: "teamDescription", avatarUrl: "teamAvatar", settings: "teamSettings",
      billingEmail: "billingEmail", subscriptionPlanId: "subscriptionPlan", planExpiresAt: "planExpires",
      stripeCustomerId: "stripeCustomer", stripeSubscriptionId: "stripeSubscription",
      subscriptionStatus: "subscriptionStatus", subscriptionInterval: "subscriptionInterval",
      subscriptionAddonIds: "subscriptionAddons", cancelAtPeriodEnd: { message: "cancelAtPeriodEnd", format: "boolean" },
      trialUsedAt: "teamTrial",
    },
  },
  teamMembershipTable: {
    source: "packages/saas-server/src/modules/teams/storage/team-schema.ts; packages/saas-server/src/modules/teams/service.ts; packages/saas-server/src/modules/teams/service.ts",
    columns: {
      ...commonColumns(), teamId: "teamId", userId: "userId", roleId: "roleId",
      isSystemRole: { message: "systemRole", format: "boolean" }, invitedBy: "invitedBy", invitedAt: "invitedAt",
      joinedAt: "joinedAt", expiresAt: "membershipExpires", isActive: { message: "membershipActive", format: "boolean" },
    },
  },
  teamRoleTable: {
    source: "packages/saas-server/src/modules/teams/storage/team-schema.ts; packages/saas-server/src/modules/teams/service.ts",
    columns: {
      ...commonColumns(), teamId: "teamId", name: "roleName", description: "roleDescription",
      permissions: "permissions", metadata: "roleMetadata", isEditable: { message: "roleEditable", format: "boolean" },
    },
  },
  teamInvitationTable: {
    source: "packages/saas-server/src/modules/teams/storage/team-schema.ts; packages/saas-server/src/modules/teams/invitations/service.ts",
    columns: {
      ...commonColumns(), teamId: "teamId", email: "invitationEmail", roleId: "roleId",
      isSystemRole: { message: "systemRole", format: "boolean" }, token: "invitationToken", invitedBy: "invitedBy",
      expiresAt: "invitationExpires", acceptedAt: "acceptedAt", acceptedBy: "acceptedBy",
    },
  },
  teamTrialReservationTable: {
    source: "packages/saas-server/src/modules/teams/storage/team-schema.ts; packages/saas-server/src/modules/billing/stripe.ts",
    columns: {
      ...commonColumns(), userId: "userId", teamId: "teamId", setupIntentId: "setupIntent",
      planId: "trialPlan", interval: "trialInterval", customerId: "trialCustomer",
      paymentMethodId: "paymentMethod", priceId: "trialPrice", trialDays: { message: "trialDays", format: "days" },
      stripeSubscriptionId: "confirmedTrialSubscription", orphanedSubscriptionId: "orphanSubscription",
      lastError: "trialError", lastRecoveryAt: "lastRecovery",
    },
  },
  apiKeyTable: {
    source: "packages/saas-server/src/modules/api-keys/storage/api-key-schema.ts; packages/saas-cloudflare/src/runtime/kv-api-key.ts",
    columns: {
      ...commonColumns(), userId: "userId", teamId: "apiAudience", name: "apiName", keyHash: "keyHash",
      keyPrefix: "keyPrefix", last4: "last4", scopes: "scopes", expiresAt: "apiExpires",
      revokedAt: "apiRevoked", lastUsedAt: "apiLastUsed",
    },
  },
  apiKeyEventTable: {
    source: "packages/saas-server/src/modules/api-keys/storage/api-key-events-schema.ts; packages/saas-server/src/modules/api-keys/repository/audit.ts",
    columns: {
      id: "id", occurredAt: { message: "occurredAt", format: "iso" }, keyId: "apiAuditKey",
      userId: "userId", teamId: "apiAudience", keyName: "apiName", keyPrefix: "keyPrefix", last4: "last4",
      keyCreatedAt: { message: "apiAuditKeyCreated", format: "iso" },
      keyExpiresAt: { message: "apiExpires", format: "iso" },
      actorKind: "apiAuditActorKind", actorId: "apiAuditActor", event: "apiAuditEvent",
      beforeScopes: "apiAuditBeforeScopes", afterScopes: "apiAuditAfterScopes", reason: "apiAuditReason",
    },
  },
  oauthAppTable: {
    source: "packages/saas-server/src/modules/oauth/storage/oauth-schema.ts; packages/saas-server/src/modules/oauth/repository/client.ts",
    columns: {
      ...commonColumns(), clientId: "oauthClient", ownerUserId: "oauthOwnerUser", ownerTeamId: "oauthOwnerTeam",
      name: "oauthName", logoUri: "oauthLogo", redirectUris: "redirectUris", tokenEndpointAuthMethod: "oauthAuthMethod",
      secretHash: "oauthSecret", registrationSource: "registrationSource", verifiedAt: "oauthVerified",
      lastRenewedAt: "oauthRenewed",
    },
  },
  cmsMediaTable: {
    source: "packages/saas-server/src/modules/cms/storage/cms-schema.ts; packages/saas-server/src/modules/cms/media/media-tracking.ts",
    columns: {
      ...commonColumns(), fileName: "fileName", mimeType: "mimeType", sizeInBytes: { message: "sizeBytes", format: "bytes" },
      bucketKey: "bucketKey", width: { message: "width", format: "pixels" }, height: { message: "height", format: "pixels" },
      alt: "mediaAlt", uploadedBy: "uploadedBy",
    },
  },
  cmsEntryTable: {
    source: "packages/saas-server/src/modules/cms/storage/cms-schema.ts; packages/saas-server/src/modules/cms/entry/publishing.ts; packages/saas-server/src/modules/cms/entry/version-history.ts",
    columns: {
      ...commonColumns(), ...entryColumns(), collection: "collection", locale: "contentLocale",
      sourceContentHashes: "sourceContentHashes",
    },
  },
  cmsEntryVersionTable: {
    source: "packages/saas-server/src/modules/cms/storage/cms-schema.ts; packages/saas-server/src/modules/cms/entry/version-history.ts; packages/saas-server/src/modules/cms/entry/versions.ts",
    columns: { ...commonColumns(), ...entryColumns(), entryId: "entryId", versionNumber: "entryVersion" },
  },
  cmsEntryMediaTable: {
    source: "packages/saas-server/src/modules/cms/storage/cms-schema.ts; packages/saas-server/src/modules/cms/media/media-tracking.ts",
    columns: { ...commonColumns(), entryId: "entryId", mediaId: "mediaId", position: "mediaPosition", caption: "caption" },
  },
  cmsTagTable: {
    source: "packages/saas-server/src/modules/cms/storage/cms-schema.ts; packages/saas-server/src/modules/cms/tags.ts",
    columns: {
      ...commonColumns(), name: "tagName", slug: "tagSlug", description: "tagDescription",
      color: "tagColor", locale: "contentLocale", createdBy: "contentCreator",
    },
  },
  cmsEntryTagTable: {
    source: "packages/saas-server/src/modules/cms/storage/cms-schema.ts; packages/saas-server/src/modules/cms/tags.ts",
    columns: { ...commonColumns(), entryId: "entryId", tagId: "tagId" },
  },
  cmsNavigationItemTable: {
    source: "packages/saas-server/src/modules/cms/storage/cms-schema.ts; packages/saas-server/src/modules/cms/repository/navigation.ts",
    columns: {
      ...commonColumns(), navigationKey: "navigationKey", parentId: { message: "navigationParent", references: "cms_navigation_item.id" },
      nodeType: "nodeType", title: "navigationTitle", titleTranslations: "titleTranslations",
      icon: "navigationIcon", iconBody: "iconBody", iconColor: "iconColor", entryId: "navigationEntry",
      slugSegment: "slugSegment", resolvedPath: "resolvedPath", sortOrder: "sortOrder",
    },
  },
  cmsNavigationRedirectTable: {
    source: "packages/saas-server/src/modules/cms/storage/cms-schema.ts; packages/saas-server/src/modules/cms/repository/navigation.ts",
    columns: { ...commonColumns(), navigationKey: "navigationKey", fromPath: "fromPath", toPath: "toPath", statusCode: "redirectStatus" },
  },
  scheduledJobTable: {
    source: "packages/saas-server/src/modules/scheduler/storage/scheduler-schema.ts; packages/saas-server/src/modules/scheduler/jobs.ts; packages/saas-server/src/modules/scheduler/scheduler.ts",
    columns: { ...commonColumns(), type: "jobType", dedupeKey: "dedupeKey", payload: "jobPayload", runAt: "runAt" },
  },
  featureOverrideTable: {
    source: "packages/saas-server/src/modules/configuration/storage/feature-flags-schema.ts; apps/starter/config/features/store.ts; apps/starter/config/features/selector.ts",
    columns: {
      key: "featureKey", overrideValue: "overrideValue", revision: "featureRevision",
      updatedAt: { message: "featureUpdated", format: "iso" }, updatedByUserId: "featureActor",
    },
  },
  featureOverrideChangeTable: {
    source: "packages/saas-server/src/modules/configuration/storage/feature-flags-schema.ts; apps/starter/config/features/store.ts",
    columns: {
      key: { message: "featureKey", references: "feature_override.key" }, revision: "featureRevision",
      previousValue: "previousOverride", value: "overrideValue", reason: "featureReason", actorId: "featureActor",
      changedAt: { message: "featureChanged", format: "iso" },
    },
  },
} satisfies Record<string, TableMetadata>;

function commonColumns(): Record<string, FieldDescription> {
  return {
    id: "id", createdAt: { message: "createdAt", format: "unixSeconds" },
    updatedAt: { message: "updatedAt", format: "unixSeconds" }, updateCounter: "updateCounter",
  };
}

function entryColumns() {
  return {
    title: "entryTitle", content: "entryContent", fields: "entryFields", slug: "entrySlug",
    seoDescription: "seoDescription", status: "entryStatus", publishedAt: "publishedAt",
    featuredImageId: "featuredImage", createdBy: "contentCreator",
  } as const;
}

