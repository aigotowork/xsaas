"use client";

import type { ReactNode } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminBillingCommerceConsoleMessages, clientAdminBillingConsoleCommonMessages, clientAdminCmsLabelsMessages, clientAdminCustomerApiKeysMessages, clientAdminSeoMessages, clientAdminShellMessages, clientPromotionAdminMessages, clientSidebaruserMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { NotificationIcon, BillingIcon, SettingsIcon } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { AdminShellProvider } from "@xsaas/saas-admin/composition/shell.tsx";
import { CmsWriteFeedback } from "@xsaas/saas-admin/features/cms/_components/zone-purge-warning.tsx";
import { ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";

/** Starter selects its original full label and account destination set. */
export function StarterAdminShell({ children }: { children: ReactNode }) {
  const shell = useMessages(clientAdminShellMessages);
  const keys = useMessages(clientAdminCustomerApiKeysMessages);
  const cms = useMessages(clientAdminCmsLabelsMessages);
  const billing = useMessages(clientAdminBillingConsoleCommonMessages);
  const commerce = useMessages(clientAdminBillingCommerceConsoleMessages);
  const promotion = useMessages(clientPromotionAdminMessages);
  const seo = useMessages(clientAdminSeoMessages);
  const account = useMessages(clientSidebaruserMessages);
  return <AdminShellProvider value={{
    navigationLabels: { shell, keys, cms, billing, commerce, promotion, seo },
    navigationAliases: [{ prefix: ADMIN_USERS_PATH, path: "/admin" }],
    accountLinks: [
      { key: "account", href: "/settings", label: account.account(), icon: <SettingsIcon size={16} /> },
      { key: "billing", href: "/dashboard/billing", label: account.billing(), icon: <BillingIcon size={16} /> },
      { key: "notifications", href: "/notifications", label: account.notifications(), icon: <NotificationIcon size={16} /> },
    ],
  }}><CmsWriteFeedback>{children}</CmsWriteFeedback></AdminShellProvider>;
}
