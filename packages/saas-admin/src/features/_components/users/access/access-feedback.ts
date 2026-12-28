/** @aiPurpose Select truthful retained feedback for account access decisions. */
import type { BanUserResult, UnbanUserResult } from "@xsaas/saas-server/modules/account/administration/index.ts";

/** @aiPurpose Retain the outcome after a ban or unban dialog closes. @aiUsage Pass to the stable UserAccessActions boundary. */
export interface AccessFeedback {
  type: "success" | "warning";
  text: string;
  description?: string;
}

/** @aiPurpose Select truthful access feedback from committed results, including partial failure. @aiUsage Both dialogs use this selector before presenting or retaining their result. */
export function selectAccessFeedback(input:
  | { action: "ban"; result: BanUserResult }
  | { action: "unban"; result: UnbanUserResult }
) {
  const { result } = input;
  const type: "success" | "warning" = result.noticeOutcome === "queue-failed" ||
    (input.action === "ban" && input.result.subscriptionCancellationFailedCount > 0) ? "warning" : "success";
  const alreadyApplied = input.action === "ban" ? input.result.alreadyBanned : input.result.wasNotBanned;
  if (alreadyApplied) {
    return { type, noticeKey: input.action === "ban" ? "accessAlreadyBanned" : "accessAlreadyUnbanned" } as const;
  }
  const notices = {
    "queue-failed": { ban: "banQueueFailed", unban: "unbanQueueFailed" },
    queued: { ban: "banQueued", unban: "unbanQueued" },
    "no-email-address": { ban: "accessBanNoAddress", unban: "accessUnbanNoAddress" },
    "not-requested": { ban: "banSilent", unban: "unbanSilent" },
  } as const;
  return { type, noticeKey: notices[result.noticeOutcome][input.action] } as const;
}
