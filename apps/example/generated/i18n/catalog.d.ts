/** @aiPurpose Generated message contracts; regenerate with node scripts/i18n/generate.mjs. */
export interface MessageCatalog {
"Blog": {
"ListPagemeta": {
"title": "Articles";
"titleWithPage": "Articles — page {page}";
"description": "Published articles.";
};
"Tagsmeta": {
"title": "Topics";
"description": "Article topics.";
};
"Authorsmeta": {
"title": "Authors";
"description": "Article authors.";
};
"TagDetailmeta": {
"title": "{name}";
"description": "Articles about {name}.";
};
"AuthorDetailmeta": {
"title": "{name}";
"description": "Articles by {name}.";
};
};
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
"SignIn": {
"errorInvalidCredentials": "The email or password is incorrect.";
"errorEmailNotVerified": "Verify your email before signing in.";
"errorAccountSuspended": "This account is suspended. Contact support.";
};
};
"Dashboard": {
"Teams": {
"errorTeamNotFoundOrNotMember": "This workspace is unavailable to your account.";
"errorUpdateSelectedTeam": "The workspace selection could not be saved.";
"errorNoAccountEmail": "This account needs an email address to continue.";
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
"Example": {
"meta": {
"title": "Lumen Library";
"description": "Published field guides from Lumen.";
};
"library": "Library";
"preview": "Publication preview";
"home": "Home";
"refresh": "Refresh";
"loading": "Loading articles…";
"unavailable": "Articles are unavailable. Try Refresh.";
"empty": "No published articles.";
"updated": "Updated";
"leavePending": "Leave these notes? Unsaved changes will be discarded, and an unconfirmed request may still be committed.";
"workspaceLibrary": "Workspace library";
"workspace": "Workspace";
"chooseWorkspace": "Choose a workspace";
"openWorkspace": "Open workspace";
"workspaceId": "Workspace ID";
"entriesEmpty": "No saved articles in this workspace.";
"addEntry": "Save an article";
"article": "Article";
"chooseArticle": "Choose an article";
"note": "Notes";
"save": "Save";
"cancel": "Cancel";
"edit": "Edit notes";
"delete": "Delete";
"confirmDelete": "Delete this saved article and its notes?";
"nextPage": "Next page";
"firstPage": "First page";
"back": "Back to library";
"saved": "Saved";
"deleted": "Deleted";
"staffLibrary": "Workspace libraries";
"signIn": "Sign in";
"signOut": "Sign out";
"email": "Email";
"password": "Password";
"signingIn": "Signing in…";
"referenceUnavailable": "This article is currently unavailable. Your saved notes remain.";
"referenceUnresolved": "Article information is temporarily unavailable. Your saved notes remain.";
"revision": "Revision {revision, number}";
"duplicateEntry": "This article is already saved in this workspace.";
"revisionConflict": "This entry changed. Check the current entry before saving or deleting again.";
"entryNotFound": "This saved article is unavailable in this workspace.";
"contentUnavailable": "Article information is temporarily unavailable. Your saved notes have not been removed.";
"identityUnavailable": "Sign-in is temporarily unavailable.";
"mutationUnknown": "The result could not be confirmed. Check the current entry before submitting another change.";
"checkCurrent": "Check current entry";
"reloadEntry": "Use current entry";
"discardChanges": "Discard unsaved notes?";
"working": "Saving…";
"failed": "The request failed. Try again.";
"loadingEntries": "Loading saved articles…";
"currentNotes": "Current saved notes";
"notObserved": "No entry was found at this read. This does not confirm that the earlier request was never committed.";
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
}

export type StaticMetadataNamespace = "Blog.ListPagemeta"
  | "Blog.Tagsmeta"
  | "Blog.Authorsmeta"
  | "Client.Docs.meta"
  | "Client.Example.meta";
