"use client";

import { Navigate, useLocation, useParams } from "react-router";
import { getWorkspaceBillingViewAction } from "@xsaas/app/generated/browser/workspaces.ts";
import { selectWorkspace } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { WorkspaceBilling } from "./workspace-billing";
import { useSessionStore } from "../../../runtime/state/session";
import { useHttpRead } from "../../../runtime/use-http-read";
import { HttpResource } from "../../../runtime/product-session";

/** @aiPurpose Resolve personal and historical shared billing URLs to the live workspace view.
 * @aiUsage Mount at /dashboard/billing and /dashboard/teams/:teamSlug/billing; payment query parameters survive redirects. */
export function BillingScreen() {
  const { teamSlug } = useParams();
  const location = useLocation();
  const session = useSessionStore((state) => state.session);
  const workspace = teamSlug ? session?.teams?.find((team) => team.slug === teamSlug)
    : selectWorkspace({ teams: session?.teams ?? [], selectedTeamId: session?.selectedTeam });
  if (!workspace) {
    return <Navigate to="/dashboard" replace />;
  }
  if (!teamSlug && workspace.kind !== "personal") {
    return <Navigate to={`/dashboard/teams/${workspace.slug}/billing${location.search}`} replace />;
  }
  return <BillingRead teamId={workspace.id} />;
}

function BillingRead({ teamId }: { teamId: string }) {
  const state = useHttpRead({ key: `billing:${teamId}`, workspaceId: teamId, read: (options) => getWorkspaceBillingViewAction({ teamId }, options) });
  return <HttpResource state={state}>{(data) => <WorkspaceBilling {...data} />}</HttpResource>;
}
