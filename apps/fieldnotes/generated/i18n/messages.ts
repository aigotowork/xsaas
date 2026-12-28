/** @aiPurpose Generated message contracts; regenerate with node scripts/i18n/generate.mjs. */
import type { MessageCall, MessageModule, MessageObject, MessageRaw } from "@xsaas/i18n/message-functions.ts";
import type { MessageCatalog } from "./catalog.d.ts";

export interface ClientAdminBillingMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]> {
  readonly "title": MessageCall<"Billing">;
}

export interface ClientAdminShellMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Shell"]> {
  readonly "admin": MessageCall<"Admin">;
  readonly "panel": MessageCall<"Library administration">;
  readonly "navigation": MessageCall<"Administration navigation">;
  readonly "openMenu": MessageCall<"Open menu">;
  readonly "expandMenu": MessageCall<"Expand navigation">;
  readonly "collapseMenu": MessageCall<"Collapse navigation">;
  readonly "customersAndAccess": MessageCall<"People and access">;
  readonly "commercialOperations": MessageCall<"Commerce">;
  readonly "contentAndDiscovery": MessageCall<"Workspace content">;
  readonly "communicationsAndSupport": MessageCall<"Support">;
  readonly "platformAndDevelopment": MessageCall<"Platform">;
  readonly "entryLoadError": MessageCall<"This administration view is unavailable.">;
  readonly "entryNotFound": MessageCall<"This administration view was not found.">;
  readonly "retry": MessageCall<"Retry">;
  readonly "cancel": MessageCall<"Return">;
}

export interface ClientAdminMessages extends MessageObject<MessageCatalog["Client"]["Admin"]> {
  readonly "Billing": ClientAdminBillingMessages;
  readonly "Shell": ClientAdminShellMessages;
}

export interface ClientAuthCommonMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["Common"]> {
  readonly "emailLabel": MessageCall<"Email">;
  readonly "emailDescription": MessageCall<"Enter the email address for your account.">;
  readonly "emailPlaceholder": MessageCall<"Email address">;
  readonly "passwordPlaceholder": MessageCall<"Password">;
  readonly "passwordDescription": MessageCall<"Enter the password you use to sign in.">;
  readonly "or": MessageCall<"Or">;
  readonly "signIn": MessageCall<"Sign In">;
  readonly "signInWithProvider": MessageCall<"Sign in with {provider}">;
  readonly "signUpWithProvider": MessageCall<"Sign up with {provider}">;
  readonly "linkProvider": MessageCall<"Link {provider}">;
  readonly "connectingProvider": MessageCall<"Connecting to {provider}…">;
  readonly "socialStartError": MessageCall<"Could not connect to {provider}. Check your connection and try again.">;
  readonly "socialCallbackError": MessageCall<"Sign-in was cancelled or could not be completed. Try again or use another sign-in method.">;
  readonly "socialLinkConflict": MessageCall<"This provider account cannot be linked to your account. Use a different provider account or sign in with your existing method.">;
  readonly "socialAccountNotLinked": MessageCall<"An account with this email already exists. Sign in with your existing method, then link this provider in Security settings.">;
  readonly "backToSignIn": MessageCall<"Back to sign in">;
  readonly "backToLogin": MessageCall<"Back to login">;
  readonly "genericError": MessageCall<"Something went wrong">;
  readonly "errorCaptcha": MessageCall<"Please complete the captcha">;
  readonly "errorEmailAlreadyVerified": MessageCall<"Email is already verified">;
}

export interface ClientAuthResetPasswordMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["ResetPassword"]> {
  readonly "errorInvalidToken": MessageCall<"Invalid or expired reset token">;
  readonly "errorTokenExpired": MessageCall<"Reset token has expired">;
}

export interface ClientAuthSignInMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["SignIn"]> {
  readonly "errorInvalidCredentials": MessageCall<"The email or password is incorrect.">;
  readonly "errorEmailNotVerified": MessageCall<"Verify your email before signing in.">;
  readonly "errorAccountSuspended": MessageCall<"This account is suspended. Contact support.">;
}

export interface ClientAuthSignUpmetaMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["SignUp"]["meta"]> {
  readonly "title": MessageCall<"Sign Up">;
  readonly "description": MessageCall<"Create a new account">;
}

export interface ClientAuthSignUpMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["SignUp"]> {
  readonly "meta": ClientAuthSignUpmetaMessages;
  readonly "heading": MessageCall<"Create your account">;
  readonly "hasAccountPrompt": MessageCall<"Already have an account?">;
  readonly "signInLink": MessageCall<"Sign in">;
  readonly "createAccountWithPassword": MessageCall<"Create Account with Password">;
  readonly "firstNamePlaceholder": MessageCall<"First Name">;
  readonly "lastNamePlaceholder": MessageCall<"Last Name">;
  readonly "agreementPrefix": MessageCall<"By signing up, you agree to our">;
  readonly "termsOfService": MessageCall<"Terms of Service">;
  readonly "and": MessageCall<"and">;
  readonly "privacyPolicy": MessageCall<"Privacy Policy">;
  readonly "toastCreatingAccount": MessageCall<"Creating your account...">;
  readonly "toastAccountCreated": MessageCall<"Account created successfully">;
  readonly "errorEmailTaken": MessageCall<"Email already taken">;
  readonly "errorEmailNotAllowed": MessageCall<"This email address cannot be used to register.">;
}

export interface ClientAuthVerifyEmailmetaMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["VerifyEmail"]["meta"]> {
  readonly "title": MessageCall<"Verify Email">;
  readonly "description": MessageCall<"Verify your email address">;
}

export interface ClientAuthVerifyEmailMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["VerifyEmail"]> {
  readonly "meta": ClientAuthVerifyEmailmetaMessages;
  readonly "verifyingTitle": MessageCall<"Verifying Email">;
  readonly "verifyingDescription": MessageCall<"Please wait while we verify your email address...">;
  readonly "failedTitle": MessageCall<"Verification failed">;
  readonly "failedDescription": MessageCall<"Failed to verify email">;
  readonly "notFoundTitle": MessageCall<"Invalid Verification Link">;
  readonly "notFoundDescription": MessageCall<"The verification link you clicked is invalid or has expired. This can happen if:">;
  readonly "notFoundReasonExpired": MessageCall<"The link has expired (verification links are valid for 24 hours)">;
  readonly "notFoundReasonAlreadyVerified": MessageCall<"You've already verified your email">;
  readonly "notFoundReasonModified": MessageCall<"The link was modified or is incomplete">;
  readonly "goToHome": MessageCall<"Go to Home">;
  readonly "toastVerifying": MessageCall<"Verifying your email...">;
  readonly "toastVerifySuccess": MessageCall<"Email verified successfully">;
  readonly "toastVerifyFailed": MessageCall<"Failed to verify email">;
  readonly "toastInvalidToken": MessageCall<"Invalid verification token">;
  readonly "errorTokenNotFound": MessageCall<"Verification token not found or expired">;
  readonly "requestDescription": MessageCall<"Enter your email address to request a verification link.">;
}

export interface ClientAuthMessages extends MessageObject<MessageCatalog["Client"]["Auth"]> {
  readonly "Common": ClientAuthCommonMessages;
  readonly "ResetPassword": ClientAuthResetPasswordMessages;
  readonly "SignIn": ClientAuthSignInMessages;
  readonly "SignUp": ClientAuthSignUpMessages;
  readonly "VerifyEmail": ClientAuthVerifyEmailMessages;
}

export interface ClientDashboardTeamsMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Teams"]> {
  readonly "errorTeamNotFoundOrNotMember": MessageCall<"This workspace is unavailable to your account.">;
  readonly "errorUpdateSelectedTeam": MessageCall<"The workspace selection could not be saved.">;
  readonly "errorNoAccountEmail": MessageCall<"This account needs an email address to continue.">;
  readonly "errorInvitationEmailNotAllowed": MessageCall<"This email address cannot be used to register.">;
}

export interface ClientDashboardMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]> {
  readonly "Teams": ClientDashboardTeamsMessages;
}

export interface ClientDocsmetaMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["meta"]> {
  readonly "title": MessageCall<"Library guides">;
  readonly "description": MessageCall<"Published practical field guides.">;
}

export interface ClientDocsMessages extends MessageObject<MessageCatalog["Client"]["Docs"]> {
  readonly "meta": ClientDocsmetaMessages;
}

export interface ClientErrorsMessages extends MessageObject<MessageCatalog["Client"]["Errors"]> {
  readonly "unexpected": MessageCall<"The service is unavailable. Try again.">;
  readonly "invalidInput": MessageCall<"Check the submitted values.">;
  readonly "notAuthorized": MessageCall<"This operation is unavailable.">;
  readonly "notAuthenticated": MessageCall<"Sign in to continue.">;
  readonly "requiresBrowserSession": MessageCall<"Sign in through this browser to continue.">;
  readonly "emailVerificationRequired": MessageCall<"Verify your email to continue.">;
  readonly "tooManyRequests": MessageCall<"Too many requests. Try again later.">;
  readonly "rateLimitExceeded": MessageCall<"Too many requests. Try again in {minutes, number} minutes.">;
  readonly "pageErrorTitle": MessageCall<"This page is unavailable.">;
  readonly "retrying": MessageCall<"Retrying…">;
  readonly "retry": MessageCall<"Retry">;
}

export interface ClientFieldnotesMessages extends MessageObject<MessageCatalog["Client"]["Fieldnotes"]> {
  readonly "name": MessageCall<"Fieldnotes">;
  readonly "description": MessageCall<"Notes for your personal workspace.">;
  readonly "notes": MessageCall<"My notes">;
  readonly "newNote": MessageCall<"New note">;
  readonly "title": MessageCall<"Title">;
  readonly "body": MessageCall<"Content">;
  readonly "save": MessageCall<"Save">;
  readonly "empty": MessageCall<"No notes yet.">;
  readonly "saved": MessageCall<"Note saved">;
  readonly "conflict": MessageCall<"This note has changed. Reload it before saving.">;
  readonly "signIn": MessageCall<"Sign in">;
  readonly "signOut": MessageCall<"Sign out">;
  readonly "unsavedChanges": MessageCall<"You have unsaved changes. Discard them?">;
  readonly "discard": MessageCall<"Discard changes">;
  readonly "reload": MessageCall<"Reload">;
  readonly "notFound": MessageCall<"This note was not found.">;
  readonly "email": MessageCall<"Email">;
  readonly "password": MessageCall<"Password">;
  readonly "admin": MessageCall<"Staff access">;
  readonly "loading": MessageCall<"Loading…">;
  readonly "signingIn": MessageCall<"Signing in…">;
  readonly "failed": MessageCall<"The request failed. Try again.">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "signUp": MessageCall<"Create an account">;
  readonly "verifyEmail": MessageCall<"Verify email">;
  readonly "checkEmail": MessageCall<"Check your email for the verification link.">;
  readonly "confirmPassword": MessageCall<"Confirm password">;
  readonly "previousPage": MessageCall<"Previous page">;
  readonly "nextPage": MessageCall<"Next page">;
  readonly "firstName": MessageCall<"First name">;
  readonly "lastName": MessageCall<"Last name">;
  readonly "invalidVerification": MessageCall<"The verification link is invalid or expired.">;
}

export interface ClientSettingsNavMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["Nav"]> {
  readonly "toastSigningOut": MessageCall<"Signing out…">;
  readonly "toastSignOutError": MessageCall<"Sign out could not be confirmed.">;
}

export interface ClientSettingsMessages extends MessageObject<MessageCatalog["Client"]["Settings"]> {
  readonly "Nav": ClientSettingsNavMessages;
}

export interface ClientSidebaruserMessages extends MessageObject<MessageCatalog["Client"]["Sidebar"]["user"]> {
  readonly "account": MessageCall<"Account">;
  readonly "changeTheme": MessageCall<"Change theme">;
  readonly "changeLanguage": MessageCall<"Change language">;
  readonly "logOut": MessageCall<"Log out">;
}

export interface ClientSidebarMessages extends MessageObject<MessageCatalog["Client"]["Sidebar"]> {
  readonly "user": ClientSidebaruserMessages;
}

export interface ClientThemeSwitchMessages extends MessageObject<MessageCatalog["Client"]["ThemeSwitch"]> {
  readonly "system": MessageCall<"System default">;
  readonly "light": MessageCall<"Light">;
  readonly "dark": MessageCall<"Dark">;
}

export interface ClientValidationMessages extends MessageObject<MessageCatalog["Client"]["Validation"]> {
  readonly "required": MessageCall<"Enter a value.">;
  readonly "invalidString": MessageCall<"Enter text.">;
  readonly "invalidNumber": MessageCall<"Enter a number.">;
  readonly "maxLength": MessageCall<"Use at most {max, number} characters.">;
  readonly "minLength": MessageCall<"Use at least {min, number} characters.">;
  readonly "invalidEmail": MessageCall<"Enter a valid email address.">;
  readonly "emailMaxLength": MessageCall<"Use at most {max, number} characters for your email.">;
  readonly "passwordMinLength": MessageCall<"Use at least {min, number} characters for your password.">;
  readonly "passwordMaxLength": MessageCall<"Use at most {max, number} characters for your password.">;
}

export interface ClientMessages extends MessageObject<MessageCatalog["Client"]> {
  readonly "Admin": ClientAdminMessages;
  readonly "Auth": ClientAuthMessages;
  readonly "Dashboard": ClientDashboardMessages;
  readonly "Docs": ClientDocsMessages;
  readonly "Errors": ClientErrorsMessages;
  readonly "Fieldnotes": ClientFieldnotesMessages;
  readonly "Settings": ClientSettingsMessages;
  readonly "Sidebar": ClientSidebarMessages;
  readonly "ThemeSwitch": ClientThemeSwitchMessages;
  readonly "Validation": ClientValidationMessages;
}

export interface EmailsCommonMessages extends MessageObject<MessageCatalog["Emails"]["Common"]> {
  readonly "greeting": MessageCall<"Hi {username},">;
  readonly "fallbackText": MessageCall<"If you're having trouble with the button above, copy and paste this URL into your browser:">;
  readonly "footerText": MessageCall<"This is an automated message from {siteDomain}. Please do not reply to this email.">;
}

export interface EmailsEmailVerificationMessages extends MessageObject<MessageCatalog["Emails"]["EmailVerification"]> {
  readonly "subject": MessageCall<"Verify your email for {siteDomain}">;
  readonly "title": MessageCall<"Verify your {siteDomain} email">;
  readonly "intro": MessageCall<"Thanks for signing up for {siteDomain}! We need to verify your email address to complete your registration. Please click the button below to verify your email address.">;
  readonly "buttonLabel": MessageCall<"Verify Email Address">;
  readonly "secondaryText": MessageCall<"This verification link will expire in {expirationHours, plural, =1 {1 hour} other {# hours}}. After that, you'll need to request a new verification email.">;
  readonly "fallbackText": MessageCall<"If you didn't create an account on {siteDomain}, you can safely ignore this email.">;
}

export interface EmailsPasswordResetMessages extends MessageObject<MessageCatalog["Emails"]["PasswordReset"]> {
  readonly "subject": MessageCall<"Reset your password for {siteDomain}">;
  readonly "title": MessageCall<"Reset your {siteDomain} password">;
  readonly "intro": MessageCall<"We received a request to reset your password for your {siteDomain} account. Click the button below to choose a new password. For security reasons, this link will expire in 1 hour.">;
  readonly "buttonLabel": MessageCall<"Reset Password">;
  readonly "secondaryText": MessageCall<"If you didn't request this password reset, you can safely ignore this email. Your {siteDomain} account password will remain unchanged.">;
  readonly "footerText": MessageCall<"This is an automated message from {siteDomain}. If you did not request this email, please ignore it or contact support if you have concerns.">;
}

export interface EmailsTeamInvitationMessages extends MessageObject<MessageCatalog["Emails"]["TeamInvitation"]> {
  readonly "subject": MessageCall<"You've been invited to join a team on {siteDomain}">;
  readonly "title": MessageCall<"You've been invited to join a team on {siteDomain}">;
  readonly "greeting": MessageCall<"Hello,">;
  readonly "intro": MessageCall<"{inviterName} has invited you to join the \"{teamName}\" team on {siteDomain}.">;
  readonly "buttonLabel": MessageCall<"Accept Invitation">;
  readonly "secondaryText": MessageCall<"This invitation was sent to {recipientEmail}. If you don't have an account yet, you'll be able to create one when you accept the invitation.">;
  readonly "fallbackText": MessageCall<"If you didn't expect to receive an invitation to this team, you can safely ignore this email.">;
}

export interface EmailsMessages extends MessageObject<MessageCatalog["Emails"]> {
  readonly "Common": EmailsCommonMessages;
  readonly "EmailVerification": EmailsEmailVerificationMessages;
  readonly "PasswordReset": EmailsPasswordResetMessages;
  readonly "TeamInvitation": EmailsTeamInvitationMessages;
}

export interface ServermailOutboundMessages extends MessageObject<MessageCatalog["Server"]["mailOutbound"]> {
  readonly "invalid": MessageCall<"Invalid email request">;
  readonly "conflict": MessageCall<"This request key was already used for different content">;
  readonly "retired": MessageCall<"The original request has expired">;
  readonly "unavailable": MessageCall<"Email service is unavailable">;
  readonly "notFound": MessageCall<"Email not found">;
  readonly "expired": MessageCall<"This request has expired">;
}

export interface ServerMessages extends MessageObject<MessageCatalog["Server"]> {
  readonly "mailOutbound": ServermailOutboundMessages;
}

export const clientAdminBillingMessages: MessageModule<ClientAdminBillingMessages, "Client.Admin.Billing"> = { namespace: "Client.Admin.Billing" };
export const clientAdminShellMessages: MessageModule<ClientAdminShellMessages, "Client.Admin.Shell"> = { namespace: "Client.Admin.Shell" };
export const clientAdminMessages: MessageModule<ClientAdminMessages, "Client.Admin"> = { namespace: "Client.Admin" };
export const clientAuthCommonMessages: MessageModule<ClientAuthCommonMessages, "Client.Auth.Common"> = { namespace: "Client.Auth.Common" };
export const clientAuthResetPasswordMessages: MessageModule<ClientAuthResetPasswordMessages, "Client.Auth.ResetPassword"> = { namespace: "Client.Auth.ResetPassword" };
export const clientAuthSignInMessages: MessageModule<ClientAuthSignInMessages, "Client.Auth.SignIn"> = { namespace: "Client.Auth.SignIn" };
export const clientAuthSignUpmetaMessages: MessageModule<ClientAuthSignUpmetaMessages, "Client.Auth.SignUp.meta"> = { namespace: "Client.Auth.SignUp.meta" };
export const clientAuthSignUpMessages: MessageModule<ClientAuthSignUpMessages, "Client.Auth.SignUp"> = { namespace: "Client.Auth.SignUp" };
export const clientAuthVerifyEmailmetaMessages: MessageModule<ClientAuthVerifyEmailmetaMessages, "Client.Auth.VerifyEmail.meta"> = { namespace: "Client.Auth.VerifyEmail.meta" };
export const clientAuthVerifyEmailMessages: MessageModule<ClientAuthVerifyEmailMessages, "Client.Auth.VerifyEmail"> = { namespace: "Client.Auth.VerifyEmail" };
export const clientAuthMessages: MessageModule<ClientAuthMessages, "Client.Auth"> = { namespace: "Client.Auth" };
export const clientDashboardTeamsMessages: MessageModule<ClientDashboardTeamsMessages, "Client.Dashboard.Teams"> = { namespace: "Client.Dashboard.Teams" };
export const clientDashboardMessages: MessageModule<ClientDashboardMessages, "Client.Dashboard"> = { namespace: "Client.Dashboard" };
export const clientDocsmetaMessages: MessageModule<ClientDocsmetaMessages, "Client.Docs.meta"> = { namespace: "Client.Docs.meta" };
export const clientDocsMessages: MessageModule<ClientDocsMessages, "Client.Docs"> = { namespace: "Client.Docs" };
export const clientErrorsMessages: MessageModule<ClientErrorsMessages, "Client.Errors"> = { namespace: "Client.Errors" };
export const clientFieldnotesMessages: MessageModule<ClientFieldnotesMessages, "Client.Fieldnotes"> = { namespace: "Client.Fieldnotes" };
export const clientSettingsNavMessages: MessageModule<ClientSettingsNavMessages, "Client.Settings.Nav"> = { namespace: "Client.Settings.Nav" };
export const clientSettingsMessages: MessageModule<ClientSettingsMessages, "Client.Settings"> = { namespace: "Client.Settings" };
export const clientSidebaruserMessages: MessageModule<ClientSidebaruserMessages, "Client.Sidebar.user"> = { namespace: "Client.Sidebar.user" };
export const clientSidebarMessages: MessageModule<ClientSidebarMessages, "Client.Sidebar"> = { namespace: "Client.Sidebar" };
export const clientThemeSwitchMessages: MessageModule<ClientThemeSwitchMessages, "Client.ThemeSwitch"> = { namespace: "Client.ThemeSwitch" };
export const clientValidationMessages: MessageModule<ClientValidationMessages, "Client.Validation"> = { namespace: "Client.Validation" };
export const clientMessages: MessageModule<ClientMessages, "Client"> = { namespace: "Client" };
export const emailsCommonMessages: MessageModule<EmailsCommonMessages, "Emails.Common"> = { namespace: "Emails.Common" };
export const emailsEmailVerificationMessages: MessageModule<EmailsEmailVerificationMessages, "Emails.EmailVerification"> = { namespace: "Emails.EmailVerification" };
export const emailsPasswordResetMessages: MessageModule<EmailsPasswordResetMessages, "Emails.PasswordReset"> = { namespace: "Emails.PasswordReset" };
export const emailsTeamInvitationMessages: MessageModule<EmailsTeamInvitationMessages, "Emails.TeamInvitation"> = { namespace: "Emails.TeamInvitation" };
export const emailsMessages: MessageModule<EmailsMessages, "Emails"> = { namespace: "Emails" };
export const servermailOutboundMessages: MessageModule<ServermailOutboundMessages, "Server.mailOutbound"> = { namespace: "Server.mailOutbound" };
export const serverMessages: MessageModule<ServerMessages, "Server"> = { namespace: "Server" };
