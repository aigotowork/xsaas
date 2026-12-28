/** @aiPurpose Replace only enumerated workspace Actions before the Storybook browser resolves server providers. */
import { fn } from "storybook/test";
import type * as ApiKeys from "@xsaas/app/generated/actions/api-keys.ts";
import type * as Teams from "@xsaas/app/generated/actions/teams.ts";
import type * as Workspaces from "@xsaas/app/generated/actions/workspaces.ts";
import type * as WorkspaceReads from "@xsaas/app/generated/browser/workspaces.ts";
import type * as Notifications from "@xsaas/app/generated/actions/notifications.ts";
import type * as Identity from "@xsaas/app/generated/actions/identity.ts";
import type * as AnalyticsContext from "@xsaas/app/generated/actions/analytics-context.ts";

/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const createApiKeyAction = fn<typeof ApiKeys.createApiKeyAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const updateApiKeyAction = fn<typeof ApiKeys.updateApiKeyAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const revokeApiKeyAction = fn<typeof ApiKeys.revokeApiKeyAction>();

/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const createTeamInvitationAction = fn<typeof Teams.createTeamInvitationAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const revokeTeamInvitationAction = fn<typeof Teams.revokeTeamInvitationAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const removeTeamMemberAction = fn<typeof Teams.removeTeamMemberAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const createTeamAction = fn<typeof Teams.createTeamAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const updateTeamAction = fn<typeof Teams.updateTeamAction>();

/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const updateSelectedTeamAction = fn<typeof Workspaces.updateSelectedTeamAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const acceptInvitationAction = fn<typeof Workspaces.acceptInvitationAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const getPendingInvitationsForCurrentUserAction = fn<typeof Workspaces.getPendingInvitationsForCurrentUserAction>();
/** @aiPurpose Control the native team credential read. @aiUsage Configure the generated browser result in a scene; the host reset restores SCENARIO_REFUSAL. */
export const getTeamApiKeysAction = fn<typeof WorkspaceReads.getTeamApiKeysAction>();

/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const markNotificationReadAction = fn<typeof Notifications.markNotificationReadAction>();

/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const signInAction = fn<typeof Identity.signInAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const signUpAction = fn<typeof Identity.signUpAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const sendVerificationAction = fn<typeof Identity.sendVerificationAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const signOutAction = fn<typeof Identity.signOutAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const acceptTeamInviteAction = fn<typeof Identity.acceptTeamInviteAction>();

/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const syncAnalyticsContextAction = fn<typeof AnalyticsContext.syncAnalyticsContextAction>();
/** @aiPurpose Control the native Action in a scene. @aiUsage Configure a native result with mocked() in story beforeEach and assert calls in play. */
export const revokeAnalyticsContextAction = fn<typeof AnalyticsContext.revokeAnalyticsContextAction>();
