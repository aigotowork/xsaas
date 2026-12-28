/** @aiPurpose Generated message contracts; regenerate with node scripts/i18n/generate.mjs. */
export interface MessageCatalog {
"Client": {
"Admin": {
"Billing": {
"title": "Billing";
};
"Shell": {
"admin": "Admin";
"panel": "Library administration";
"navigation": "Administration navigation";
"openMenu": "Open menu";
"expandMenu": "Expand navigation";
"collapseMenu": "Collapse navigation";
"customersAndAccess": "People and access";
"commercialOperations": "Commerce";
"contentAndDiscovery": "Workspace content";
"communicationsAndSupport": "Support";
"platformAndDevelopment": "Platform";
"entryLoadError": "This administration view is unavailable.";
"entryNotFound": "This administration view was not found.";
"retry": "Retry";
"cancel": "Return";
};
};
"Auth": {
"Common": {
"emailLabel": "Email";
"emailDescription": "Enter the email address for your account.";
"emailPlaceholder": "Email address";
"passwordPlaceholder": "Password";
"passwordDescription": "Enter the password you use to sign in.";
"or": "Or";
"signIn": "Sign In";
"signInWithProvider": "Sign in with {provider}";
"signUpWithProvider": "Sign up with {provider}";
"linkProvider": "Link {provider}";
"connectingProvider": "Connecting to {provider}…";
"socialStartError": "Could not connect to {provider}. Check your connection and try again.";
"socialCallbackError": "Sign-in was cancelled or could not be completed. Try again or use another sign-in method.";
"socialLinkConflict": "This provider account cannot be linked to your account. Use a different provider account or sign in with your existing method.";
"socialAccountNotLinked": "An account with this email already exists. Sign in with your existing method, then link this provider in Security settings.";
"backToSignIn": "Back to sign in";
"backToLogin": "Back to login";
"genericError": "Something went wrong";
"errorCaptcha": "Please complete the captcha";
"errorEmailAlreadyVerified": "Email is already verified";
};
"ResetPassword": {
"errorInvalidToken": "Invalid or expired reset token";
"errorTokenExpired": "Reset token has expired";
};
"SignIn": {
"errorInvalidCredentials": "The email or password is incorrect.";
"errorEmailNotVerified": "Verify your email before signing in.";
"errorAccountSuspended": "This account is suspended. Contact support.";
};
"SignUp": {
"meta": {
"title": "Sign Up";
"description": "Create a new account";
};
"heading": "Create your account";
"hasAccountPrompt": "Already have an account?";
"signInLink": "Sign in";
"createAccountWithPassword": "Create Account with Password";
"firstNamePlaceholder": "First Name";
"lastNamePlaceholder": "Last Name";
"agreementPrefix": "By signing up, you agree to our";
"termsOfService": "Terms of Service";
"and": "and";
"privacyPolicy": "Privacy Policy";
"toastCreatingAccount": "Creating your account...";
"toastAccountCreated": "Account created successfully";
"errorEmailTaken": "Email already taken";
"errorEmailNotAllowed": "This email address cannot be used to register.";
};
"VerifyEmail": {
"meta": {
"title": "Verify Email";
"description": "Verify your email address";
};
"verifyingTitle": "Verifying Email";
"verifyingDescription": "Please wait while we verify your email address...";
"failedTitle": "Verification failed";
"failedDescription": "Failed to verify email";
"notFoundTitle": "Invalid Verification Link";
"notFoundDescription": "The verification link you clicked is invalid or has expired. This can happen if:";
"notFoundReasonExpired": "The link has expired (verification links are valid for 24 hours)";
"notFoundReasonAlreadyVerified": "You've already verified your email";
"notFoundReasonModified": "The link was modified or is incomplete";
"goToHome": "Go to Home";
"toastVerifying": "Verifying your email...";
"toastVerifySuccess": "Email verified successfully";
"toastVerifyFailed": "Failed to verify email";
"toastInvalidToken": "Invalid verification token";
"errorTokenNotFound": "Verification token not found or expired";
"requestDescription": "Enter your email address to request a verification link.";
};
};
"Dashboard": {
"Teams": {
"errorTeamNotFoundOrNotMember": "This workspace is unavailable to your account.";
"errorUpdateSelectedTeam": "The workspace selection could not be saved.";
"errorNoAccountEmail": "This account needs an email address to continue.";
"errorInvitationEmailNotAllowed": "This email address cannot be used to register.";
};
};
"Docs": {
"meta": {
"title": "Library guides";
"description": "Published practical field guides.";
};
};
"Errors": {
"unexpected": "The service is unavailable. Try again.";
"invalidInput": "Check the submitted values.";
"notAuthorized": "This operation is unavailable.";
"notAuthenticated": "Sign in to continue.";
"requiresBrowserSession": "Sign in through this browser to continue.";
"emailVerificationRequired": "Verify your email to continue.";
"tooManyRequests": "Too many requests. Try again later.";
"rateLimitExceeded": "Too many requests. Try again in {minutes, number} minutes.";
"pageErrorTitle": "This page is unavailable.";
"retrying": "Retrying…";
"retry": "Retry";
};
"Fieldnotes": {
"name": "Fieldnotes";
"description": "Notes for your personal workspace.";
"notes": "My notes";
"newNote": "New note";
"title": "Title";
"body": "Content";
"save": "Save";
"empty": "No notes yet.";
"saved": "Note saved";
"conflict": "This note has changed. Reload it before saving.";
"signIn": "Sign in";
"signOut": "Sign out";
"unsavedChanges": "You have unsaved changes. Discard them?";
"discard": "Discard changes";
"reload": "Reload";
"notFound": "This note was not found.";
"email": "Email";
"password": "Password";
"admin": "Staff access";
"loading": "Loading…";
"signingIn": "Signing in…";
"failed": "The request failed. Try again.";
"cancel": "Cancel";
"signUp": "Create an account";
"verifyEmail": "Verify email";
"checkEmail": "Check your email for the verification link.";
"confirmPassword": "Confirm password";
"previousPage": "Previous page";
"nextPage": "Next page";
"firstName": "First name";
"lastName": "Last name";
"invalidVerification": "The verification link is invalid or expired.";
};
"Settings": {
"Nav": {
"toastSigningOut": "Signing out…";
"toastSignOutError": "Sign out could not be confirmed.";
};
};
"Sidebar": {
"user": {
"account": "Account";
"changeTheme": "Change theme";
"changeLanguage": "Change language";
"logOut": "Log out";
};
};
"ThemeSwitch": {
"system": "System default";
"light": "Light";
"dark": "Dark";
};
"Validation": {
"required": "Enter a value.";
"invalidString": "Enter text.";
"invalidNumber": "Enter a number.";
"maxLength": "Use at most {max, number} characters.";
"minLength": "Use at least {min, number} characters.";
"invalidEmail": "Enter a valid email address.";
"emailMaxLength": "Use at most {max, number} characters for your email.";
"passwordMinLength": "Use at least {min, number} characters for your password.";
"passwordMaxLength": "Use at most {max, number} characters for your password.";
};
};
"Emails": {
"Common": {
"greeting": "Hi {username},";
"fallbackText": "If you're having trouble with the button above, copy and paste this URL into your browser:";
"footerText": "This is an automated message from {siteDomain}. Please do not reply to this email.";
};
"EmailVerification": {
"subject": "Verify your email for {siteDomain}";
"title": "Verify your {siteDomain} email";
"intro": "Thanks for signing up for {siteDomain}! We need to verify your email address to complete your registration. Please click the button below to verify your email address.";
"buttonLabel": "Verify Email Address";
"secondaryText": "This verification link will expire in {expirationHours, plural, =1 {1 hour} other {# hours}}. After that, you'll need to request a new verification email.";
"fallbackText": "If you didn't create an account on {siteDomain}, you can safely ignore this email.";
};
"PasswordReset": {
"subject": "Reset your password for {siteDomain}";
"title": "Reset your {siteDomain} password";
"intro": "We received a request to reset your password for your {siteDomain} account. Click the button below to choose a new password. For security reasons, this link will expire in 1 hour.";
"buttonLabel": "Reset Password";
"secondaryText": "If you didn't request this password reset, you can safely ignore this email. Your {siteDomain} account password will remain unchanged.";
"footerText": "This is an automated message from {siteDomain}. If you did not request this email, please ignore it or contact support if you have concerns.";
};
"TeamInvitation": {
"subject": "You've been invited to join a team on {siteDomain}";
"title": "You've been invited to join a team on {siteDomain}";
"greeting": "Hello,";
"intro": "{inviterName} has invited you to join the \"{teamName}\" team on {siteDomain}.";
"buttonLabel": "Accept Invitation";
"secondaryText": "This invitation was sent to {recipientEmail}. If you don't have an account yet, you'll be able to create one when you accept the invitation.";
"fallbackText": "If you didn't expect to receive an invitation to this team, you can safely ignore this email.";
};
};
"Server": {
"mailOutbound": {
"invalid": "Invalid email request";
"conflict": "This request key was already used for different content";
"retired": "The original request has expired";
"unavailable": "Email service is unavailable";
"notFound": "Email not found";
"expired": "This request has expired";
};
};
}

export type StaticMetadataNamespace = "Client.Auth.SignUp.meta"
  | "Client.Auth.VerifyEmail.meta"
  | "Client.Docs.meta"
  | "Client.Fieldnotes";
