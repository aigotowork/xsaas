# xsaas operations

Generated from OpenAPI. Use `xsaas <group> <operationId> --help` for schema-derived inputs.

| Command | HTTP | Meaning |
| --- | --- | --- |
| `xsaas promotion claimMyPromotionCheckIn` | POST /api/v1/promotions/check-ins | Claim your current check-in reward |
| `xsaas api-keys createApiKey` | POST /api/v1/api-keys | Create an API key |
| `xsaas teams createTeam` | POST /api/v1/teams | Create a team |
| `xsaas invitations createTeamInvitation` | POST /api/v1/teams/{teamId}/invitations | Invite someone to a team |
| `xsaas account forgotPassword` | POST /api/v1/auth/forgot-password | Request a password reset email |
| `xsaas billing getBillingEntitlements` | GET /api/v1/teams/{teamId}/billing/entitlements | Read workspace entitlements and balances |
| `xsaas billing getBillingUsageOperation` | GET /api/v1/teams/{teamId}/billing/usage/{operationId} | Read a usage operation |
| `xsaas account getCredential` | GET /api/v1/credential | Describe the calling credential |
| `xsaas account getMe` | GET /api/v1/me | Get the authenticated account |
| `xsaas promotion getMyPromotionCheckIn` | GET /api/v1/promotions/check-ins/{campaignId}/{ruleKey} | Read your check-in eligibility |
| `xsaas promotion getMyPromotionOverview` | GET /api/v1/promotions | Read your promotion center |
| `xsaas teams getTeam` | GET /api/v1/teams/{teamId} | Get a team |
| `xsaas billing getTeamBilling` | GET /api/v1/teams/{teamId}/billing | Get a team's subscription |
| `xsaas api-keys listApiKeys` | GET /api/v1/api-keys | List API keys |
| `xsaas billing listBillingEvents` | GET /api/v1/teams/{teamId}/billing/events | Read the billing operation timeline |
| `xsaas billing listBillingFulfillments` | GET /api/v1/teams/{teamId}/billing/fulfillments | Read grant processing statuses |
| `xsaas billing listBillingPurchases` | GET /api/v1/teams/{teamId}/billing/purchases | Read workspace purchase statuses |
| `xsaas billing listBillingUsage` | GET /api/v1/teams/{teamId}/billing/usage | List workspace usage operations |
| `xsaas promotion listMyPromotionReferrals` | GET /api/v1/promotions/referrals | List your masked referral sources |
| `xsaas promotion listMyPromotionRewards` | GET /api/v1/promotions/rewards | List your promotion rewards |
| `xsaas account listMySessions` | GET /api/v1/me/sessions | List sign-in sessions |
| `xsaas invitations listTeamInvitations` | GET /api/v1/teams/{teamId}/invitations | List pending team invitations |
| `xsaas members listTeamMembers` | GET /api/v1/teams/{teamId}/members | List team members |
| `xsaas invitations listTeamRoles` | GET /api/v1/teams/{teamId}/roles | List the roles a team can assign |
| `xsaas teams listTeams` | GET /api/v1/teams | List the caller's teams |
| `xsaas promotion redeemMyPromotionCode` | POST /api/v1/promotions/redemptions | Redeem an entitlement code |
| `xsaas members removeTeamMember` | DELETE /api/v1/teams/{teamId}/members/{userId} | Remove a team member |
| `xsaas account resetPassword` | POST /api/v1/auth/reset-password | Reset an account password |
| `xsaas api-keys revokeApiKey` | DELETE /api/v1/api-keys/{keyId} | Revoke an API key |
| `xsaas account revokeMySession` | DELETE /api/v1/me/sessions/{sessionId} | Revoke a sign-in session |
| `xsaas invitations revokeTeamInvitation` | DELETE /api/v1/teams/{teamId}/invitations/{invitationId} | Revoke a pending invitation |
| `xsaas content searchPublicDocs` | GET /api/docs/search | Search documentation |
| `xsaas billing startBillingCheckout` | POST /api/v1/teams/{teamId}/billing/checkout | Start a purchase for a workspace |
| `xsaas feedback submitPublicFeedback` | POST /api/feedback | Submit feedback |
| `xsaas api-keys updateApiKey` | PATCH /api/v1/api-keys/{keyId} | Update an API key's scopes |
| `xsaas account updateMe` | PATCH /api/v1/me | Update the authenticated account |
| `xsaas teams updateTeam` | PATCH /api/v1/teams/{teamId} | Rename a team |
| `xsaas account verifyEmail` | POST /api/v1/auth/verify-email | Verify an account email address |
