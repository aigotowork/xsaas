/** @aiPurpose Generated message contracts; regenerate with node scripts/i18n/generate.mjs. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";

export const RESOURCE_NAMESPACES = [
  "Blog",
  "Client.Admin.Billing",
  "Client.Admin.Shell",
  "Client.Auth.SignIn",
  "Client.Dashboard.Teams",
  "Client.Docs.meta",
  "Client.Errors",
  "Client.Example",
  "Client.Settings.Nav",
  "Client.Sidebar",
  "Client.ThemeSwitch",
  "Client.Validation"
] as const;

export const RESOURCE_LOADERS = {
  "en": {
    "Blog": async () => (await import("../../messages/en/blog.json")).default,
    "Client.Admin.Billing": async () => (await import("../../messages/en/client/admin/billing.json")).default,
    "Client.Admin.Shell": async () => (await import("../../messages/en/client/admin/shell.json")).default,
    "Client.Auth.SignIn": async () => (await import("../../messages/en/client/auth/sign-in.json")).default,
    "Client.Dashboard.Teams": async () => (await import("../../messages/en/client/dashboard/teams.json")).default,
    "Client.Docs.meta": async () => (await import("../../messages/en/client/docs/meta.json")).default,
    "Client.Errors": async () => (await import("../../messages/en/client/errors.json")).default,
    "Client.Example": async () => (await import("../../messages/en/client/example.json")).default,
    "Client.Settings.Nav": async () => (await import("../../messages/en/client/settings/nav.json")).default,
    "Client.Sidebar": async () => (await import("../../messages/en/client/sidebar.json")).default,
    "Client.ThemeSwitch": async () => (await import("../../messages/en/client/theme-switch.json")).default,
    "Client.Validation": async () => (await import("../../messages/en/client/validation.json")).default,
  },
} satisfies Record<Locale, Record<(typeof RESOURCE_NAMESPACES)[number], () => Promise<MessageTree>>>;
