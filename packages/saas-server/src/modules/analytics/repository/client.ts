import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { AnalyticsRepo } from "./contracts";
import { createAnalyticsContextRepo } from "./contexts";
import { createAnalyticsOutboxRepo } from "./outbox";

export function createAnalyticsRepo({ db }: { db: ReturnType<typeof getDB> }): AnalyticsRepo {
  return { contexts: createAnalyticsContextRepo({ db }), outbox: createAnalyticsOutboxRepo({ db }) };
}
