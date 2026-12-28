# Shared admin scenarios

These fixtures belong to the real shared admin components. CSF stories remain beside their components. The production `AdminConsoleProvider` supplies AntD, Pro and theme context; `adminScene` supplies URL context and the Storybook host supplies Intl catalogs. Clipboard replacement is restored after each selected story.

`adminScene` is the shared assembly for this context. It uses the application's runtime `ThemeProvider`, including its client-remount script behavior, and passes the selected story theme to the canonical console provider. Its native `NuqsTestingAdapter hasMemory` commits query updates within the scene; directory stories reuse that adapter and assert controlled checkbox state and exact filter/page inputs in both directions. Stories add only domain-specific data fixtures around that assembly.

## Host boundary handoff

The exclusive `.storybook` owner (`ruvuti`, design-system story-host Task) owns alias registration and reset order. Map each generated module below to `admin-actions.preview.ts`. The `identity` Action module stays with the host's central spy; configuration reexports vepale's existing override spy. Its mocks preserve the original generated function signatures through type-only imports, reject by default and are configured in scene `beforeEach`; do not load the original server module as a spy. Call `resetAdminSceneActions()` before each story-specific setup.

| Generated module | Required exports |
| --- | --- |
| `@xsaas/app/generated/browser/admin-blocked-emails` | `adminDeleteBlockedEmailAction` |
| `@xsaas/app/generated/browser/mail-admin` | `adminFindMailRequestAction`, `adminRetryMailWorkAction`, `adminDeleteMailContentAction` |
| `@xsaas/app/generated/browser/notification-admin` | `adminFindNotificationByRequestAction`, `adminPreviewNotificationRecipientsAction`, `adminSendNotificationAction` |
| `@xsaas/app/generated/browser/administration` | `adminRemoveTeamMemberAction`, `banUserAction`, `countMatchingUsersAction`, `createAdminApiKeyAction`, `createBlockedEmailAction`, `deleteOAuthAppAction`, `getBlockedEmailsAction`, `getOAuthAppsAction`, `getTeamsAction`, `getUsersAction`, `removeUserFromTeamAction`, `revokeAdminApiKeyAction`, `revokeAdminOAuthGrantAction`, `revokeCustomerApiKeyAction`, `revokeUserConnectedAppAction`, `runSystemAction`, `setOAuthAppVerifiedAction`, `setTeamNameAction`, `unbanUserAction` |
| `@xsaas/app/generated/browser/admin-identity` | `listAdminUserSessionsAction`, `revokeAdminUserSessionAction` |
| `@xsaas/app/generated/browser/mail-compose` | `sendEmailAction` |
| `@xsaas/app/generated/browser/identity` | Central host `signOutAction` |

Consumers are the colocated shared admin API panels, revoke dialog, user/team/registration/OAuth collections, access dialogs, browser sessions, mail/notification composers, account menu and system actions. The generated module is the side-effect boundary; the real `useAction`, RHF schemas, dialogs and feedback remain active.

The mail operations form consumes the retry/delete exports through the same generated module alias. [The adjacent effect regression](admin-actions.preview.test.ts) covers native detailed inputs and outcomes, explicit unconfigured refusal, and reset clearing both queued responses and configured defaults between scenes.

Account and workspace read components use the generated cookie HTTP projection. `admin-runtime.preview.ts` exports a typed `browserActionClient` subset and `resetAdminRuntime`; exact-importer substitutions live in `tools/storybook/aliases.ts`. Stories configure native DTOs, render the real hook component normally and assert generated inputs and cancellation options. `adminScene` provides a fresh QueryClient, Suspense, console theme and NuqsTestingAdapter; the host supplies locale, validation and navigation. Independent session/diagnostic failures remain separate cases. No UI factory spy is treated as admission evidence; real cookie/live-admin checks belong to the canonical HTTP procedure tests.

`workspace-details.stories.tsx` retains the bounded roster, invitation, credentials and personal-workspace cases. `team-billing-card.stories.tsx` retains invoice/member risk and no-subscription omission. Investigation scenes invoke `loadFulfillmentInvestigation` with an explicit actor, locale and cancellation signal, then mount its React result; their typed HTTP fixture preserves contextual scopes, input failures, safe resource links and read failure context. Native server factories are not invoked from these browser scenes.
