import type { ClientMessageScope } from "@xsaas/i18n/client-namespaces.ts";

export const CLIENT_MESSAGE_SCOPES = {
  root: { entryPaths: ["host/src/app/[locale]/layout.tsx"], namespaces: ["Fieldnotes", "Errors", "Validation"] },
  product: { entryPaths: ["client/src/app.tsx"], namespaces: ["Fieldnotes", "Errors", "Validation"] },
  admin: { entryPaths: ["admin/src/app.tsx"], namespaces: ["Fieldnotes", "Errors", "Validation", "Admin.Shell", "Sidebar.user", "ThemeSwitch", "Settings.Nav"] },
} as const satisfies Record<string, ClientMessageScope>;
