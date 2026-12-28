# xsaas-admin operations

Generated from OpenAPI. Use `xsaas-admin <group> <operationId> --help` for schema-derived inputs.

| Command | HTTP | Meaning |
| --- | --- | --- |
| `xsaas-admin users adminBanUser` | PUT /api/admin/v1/users/{userId}/ban | Ban a user |
| `xsaas-admin teams adminCancelTeamSubscription` | DELETE /api/admin/v1/teams/{teamId}/subscription | Cancel a team's subscription |
| `xsaas-admin system adminClearCmsCache` | POST /api/admin/v1/system/cms-cache/clear | Clear every cached CMS read |
| `xsaas-admin system adminClearSearchCache` | POST /api/admin/v1/system/search-cache/clear | Clear the CMS search result cache |
| `xsaas-admin feedback adminContactFeedbackSubmitter` | POST /api/admin/v1/feedback/{feedbackId}/contacts | Contact the original feedback submitter |
| `xsaas-admin blocked-emails adminCreateBlockedEmail` | POST /api/admin/v1/blocked-emails | Block an email pattern from registering |
| `xsaas-admin promotion adminCreatePromotionCampaign` | POST /api/admin/v1/promotions/campaigns | Create a promotion draft |
| `xsaas-admin promotion adminCreatePromotionCodeBatch` | POST /api/admin/v1/promotions/code-batches | Generate an entitlement code batch |
| `xsaas-admin promotion adminCreatePromotionResource` | POST /api/admin/v1/promotions/resources | Create a Stripe discount from saved rules |
| `xsaas-admin blocked-emails adminDeleteBlockedEmail` | DELETE /api/admin/v1/blocked-emails/{id} | Remove a blocklist entry |
| `xsaas-admin mail adminDeleteMailContent` | DELETE /api/admin/v1/mail/messages/{messageId}/content | Remove retained email content |
| `xsaas-admin promotion adminDisablePromotionCode` | POST /api/admin/v1/promotions/codes/{codeId}/disable | Disable one entitlement code |
| `xsaas-admin promotion adminDisablePromotionCodeBatch` | POST /api/admin/v1/promotions/code-batches/{batchId}/disable | Disable an entitlement code batch |
| `xsaas-admin promotion adminDisablePromotionResource` | POST /api/admin/v1/promotions/resources/{operationId}/disable | Disable a Stripe discount operation |
| `xsaas-admin mail adminFindMailRequest` | GET /api/admin/v1/mail/by-request | Recover original email acceptance |
| `xsaas-admin notifications adminFindNotificationByRequest` | GET /api/admin/v1/notifications/by-request | Find the original publication result |
| `xsaas-admin feedback adminGetFeedback` | GET /api/admin/v1/feedback/{feedbackId} | Read original feedback |
| `xsaas-admin feedback adminGetFeedbackContact` | GET /api/admin/v1/feedback/{feedbackId}/contacts/{requestKey} | Recover feedback contact acceptance |
| `xsaas-admin mail adminGetMailAttempts` | GET /api/admin/v1/mail/messages/{messageId}/attempts | Inspect durable send attempts |
| `xsaas-admin mail adminGetMailConversation` | GET /api/admin/v1/mail/conversations/{conversationId} | Read a support conversation |
| `xsaas-admin mail adminGetMailDiagnostics` | GET /api/admin/v1/mail/diagnostics | Inspect local email readiness |
| `xsaas-admin mail adminGetMailMessage` | GET /api/admin/v1/mail/messages/{messageId} | Read one stored support message |
| `xsaas-admin mail adminGetMailReceipt` | GET /api/admin/v1/mail/messages/{messageId}/receipt | Read current outbound receipt |
| `xsaas-admin promotion adminGetPromotionCampaign` | GET /api/admin/v1/promotions/campaigns/{campaignId} | Inspect a promotion campaign |
| `xsaas-admin promotion adminGetPromotionCode` | GET /api/admin/v1/promotions/codes/{codeId} | Inspect an issued entitlement code |
| `xsaas-admin promotion adminGetPromotionCodeBatch` | GET /api/admin/v1/promotions/code-batches/{batchId} | Inspect an entitlement code batch |
| `xsaas-admin promotion adminGetPromotionResource` | GET /api/admin/v1/promotions/resources/{operationId} | Inspect a Stripe discount operation |
| `xsaas-admin promotion adminGetPromotionResourceContext` | GET /api/admin/v1/promotions/resources/context | Read verified Stripe preparation choices |
| `xsaas-admin users adminGetUser` | GET /api/admin/v1/users/{userId} | Get one user |
| `xsaas-admin promotion adminImportPromotionResource` | POST /api/admin/v1/promotions/resources/import | Verify and import a Stripe discount |
| `xsaas-admin notifications adminInspectNotification` | GET /api/admin/v1/notifications/{notificationId} | Inspect a completed publication |
| `xsaas-admin blocked-emails adminListBlockedEmails` | GET /api/admin/v1/blocked-emails | List the registration blocklist |
| `xsaas-admin cms adminListCmsEntries` | GET /api/admin/v1/cms/entries | List CMS entries in a collection |
| `xsaas-admin feedback adminListFeedback` | GET /api/admin/v1/feedback | List feedback submissions |
| `xsaas-admin feedback adminListFeedbackContacts` | GET /api/admin/v1/feedback/{feedbackId}/contacts | List feedback contact records |
| `xsaas-admin mail adminListMail` | GET /api/admin/v1/mail | List support conversations |
| `xsaas-admin mail adminListMailActivity` | GET /api/admin/v1/mail/activity | List email submission and delivery facts |
| `xsaas-admin notifications adminListNotifications` | GET /api/admin/v1/notifications | List completed notifications |
| `xsaas-admin oauth-apps adminListOAuthApps` | GET /api/admin/v1/oauth-apps | List registered OAuth apps |
| `xsaas-admin promotion adminListPromotionCampaigns` | GET /api/admin/v1/promotions/campaigns | List promotion campaigns |
| `xsaas-admin promotion adminListPromotionCodeBatches` | GET /api/admin/v1/promotions/code-batches | List entitlement code batches |
| `xsaas-admin promotion adminListPromotionCodes` | GET /api/admin/v1/promotions/codes | Read issued entitlement codes |
| `xsaas-admin promotion adminListPromotionResources` | GET /api/admin/v1/promotions/resources | List Stripe discount operations |
| `xsaas-admin promotion adminListPromotionRewards` | GET /api/admin/v1/promotions/rewards | Find original promotion rewards |
| `xsaas-admin users adminListUserBanEvents` | GET /api/admin/v1/users/{userId}/ban-events | List a user's ban history |
| `xsaas-admin users adminListUsers` | GET /api/admin/v1/users | List every user on the deployment |
| `xsaas-admin promotion adminPreparePromotionResource` | POST /api/admin/v1/promotions/resources/prepare | Prepare immutable Stripe discount rules |
| `xsaas-admin notifications adminPreviewNotificationRecipients` | POST /api/admin/v1/notifications/preview | Preview eligible notification recipients |
| `xsaas-admin promotion adminPreviewPromotionCampaign` | POST /api/admin/v1/promotions/campaigns/preview | Validate promotion draft terms |
| `xsaas-admin cms adminPublishCmsEntry` | POST /api/admin/v1/cms/entries/{entryId}/publish | Publish a CMS entry |
| `xsaas-admin promotion adminPublishPromotionCampaign` | POST /api/admin/v1/promotions/campaigns/{campaignId}/publish | Publish an immutable promotion revision |
| `xsaas-admin system adminPurgeCdnCache` | POST /api/admin/v1/system/cdn-cache/purge | Purge the Workers CDN cache |
| `xsaas-admin system adminPurgeCloudflareCdnCache` | POST /api/admin/v1/system/cloudflare-cdn-cache/purge | Purge the whole Cloudflare CDN cache |
| `xsaas-admin system adminPurgeEdgeHtmlCache` | POST /api/admin/v1/system/edge-html-cache/purge | Purge the stored edge HTML pages |
| `xsaas-admin system adminPurgeKvPageCache` | POST /api/admin/v1/system/kv-page-cache/purge | Purge the KV page cache |
| `xsaas-admin system adminRebuildSearchIndex` | POST /api/admin/v1/system/search-index/rebuild | Rebuild the CMS search index |
| `xsaas-admin promotion adminRecoverPromotionResource` | POST /api/admin/v1/promotions/resources/{operationId}/recover | Reconcile an unknown Stripe operation |
| `xsaas-admin mail adminReplyToMail` | POST /api/admin/v1/mail/reply | Accept a reply to stored incoming mail |
| `xsaas-admin mail adminRetryMailWork` | POST /api/admin/v1/mail/messages/{messageId}/retry | Retry safe email work |
| `xsaas-admin promotion adminRetryPromotionReward` | POST /api/admin/v1/promotions/rewards/{rewardId}/retry | Retry the original promotion fulfillment |
| `xsaas-admin mail adminSendMail` | POST /api/admin/v1/mail | Accept a plain-text support email |
| `xsaas-admin notifications adminSendNotification` | POST /api/admin/v1/notifications | Publish one atomic notification |
| `xsaas-admin feedback adminSetFeedbackHandling` | PATCH /api/admin/v1/feedback/{feedbackId}/handling | Mark feedback handled or reopen it |
| `xsaas-admin oauth-apps adminSetOAuthAppVerified` | PUT /api/admin/v1/oauth-apps/{clientId}/verification | Verify or unverify an OAuth app |
| `xsaas-admin promotion adminSetPromotionCampaignState` | POST /api/admin/v1/promotions/campaigns/{campaignId}/state | Activate, pause or end a promotion |
| `xsaas-admin users adminSetUserRole` | PUT /api/admin/v1/users/{userId}/role | Change a user's role |
| `xsaas-admin promotion adminSyncPromotionResource` | POST /api/admin/v1/promotions/resources/{operationId}/sync | Recheck Stripe discount rules |
| `xsaas-admin users adminUnbanUser` | POST /api/admin/v1/users/{userId}/unban | Lift a user's ban |
| `xsaas-admin promotion adminUpdatePromotionCampaign` | PUT /api/admin/v1/promotions/campaigns/{campaignId} | Save a promotion draft |
