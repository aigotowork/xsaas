"use client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";
/** @aiPurpose Stream independently fallible native session and diagnostic reads. */
import { Space } from "antd";
import { UserBrowserSessions } from "./user-browser-sessions";
import { UserIdentityEvidence } from "./user-identity-evidence";

/** @aiPurpose Preserve session administration when diagnostics are unavailable, and vice versa. @aiUsage Place under local Suspense after the guarded user-detail read. */
export function UserIdentitySection({ userId }: { userId: string; email: string | null }) {
  const [sessions, diagnostics] = useAdminRead({ key: ["user-identity", userId], read: (signal) => Promise.allSettled([
    browserActionClient.listAdminUserSessions({ userId, page: 1 }, { signal }), browserActionClient.getAdminUserIdentityDiagnostics({ userId }, { signal }),
  ]) });
  for (const result of [sessions, diagnostics]) {
    if (result.status === "rejected") {
      rethrowAdminAdmission(result.reason);
    }
  }
  return <Space direction="vertical" size="middle" className="w-full">
    <UserBrowserSessions userId={userId} initialPage={sessions.status === "fulfilled" ? sessions.value : null} />
    <UserIdentityEvidence diagnostics={diagnostics.status === "fulfilled" ? diagnostics.value : null} />
  </Space>;
}
