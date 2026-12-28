"use client";
import { clientPublicSitePricingMessages } from "@xsaas/app/generated/i18n/messages.ts";


import type { ReactNode } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@xsaas/ui/components/navigation/tabs.tsx";

/** Keep the cadence interaction small while the server owns offer content and checkout decisions. */
export function PricingPeriods({ periods }: { periods: PricingPeriod[] }) {
  const t = useMessages(clientPublicSitePricingMessages);
  if (periods.length === 0) {
    return null;
  }
  if (periods.length === 1) {
    return periods[0].content;
  }
  return (
    <Tabs defaultValue={periods[0].value} className="flex min-w-0 flex-col gap-8">
      <TabsList aria-label={t.billingPeriod()} className="self-start">
        {periods.map(({ value }) => (
          <TabsTrigger key={value} value={value} className="motion-reduce:transition-none">{t.format(value)}</TabsTrigger>
        ))}
      </TabsList>
      {periods.map(({ value, content }) => (
        <TabsContent key={value} value={value} className="min-w-0">
          {content}
        </TabsContent>
      ))}
    </Tabs>
  );
}

interface PricingPeriod {
  value: "month" | "year";
  content: ReactNode;
}
