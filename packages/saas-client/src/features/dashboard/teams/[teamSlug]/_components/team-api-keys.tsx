"use client";

import { getTeamApiKeysAction } from "@xsaas/app/generated/browser/workspaces.ts";
import { ApiKeysManager } from "@xsaas/saas-client/features/api-access/api-keys/api-keys-manager.tsx";
import { useHttpRead, type HttpReadState } from "../../../../../runtime/use-http-read";
import { HttpResource } from "../../../../../runtime/product-session";

/** @aiPurpose Read team credential metadata through its live authorized HTTP projection.
 * @aiUsage Render for a team credential manager; feature flags and failures come from the server. */
export function TeamApiKeys({ teamId, teamName }: { teamId: string; teamName?: string }) {
  const state = useHttpRead({ key: `team-keys:${teamId}`, workspaceId: teamId, read: (options) => getTeamApiKeysAction({ teamId }, options) });
  return <TeamApiKeysView state={state} teamId={teamId} teamName={teamName} />;
}

/** @aiPurpose Present credential metadata, feature admission and recoverable read state.
 * @aiUsage Supply the authorized HTTP snapshot; stories can exercise the same surface through explicit state. */
export function TeamApiKeysView({ state, teamId, teamName }: { state: HttpReadState<NonNullable<Awaited<ReturnType<typeof getTeamApiKeysAction>>["data"]>>; teamId: string; teamName?: string }) {
  return <div className="col-span-3 rounded-lg border bg-card p-6">
    <HttpResource state={state}>{(data) => <ApiKeysManager {...data} teamId={teamId} teamName={teamName} />}</HttpResource>
  </div>;
}
