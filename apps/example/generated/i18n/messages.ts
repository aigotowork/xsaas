/** @aiPurpose Generated message contracts; regenerate with node scripts/i18n/generate.mjs. */
import type { MessageCall, MessageModule, MessageObject, MessageRaw } from "@xsaas/i18n/message-functions.ts";
import type { MessageCatalog } from "./catalog.d.ts";

export interface BlogListPagemetaMessages extends MessageObject<MessageCatalog["Blog"]["ListPagemeta"]> {
  readonly "title": MessageCall<"Articles">;
  readonly "titleWithPage": MessageCall<"Articles — page {page}">;
  readonly "description": MessageCall<"Published articles.">;
}

export interface BlogTagsmetaMessages extends MessageObject<MessageCatalog["Blog"]["Tagsmeta"]> {
  readonly "title": MessageCall<"Topics">;
  readonly "description": MessageCall<"Article topics.">;
}

export interface BlogAuthorsmetaMessages extends MessageObject<MessageCatalog["Blog"]["Authorsmeta"]> {
  readonly "title": MessageCall<"Authors">;
  readonly "description": MessageCall<"Article authors.">;
}

export interface BlogTagDetailmetaMessages extends MessageObject<MessageCatalog["Blog"]["TagDetailmeta"]> {
  readonly "title": MessageCall<"{name}">;
  readonly "description": MessageCall<"Articles about {name}.">;
}

export interface BlogAuthorDetailmetaMessages extends MessageObject<MessageCatalog["Blog"]["AuthorDetailmeta"]> {
  readonly "title": MessageCall<"{name}">;
  readonly "description": MessageCall<"Articles by {name}.">;
}

export interface BlogMessages extends MessageObject<MessageCatalog["Blog"]> {
  readonly "ListPagemeta": BlogListPagemetaMessages;
  readonly "Tagsmeta": BlogTagsmetaMessages;
  readonly "Authorsmeta": BlogAuthorsmetaMessages;
  readonly "TagDetailmeta": BlogTagDetailmetaMessages;
  readonly "AuthorDetailmeta": BlogAuthorDetailmetaMessages;
}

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

export interface ClientAuthSignInMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["SignIn"]> {
  readonly "errorInvalidCredentials": MessageCall<"The email or password is incorrect.">;
  readonly "errorEmailNotVerified": MessageCall<"Verify your email before signing in.">;
  readonly "errorAccountSuspended": MessageCall<"This account is suspended. Contact support.">;
}

export interface ClientAuthMessages extends MessageObject<MessageCatalog["Client"]["Auth"]> {
  readonly "SignIn": ClientAuthSignInMessages;
}

export interface ClientDashboardTeamsMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Teams"]> {
  readonly "errorTeamNotFoundOrNotMember": MessageCall<"This workspace is unavailable to your account.">;
  readonly "errorUpdateSelectedTeam": MessageCall<"The workspace selection could not be saved.">;
  readonly "errorNoAccountEmail": MessageCall<"This account needs an email address to continue.">;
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

export interface ClientExamplemetaMessages extends MessageObject<MessageCatalog["Client"]["Example"]["meta"]> {
  readonly "title": MessageCall<"Lumen Library">;
  readonly "description": MessageCall<"Published field guides from Lumen.">;
}

export interface ClientExampleMessages extends MessageObject<MessageCatalog["Client"]["Example"]> {
  readonly "meta": ClientExamplemetaMessages;
  readonly "library": MessageCall<"Library">;
  readonly "preview": MessageCall<"Publication preview">;
  readonly "home": MessageCall<"Home">;
  readonly "refresh": MessageCall<"Refresh">;
  readonly "loading": MessageCall<"Loading articles…">;
  readonly "unavailable": MessageCall<"Articles are unavailable. Try Refresh.">;
  readonly "empty": MessageCall<"No published articles.">;
  readonly "updated": MessageCall<"Updated">;
  readonly "leavePending": MessageCall<"Leave these notes? Unsaved changes will be discarded, and an unconfirmed request may still be committed.">;
  readonly "workspaceLibrary": MessageCall<"Workspace library">;
  readonly "workspace": MessageCall<"Workspace">;
  readonly "chooseWorkspace": MessageCall<"Choose a workspace">;
  readonly "openWorkspace": MessageCall<"Open workspace">;
  readonly "workspaceId": MessageCall<"Workspace ID">;
  readonly "entriesEmpty": MessageCall<"No saved articles in this workspace.">;
  readonly "addEntry": MessageCall<"Save an article">;
  readonly "article": MessageCall<"Article">;
  readonly "chooseArticle": MessageCall<"Choose an article">;
  readonly "note": MessageCall<"Notes">;
  readonly "save": MessageCall<"Save">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "edit": MessageCall<"Edit notes">;
  readonly "delete": MessageCall<"Delete">;
  readonly "confirmDelete": MessageCall<"Delete this saved article and its notes?">;
  readonly "nextPage": MessageCall<"Next page">;
  readonly "firstPage": MessageCall<"First page">;
  readonly "back": MessageCall<"Back to library">;
  readonly "saved": MessageCall<"Saved">;
  readonly "deleted": MessageCall<"Deleted">;
  readonly "staffLibrary": MessageCall<"Workspace libraries">;
  readonly "signIn": MessageCall<"Sign in">;
  readonly "signOut": MessageCall<"Sign out">;
  readonly "email": MessageCall<"Email">;
  readonly "password": MessageCall<"Password">;
  readonly "signingIn": MessageCall<"Signing in…">;
  readonly "referenceUnavailable": MessageCall<"This article is currently unavailable. Your saved notes remain.">;
  readonly "referenceUnresolved": MessageCall<"Article information is temporarily unavailable. Your saved notes remain.">;
  readonly "revision": MessageCall<"Revision {revision, number}">;
  readonly "duplicateEntry": MessageCall<"This article is already saved in this workspace.">;
  readonly "revisionConflict": MessageCall<"This entry changed. Check the current entry before saving or deleting again.">;
  readonly "entryNotFound": MessageCall<"This saved article is unavailable in this workspace.">;
  readonly "contentUnavailable": MessageCall<"Article information is temporarily unavailable. Your saved notes have not been removed.">;
  readonly "identityUnavailable": MessageCall<"Sign-in is temporarily unavailable.">;
  readonly "mutationUnknown": MessageCall<"The result could not be confirmed. Check the current entry before submitting another change.">;
  readonly "checkCurrent": MessageCall<"Check current entry">;
  readonly "reloadEntry": MessageCall<"Use current entry">;
  readonly "discardChanges": MessageCall<"Discard unsaved notes?">;
  readonly "working": MessageCall<"Saving…">;
  readonly "failed": MessageCall<"The request failed. Try again.">;
  readonly "loadingEntries": MessageCall<"Loading saved articles…">;
  readonly "currentNotes": MessageCall<"Current saved notes">;
  readonly "notObserved": MessageCall<"No entry was found at this read. This does not confirm that the earlier request was never committed.">;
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
  readonly "Example": ClientExampleMessages;
  readonly "Settings": ClientSettingsMessages;
  readonly "Sidebar": ClientSidebarMessages;
  readonly "ThemeSwitch": ClientThemeSwitchMessages;
  readonly "Validation": ClientValidationMessages;
}

export const blogListPagemetaMessages: MessageModule<BlogListPagemetaMessages, "Blog.ListPagemeta"> = { namespace: "Blog.ListPagemeta" };
export const blogTagsmetaMessages: MessageModule<BlogTagsmetaMessages, "Blog.Tagsmeta"> = { namespace: "Blog.Tagsmeta" };
export const blogAuthorsmetaMessages: MessageModule<BlogAuthorsmetaMessages, "Blog.Authorsmeta"> = { namespace: "Blog.Authorsmeta" };
export const blogTagDetailmetaMessages: MessageModule<BlogTagDetailmetaMessages, "Blog.TagDetailmeta"> = { namespace: "Blog.TagDetailmeta" };
export const blogAuthorDetailmetaMessages: MessageModule<BlogAuthorDetailmetaMessages, "Blog.AuthorDetailmeta"> = { namespace: "Blog.AuthorDetailmeta" };
export const blogMessages: MessageModule<BlogMessages, "Blog"> = { namespace: "Blog" };
export const clientAdminBillingMessages: MessageModule<ClientAdminBillingMessages, "Client.Admin.Billing"> = { namespace: "Client.Admin.Billing" };
export const clientAdminShellMessages: MessageModule<ClientAdminShellMessages, "Client.Admin.Shell"> = { namespace: "Client.Admin.Shell" };
export const clientAdminMessages: MessageModule<ClientAdminMessages, "Client.Admin"> = { namespace: "Client.Admin" };
export const clientAuthSignInMessages: MessageModule<ClientAuthSignInMessages, "Client.Auth.SignIn"> = { namespace: "Client.Auth.SignIn" };
export const clientAuthMessages: MessageModule<ClientAuthMessages, "Client.Auth"> = { namespace: "Client.Auth" };
export const clientDashboardTeamsMessages: MessageModule<ClientDashboardTeamsMessages, "Client.Dashboard.Teams"> = { namespace: "Client.Dashboard.Teams" };
export const clientDashboardMessages: MessageModule<ClientDashboardMessages, "Client.Dashboard"> = { namespace: "Client.Dashboard" };
export const clientDocsmetaMessages: MessageModule<ClientDocsmetaMessages, "Client.Docs.meta"> = { namespace: "Client.Docs.meta" };
export const clientDocsMessages: MessageModule<ClientDocsMessages, "Client.Docs"> = { namespace: "Client.Docs" };
export const clientErrorsMessages: MessageModule<ClientErrorsMessages, "Client.Errors"> = { namespace: "Client.Errors" };
export const clientExamplemetaMessages: MessageModule<ClientExamplemetaMessages, "Client.Example.meta"> = { namespace: "Client.Example.meta" };
export const clientExampleMessages: MessageModule<ClientExampleMessages, "Client.Example"> = { namespace: "Client.Example" };
export const clientSettingsNavMessages: MessageModule<ClientSettingsNavMessages, "Client.Settings.Nav"> = { namespace: "Client.Settings.Nav" };
export const clientSettingsMessages: MessageModule<ClientSettingsMessages, "Client.Settings"> = { namespace: "Client.Settings" };
export const clientSidebaruserMessages: MessageModule<ClientSidebaruserMessages, "Client.Sidebar.user"> = { namespace: "Client.Sidebar.user" };
export const clientSidebarMessages: MessageModule<ClientSidebarMessages, "Client.Sidebar"> = { namespace: "Client.Sidebar" };
export const clientThemeSwitchMessages: MessageModule<ClientThemeSwitchMessages, "Client.ThemeSwitch"> = { namespace: "Client.ThemeSwitch" };
export const clientValidationMessages: MessageModule<ClientValidationMessages, "Client.Validation"> = { namespace: "Client.Validation" };
export const clientMessages: MessageModule<ClientMessages, "Client"> = { namespace: "Client" };
