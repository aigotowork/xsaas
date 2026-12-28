"use client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";
/** @aiPurpose Stream the single account credential read into its independent access blocks. */
import { Space } from "antd";

import { UserApiKeys } from "./user-api-keys";
import { UserConnectedApps } from "./user-connected-apps";
import { UserTeams } from "./user-teams";

// Keep the KV-backed credential read behind its own boundary so account facts render first.
/** @aiPurpose Compose credentials and workspace relationships from one guarded account read. @aiUsage Stream under a local Suspense boundary using the route user ID. */
export function UserCredentialsSection({ userId }: { userId: string }) {
  const { connectedApps, apiKeys, teams } = useAdminRead({ key: ["user-credentials", userId], read: (signal) => browserActionClient.getAdminUserCredentials({ userId }, { signal }) });

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      <UserConnectedApps userId={userId} apps={connectedApps} />
      <UserApiKeys userId={userId} apiKeys={apiKeys} />
      <UserTeams userId={userId} teams={teams} />
    </Space>
  );
}
