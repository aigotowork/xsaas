/** @aiPurpose Keep real manual grant and adjustment forms within the selected customer context. */
"use client";
import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Collapse } from "antd";
import { NextIcon } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { cn } from "@xsaas/ui/lib/utils.ts";
import type { ReactNode } from "react";

/** @aiPurpose Open staff mutations only when requested. @aiUsage Exact customer detail supplies validated existing form blocks. */
export function AssetActions({ children }: { children: ReactNode }) {
  const t = useMessages(clientAdminBillingAssetsConsoleMessages);
  return <Collapse expandIcon={({ isActive }) => <NextIcon aria-hidden className={cn("size-3", isActive && "rotate-90")} />} items={[{ key: "actions", label: t.manualActions(), children }]} />;
}
