"use client";

import type { ReactNode } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { AdminShellProvider } from "@xsaas/saas-admin/composition/shell.tsx";

export function ExampleAdminShell({ children }: { children: ReactNode }) {
  const t = useMessages(clientExampleMessages);
  return <AdminShellProvider value={{ accountLinks: [{ key: "library", href: "/dashboard/reading-list", label: t.workspaceLibrary() }] }}>{children}</AdminShellProvider>;
}
