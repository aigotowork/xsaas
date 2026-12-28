/** @aiPurpose Preserve access outcomes while server refresh replaces the available action. */
"use client";

import { Alert, Flex } from "antd";
import { useState, type ReactNode } from "react";

import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AccessFeedback } from "./access-feedback";
import { BanUserDialog } from "./ban-user-dialog";
import { UnbanUserDialog } from "./unban-user-dialog";

/** @aiPurpose Keep access results mounted across the ban/unban transition and server refresh. @aiUsage Pass the authoritative impact and status from UserBanSection. */
export function UserAccessActions({ userId, email, isBanned, cancelledSubscriptionCount, impactSummary }: {
  userId: string;
  email: string | null;
  isBanned: boolean;
  cancelledSubscriptionCount: number;
  impactSummary: ReactNode;
}) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<AccessFeedback | null>(null);

  function completed(result: AccessFeedback) {
    setFeedback(result);
    router.refresh();
  }

  return (
    <Flex vertical gap="middle">
      {feedback ? <Alert type={feedback.type} showIcon message={feedback.text} description={feedback.description} /> : null}
      <div>
        {isBanned ? (
          <UnbanUserDialog userId={userId} email={email} cancelledSubscriptionCount={cancelledSubscriptionCount} onCompleted={completed} />
        ) : (
          <BanUserDialog userId={userId} email={email} impactSummary={impactSummary} onCompleted={completed} />
        )}
      </div>
    </Flex>
  );
}

