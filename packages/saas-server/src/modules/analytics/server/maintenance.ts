import "server-only";
import type { AnalyticsDelivery } from "./contracts";
import type { AnalyticsDependencies } from "./ports";
import { ANALYTICS_DELIVERY } from "../policy/index";

export function createAnalyticsRecovery(dependencies: AnalyticsDependencies): AnalyticsDelivery["recover"] {
  return async function recoverAnalyticsDelivery({ now = new Date(dependencies.now()), limit = ANALYTICS_DELIVERY.pageSize } = {}) {
    const timestamp = now.getTime();
    const pageSize = Number.isFinite(limit) ? Math.max(1, Math.min(ANALYTICS_DELIVERY.pageSize, Math.floor(limit))) : ANALYTICS_DELIVERY.pageSize;
    const due = await dependencies.repo.outbox.sweep({ now: timestamp, limit: pageSize, enabled: dependencies.config().serverEnabled });
    if (due.length > 0) {
      await dependencies.queue.enqueueBatch({ recordIds: due, runAt: timestamp });
      await dependencies.repo.outbox.markDispatched({ recordIds: due, now: timestamp });
    }
    return due.length;
  };
}
