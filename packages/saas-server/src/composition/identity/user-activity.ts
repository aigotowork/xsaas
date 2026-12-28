import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createUserActivityRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { createUserActivityTracker } from "@xsaas/saas-server/runtime/utils/user-activity.ts";

const activity = createUserActivityTracker({
  write: (input) => createUserActivityRepo({ db: getDB() }).touch(input),
});
export function touchUserLastActiveAt(userId: string): void {
  activity.touch(userId);
}
export function resetUserActivityThrottleForTests(): void {
  activity.resetForTests();
}
