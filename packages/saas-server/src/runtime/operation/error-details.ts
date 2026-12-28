/** @aiPurpose Resolve native machine refusal reasons without depending on the selected application's human catalog. */
import type { ActionErrorMessageParams } from "@xsaas/saas-server/contracts/error-params.ts";

// Keyed service-layer errors carry a `Client.*` catalog key, so the RFC 9457 mapper would
// otherwise flatten every distinct reason into the one sentence its status code has. That is what
// an MCP agent reads: "This credential is not allowed to perform this operation" for a full seat
// plan sends it hunting for a missing scope. These are the reasons a caller can act on, restated
// as the untranslated prose `detail` is contractually required to be. Anything not listed still
// falls back to the per-code default, so this table never has to be exhaustive.
//
// Keep entries actionable: name the thing that blocked the call and the operation that unblocks it.
type ProblemDetailFactory = string | ((params: ActionErrorMessageParams) => string);

// Native reason IDs remain stable even when an application does not select their human messages.
// ActionError owns literal/ICU validation at throw sites; this map owns the machine detail facts.
export const PROBLEM_DETAIL_BY_MESSAGE_KEY = {
  "Client.Auth.ResetPassword.errorInvalidToken": "The password-reset token is invalid or has already been used. Request a new reset link.",
  "Client.Auth.ResetPassword.errorTokenExpired": "The password-reset link has expired. Request a new reset link.",
  "Client.Auth.VerifyEmail.errorTokenNotFound": "The verification token is invalid, expired or already used. Request a new verification link.",
  "Client.Auth.Common.errorCaptcha": "The Turnstile challenge is missing or invalid. Complete the challenge and try again.",
  "Client.Errors.userNotFound": "The account for this request no longer exists.",
  "Server.mailOutbound.invalid": "The email input or cursor is invalid. Check the recipient, content, timestamps and pagination filters.",
  "Server.mailOutbound.conflict": "This email request key belongs to another command. Recover the original request using its original parameters.",
  "Server.mailOutbound.retired": "The email request was retired. Use its original receipt; do not recreate it with the same key.",
  "Server.mailOutbound.unavailable": "The mailbox or its private content is unavailable. Check email diagnostics and the original receipt before retrying with the original key.",
  "Server.mailOutbound.notFound": "No eligible email record or recipient exists with this id.",
  "Server.mailOutbound.expired": "The email content or first-submission window has expired. Look up the original request instead of creating it again.",
  "Client.Admin.FeedbackInbox.feedback_email_missing": "The original feedback has no contact email. Use its original account notification channel if available.",
  "Client.Admin.FeedbackInbox.feedback_user_missing": "The original feedback has no available trusted account association. Use its submitted email channel if available; do not infer or rebind an account from that address.",
  "Client.Admin.FeedbackInbox.contactNotFound": "No contact record exists for this feedback and request key. Check the original feedback id and key.",
  "Client.Admin.FeedbackInbox.contactConflict": "This request key is bound to another feedback, channel or administrator. Recover that original contact; start an explicit new contact only when a separate message is intended.",
  "Client.Notifications.Errors.notification_invalid_input": "Check the notification content, recipient and timestamps before retrying.",
  "Client.Notifications.Errors.notification_target_not_allowed": "Use an allowed business destination or omit the target.",
  "Client.Notifications.Errors.notification_recipient_unavailable": "The selected user cannot receive this notification. Choose an eligible user.",
  "Client.Notifications.Errors.notification_team_unavailable": "The selected team is unavailable. Choose an existing team.",
  "Client.Notifications.Errors.notification_not_found": "No notification is available to this caller with that id or request key.",
  "Client.Notifications.Errors.notification_idempotency_conflict": "This request key belongs to a different notification. Recover it using the original command.",
  "Client.Notifications.Errors.notification_request_expired": "This request can no longer create a notification. Look up its original request key to recover a prior publication.",
  "Client.Notifications.Errors.notification_snapshot_capacity_exceeded": "The recipient set exceeds the synchronous publication capacity. Choose a smaller recipient set.",
  "Client.Notifications.Errors.notification_temporarily_unavailable": "Retry the same command and request key to recover any completed publication.",
  "Client.Feedback.errorUnavailable": "Feedback submission is temporarily unavailable. Retry the same submission key and content.",
  "Client.Feedback.errorConflict": "This submission key already belongs to different feedback. Retry the original content, or use a new key for a new submission.",
  "Client.Feedback.errorOrigin": "Submit feedback from this site's origin.",
  "Client.Feedback.errorPayload": "The feedback request exceeds the allowed size. Shorten the message before submitting.",
  "Client.Feedback.errorMedia": "Submit feedback as application/json.",
  "Client.Admin.FeedbackInbox.errorNotFound": "No feedback exists with this id.",
  "Client.Admin.FeedbackInbox.errorConflict": "This feedback changed since it was read. Refresh its revision before updating it.",
  // Teams: membership, limits, and lifecycle.
  "Client.Errors.notAuthenticated": "This request carries no authenticated credential.",
  "Client.Errors.notAuthorized": "This credential may not act on this resource.",
  "Client.Errors.emailVerificationRequired":
    "The account behind this credential has not verified its email address.",
  "Client.Dashboard.Teams.errorTeamNotFound": "No team exists with that id.",
  "Client.Dashboard.Teams.errorTeamPermissionRequired":
    "Your membership of this team does not carry the permission this operation requires.",
  "Client.Dashboard.Teams.errorCreateLimit": ({ max }) =>
    `You have reached the limit of ${max} teams you can create.`,
  "Client.Dashboard.Teams.errorJoinLimit": ({ max }) =>
    `You have reached the limit of ${max} teams you can belong to.`,
  "Client.Dashboard.Teams.errorSlugGeneration":
    "A unique slug could not be derived from that team name. Try a different name.",

  // Invitations: the seat cap and the role argument are the two things a caller gets wrong.
  "Client.Dashboard.Teams.seatLimitReached": ({ seats }) =>
    `This team's plan includes ${seats} seat${seats === 1 ? "" : "s"}, all taken by members or ` +
    "pending invitations. Remove a member, revoke a pending invitation, or upgrade the team's " +
    "plan before inviting again.",
  "Client.Dashboard.Teams.errorInvalidRole":
    "No system role has that id. Call listTeamRoles for the ids this team accepts, and pass " +
    "`isSystemRole: false` when the role is one the team defined itself.",
  "Client.Dashboard.Teams.errorRoleNotFound":
    "This team has no custom role with that id. Call listTeamRoles for the ids it accepts.",
  "Client.Dashboard.Teams.errorOwnerViaInvite":
    "The owner role cannot be granted by invitation; a team has exactly one owner.",
  "Client.Dashboard.Teams.errorNoPermissionAssignRole":
    "Assigning a role other than the default requires the `assign_roles` or " +
    "`change_member_roles` permission.",
  "Client.Dashboard.Teams.errorCannotAssignPermissions":
    "That role grants permissions you do not hold yourself, which would be an escalation.",
  "Client.Dashboard.Teams.errorInvitationNotFound":
    "No pending invitation exists with that id; it may already have been accepted or revoked.",
  "Client.Dashboard.Teams.errorInvitationExpired": "That invitation has expired.",
  "Client.Dashboard.Teams.errorInvitationAlreadyAccepted":
    "That invitation has already been accepted.",
  "Client.Dashboard.Teams.errorInvitationWrongEmail":
    "That invitation was issued to a different email address.",
  "Client.Dashboard.Teams.errorAlreadyOnTeam": "That user is already a member of this team.",

  // Members.
  "Client.Dashboard.Teams.errorMembershipNotFound": "That user is not a member of this team.",
  "Client.Dashboard.Teams.errorCannotRemoveOwner":
    "The team owner cannot be removed. Transfer ownership first.",

  "Client.Dashboard.Teams.errorInvitationEmailNotAllowed":
    "This email address is blocked, so it cannot join a team. Ask an administrator to remove " +
    "the block, or invite a different address.",

  // Account lifecycle: suspension and the registration blocklist.
  "Client.Auth.SignIn.errorAccountSuspended":
    "This account is suspended. Contact support; no credential can restore access.",
  "Client.Auth.SignUp.errorEmailNotAllowed":
    "This email address is blocked, so it cannot create an account. Use a different address, " +
    "or ask an administrator to remove the block.",

  // Account and credentials.
  "Client.Settings.ApiKeys.errorFeatureDisabled":
    "The API Key feature is disabled. Ask an operator to enable it, or use an authorized OAuth credential to list or revoke existing keys. Disabling the feature does not revoke existing keys.",
  "Client.Settings.ApiKeys.errorFeatureUnavailable":
    "API Key feature state could not be read. Retry when the service is available; credential authentication, creation, and scope changes fail closed.",
  "Client.Settings.ApiKeys.errorKeyNotFound": "No API key exists with that id on this account.",
  // Deliberately does not name the scope that made the key uneditable: a caller reaching this over
  // the public API has no business learning that a second scope catalog exists.
  "Client.Settings.ApiKeys.errorKeyNotEditable":
    "This key's scopes cannot be changed here. It was created elsewhere and is managed there.",
  "Client.Settings.ApiKeys.errorInvalidScope":
    "One of the requested scopes is not in this API's scope catalog.",
  "Client.Settings.ApiKeys.errorScopesRequired": "An API key must be created with at least one scope.",
  "Client.Settings.ApiKeys.errorUserLimitReached": ({ max }) =>
    `This account already holds the maximum of ${max} live personal API keys. Revoke a key it no ` +
    "longer uses before creating another; revoked and expired keys do not count.",
  "Client.Settings.ApiKeys.errorTeamLimitReached": ({ max }) =>
    `This team already holds the maximum of ${max} live API keys. Revoke a key it no longer uses ` +
    "before creating another; revoked and expired keys do not count.",
  "Client.Settings.ApiKeys.errorTeamKeyOtherTeam": ({ teamId }) =>
    `This API key is scoped to team ${teamId} and can only act on that team. Address that team ` +
    "instead, or use a key created for the team you want, or a personal key.",
  "Client.Settings.ApiKeys.errorTeamKeyAccountScope": ({ scopes }) =>
    `A team-scoped API key cannot be granted account-only scopes (${scopes}): the audience guard ` +
    "refuses it every account-level operation, so the grant could never be used. Drop those " +
    "scopes, or omit `teamId` to create a personal key that can hold them.",
  "Client.Settings.ApiKeys.errorTeamKeyAccountOnly": ({ teamId }) =>
    `This API key is scoped to team ${teamId}, so it cannot reach account-level operations such ` +
    "as the account profile, sign-in sessions, team creation, or API key management. Use a " +
    "personal API key — one created without a team — for those.",
  "Client.Settings.Profile.errorUpdateFailed": "The profile update could not be saved.",

  // Billing.
  "Client.BillingPlatform.errorTargetInvalid": "Choose a valid workspace and a registered resource reference.",
  "Client.BillingPlatform.errorResourceNotFound": "No registered resource with this id belongs to the addressed workspace.",
  "Client.BillingPlatform.errorTrustedUsageOnly": "Usage settlement is restricted to trusted server execution and cannot be called with a public credential.",
  "Client.BillingPlatform.errorBillingDisabled": "Billing is not configured for this deployment.",
  "Client.BillingPlatform.errorRequestConflict": "This request key is already bound to different purchase parameters. Recover the original request with its original parameters.",
  "Client.BillingPlatform.errorPurchaseUnavailable": "The exact product revision or quantity is not currently available for this target, or its provider binding is not ready. Read the sales catalog and retry an offered revision.",
  "Client.BillingPlatform.errorProviderUnavailable": "Checkout is temporarily unavailable. Retry the same target, parameters and request key to recover any existing purchase.",
  "Client.BillingPlatform.errorInvalidFilters": "The history cursor or filters are invalid. Keep the original target and filters with nextCursor, or start a new page without a cursor.",
  "Client.Promotion.Customer.failures.invalid_input": "Invalid promotion input or cursor. Restart this list without a cursor and preserve the same filters.",
  "Client.Promotion.Customer.personalUnavailable": "The authenticated account has no active owned personal workspace. Restore its personal owner membership before retrying.",
  "Client.Dashboard.Billing.errorTrialUnavailable":
    "This team is not eligible for a trial on that plan.",
  "Client.Dashboard.Billing.errorStartCheckout": "A checkout session could not be started.",
} satisfies Record<string, ProblemDetailFactory>;

/** @aiPurpose Resolve untranslated native refusal details. @aiUsage Pass runtime reason IDs and serializable params; an unlisted reason returns undefined for per-code fallback. */
export function resolveKeyedProblemDetail({
  messageKey,
  messageParams,
}: {
  messageKey: string;
  messageParams?: ActionErrorMessageParams;
}): string | undefined {
  if (!isProblemDetailKey(messageKey)) {
    return undefined;
  }
  const detail = PROBLEM_DETAIL_BY_MESSAGE_KEY[messageKey];

  if (typeof detail === "function") {
    return detail(messageParams ?? {});
  }

  return detail;
}

function isProblemDetailKey(messageKey: string): messageKey is keyof typeof PROBLEM_DETAIL_BY_MESSAGE_KEY {
  return Object.hasOwn(PROBLEM_DETAIL_BY_MESSAGE_KEY, messageKey);
}
