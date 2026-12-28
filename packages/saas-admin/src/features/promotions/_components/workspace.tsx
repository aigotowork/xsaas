/** @aiPurpose Keep Promotion operations grouped by their durable subject within the existing admin frame. */
"use client";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { AntdTabs } from "@xsaas/ui/components/navigation/antd-tabs.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { PromotionCampaign, PromotionPage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { CampaignTable } from "./campaign-table";
import { StripeResources } from "./stripe-resources";
import { RewardRecovery } from "./reward-recovery";
import { PromotionCodes } from "./promotion-codes";

/** @aiPurpose Compose campaign, code, provider and recovery tasks with local disclosure. @aiUsage Server route supplies an authorized initial campaign page; inactive tabs retain drafts. */
export function PromotionWorkspace({ campaigns, staffUserId }: { campaigns: PromotionPage<PromotionCampaign>; staffUserId: string }) {
  const t = useMessages(clientPromotionAdminMessages);
  return <AntdTabs tabListLabel={t.title()} ref={(tabs) => {
    // SSR markup is not ready until the actual Tabs DOM commits on the client.
    tabs?.nativeElement?.setAttribute("data-promotion-ready", "true");
  }} items={[
    { key: "campaigns", label: t.campaigns(), children: <CampaignTable initial={campaigns} /> },
    { key: "codes", label: t.codes(), children: <PromotionCodes key={staffUserId} staffUserId={staffUserId} /> },
    { key: "stripe", label: t.stripe(), children: <StripeResources /> },
    { key: "rewards", label: t.rewards(), children: <RewardRecovery /> },
  ]} />;
}
