import "server-only";

import ms from "ms";

import { createBackgroundTouch } from "@xsaas/saas-server/runtime/utils/async/throttled-background-touch.ts";

export const USER_ACTIVITY_UPDATE_INTERVAL_MS = ms("5m");

export function createUserActivityTracker({ write }: { write(input: { userId: string; now: Date }): Promise<void> }): ReturnType<typeof createBackgroundTouch> {
  return createBackgroundTouch({ intervalMs: USER_ACTIVITY_UPDATE_INTERVAL_MS,
    write: ({ id, now }) => write({ userId: id, now }),
  });
}
