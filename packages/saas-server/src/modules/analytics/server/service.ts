import "server-only";
import type { AnalyticsService } from "./contracts";
import type { AnalyticsDependencies } from "./ports";
import { createAnalyticsContexts } from "./context";
import { createAnalyticsEvents } from "./producer";
import { createAnalyticsSender } from "./sender";
import { createAnalyticsRecovery } from "./maintenance";
import { createAnalyticsStatus } from "./status";

export function createAnalyticsService(dependencies: AnalyticsDependencies): AnalyticsService {
  const contexts = createAnalyticsContexts(dependencies);
  return {
    contexts,
    events: createAnalyticsEvents(dependencies),
    delivery: { deliver: createAnalyticsSender({ dependencies, contexts }), recover: createAnalyticsRecovery(dependencies) },
    status: createAnalyticsStatus(dependencies),
  };
}
