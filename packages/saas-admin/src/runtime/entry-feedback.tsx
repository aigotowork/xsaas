"use client";

import { Alert, Button, Space } from "antd";
import { clientAdminShellMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

/** Shared entry feedback uses shell copy without installing CMS or a feature catalog. */
export function AdminEntryFeedback({ missing = false, retry, destination }: {
  missing?: boolean;
  retry?: { pending?: boolean; run(): void };
  destination?: string;
}) {
  const t = useMessages(clientAdminShellMessages);
  return <Alert type="error" showIcon message={missing ? t.entryNotFound() : t.entryLoadError()} action={<Space>
    {retry && <Button loading={retry.pending} onClick={retry.run}>{t.retry()}</Button>}
    {destination && <Link href={destination}>{t.cancel()}</Link>}
  </Space>} />;
}
