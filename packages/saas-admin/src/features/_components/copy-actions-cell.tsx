/** @aiPurpose Expose copy commands through the themed administration feedback provider. */
"use client";
import { clientAdminShellMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Dropdown } from "antd";
import { MoreActionsIcon as MoreHorizontal } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useAdminCopy } from "@xsaas/saas-admin/features/_components/console/use-admin-copy.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Copy row identifiers without activating an object link. @aiUsage Supply localized labels and values already projected for the row. */
export function CopyActionsCell({ actions }: { actions: CopyAction[] }) {
  const { copy } = useAdminCopy();
  const t = useMessages(clientAdminShellMessages);
  return (
    <Dropdown menu={{ items: actions.map((action) => ({
      key: action.label,
      label: action.label,
      onClick: () => { void copy({ value: action.value }); },
    })) }} trigger={["click"]}>
      <Button type="text" aria-label={t.openMenu()} icon={<MoreHorizontal size={16} />} />
    </Dropdown>
  );
}

interface CopyAction {
  label: string;
  value: string;
}
