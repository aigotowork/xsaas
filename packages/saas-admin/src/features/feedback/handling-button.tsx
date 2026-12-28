/** @aiPurpose Apply an explicit revision-checked feedback handling decision. */
"use client";
import { clientAdminFeedbackInboxMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { App, Button } from "antd";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { FeedbackDetail } from "@xsaas/saas-server/modules/feedback/index.ts";
import { adminSetFeedbackHandlingAction } from "@xsaas/app/generated/browser/feedback-handling.ts";

/** @aiPurpose Handle or reopen feedback without contacting its author. @aiUsage Pass the latest server revision; refresh after success or conflict. */
export function FeedbackHandlingButton({ feedback }: { feedback: Pick<FeedbackDetail, "id" | "state" | "revision"> }) {
  const t = useMessages(clientAdminFeedbackInboxMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const action = useAction(adminSetFeedbackHandlingAction, {
    onSuccess: () => { void message.success(t.saved()); router.refresh(); },
    onError: ({ error }) => { void message.error(error.serverError?.message); router.refresh(); },
  });
  return <Button type="primary" loading={action.isPending} onClick={() => action.execute({ params: { feedbackId: feedback.id }, body: { expectedRevision: feedback.revision, state: feedback.state === "new" ? "handled" : "new" } })}>{feedback.state === "new" ? t.markHandled() : t.reopen()}</Button>;
}
