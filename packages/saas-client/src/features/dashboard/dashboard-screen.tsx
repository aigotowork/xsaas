"use client";

import { clientDashboardWorkspaceMessages, clientSidebarnavMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { SETTINGS_API_MCP_PATH } from "@xsaas/app/config/constants.ts";
import { isSharedWorkspaceCreationEnabled, selectWorkspace } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { PageHeader } from "./components/page-header";
import { Link } from "../../runtime/navigation";
import { useSessionStore } from "../../runtime/state/session";
import { usePublicConfigStore } from "../../runtime/state/public-config";

/** @aiPurpose Show the real selected workspace and its available account actions.
 * @aiUsage Use at /dashboard after HTTP session admission. */
export function DashboardScreen() {
  const session = useSessionStore((state) => state.session);
  const billingEnabled = usePublicConfigStore((state) => state.publicConfig?.isBillingEnabled ?? false);
  const t = useMessages(clientDashboardWorkspaceMessages);
  const tNav = useMessages(clientSidebarnavMessages);
  const workspace = selectWorkspace({ teams: session?.teams ?? [], selectedTeamId: session?.selectedTeam });
  const isPersonal = !workspace || workspace.kind === "personal";
  const showTeams = isSharedWorkspaceCreationEnabled() || session?.teams?.some((team) => team.kind !== "personal");
  return <>
    <PageHeader items={[{ href: "/dashboard", label: tNav.dashboard() }]} />
    <div className="container mx-auto px-5 py-8"><Card>
      <CardHeader><CardTitle><h1>{isPersonal ? t.personalName() : workspace.name}</h1></CardTitle><CardDescription>{isPersonal ? t.personalDescription() : t.sharedDescription()}</CardDescription></CardHeader>
      <CardFooter className="flex flex-wrap gap-3">
        {billingEnabled && <Link href="/dashboard/billing" className={buttonVariants()}>{tNav.billing()}</Link>}
        <Link href={SETTINGS_API_MCP_PATH} className={buttonVariants({ variant: "outline" })}>{tNav.apiMcp()}</Link>
        {showTeams && <Link href="/dashboard/teams" className={buttonVariants({ variant: "outline" })}>{tNav.teams()}</Link>}
      </CardFooter>
    </Card></div>
  </>;
}
