import "server-only";
import { projectAnalyticsSummary } from "@xsaas/app/config/public.ts";
import type { AnalyticsStatus } from "./contracts";
import type { AnalyticsDependencies } from "./ports";
import { ANALYTICS_DELIVERY_STATES, type AnalyticsDeliveryState } from "../model/index";

export function createAnalyticsStatus(dependencies: Pick<AnalyticsDependencies, "config" | "repo" | "now">): AnalyticsStatus {
  return {
    async get() {
      const configuration = projectAnalyticsSummary({ config: { analytics: dependencies.config() } });
      const counts: Record<AnalyticsDeliveryState, number> = { pending: 0, retry: 0, accepted: 0, unknown: 0, skipped: 0, expired: 0 };
      try {
        const grouped = await dependencies.repo.outbox.countStates(dependencies.now());
        for (const row of grouped) {
          if (row.state && ANALYTICS_DELIVERY_STATES.includes(row.state)) {
            counts[row.state] = row.total;
          }
        }
        return { configuration, delivery: { available: true, counts } };
      } catch {
        return { configuration, delivery: { available: false } };
      }
    },
  };
}
