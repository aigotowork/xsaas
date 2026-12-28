"use client"
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { NavMain } from "@xsaas/saas-client/features/shell/nav-main.tsx"
import { NavUser } from "@xsaas/saas-client/features/shell/nav-user.tsx"
import { TeamSwitcher } from "@xsaas/saas-client/features/shell/team-switcher.tsx"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@xsaas/ui/components/navigation/sidebar.tsx"
import {
  getAppSidebarData,
} from "@xsaas/saas-client/features/shell/app-sidebar-data.ts"
import { useMessages } from "@xsaas/i18n/client.ts"
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts"
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts"

interface AppSidebarProps extends Omit<React.ComponentProps<typeof Sidebar>, "closeLabel"> {
  serverSession?: SessionValidationResult;
  billingEnabled?: boolean;
}

/** @aiPurpose Compose the product workspace navigation from its real session projection.
 * @aiUsage Render inside SidebarProvider; serverSession is used only before the first client session revision. */
export function AppSidebar({
  serverSession,
  billingEnabled,
  ...props
}: AppSidebarProps) {
  const tCommon = useMessages(clientCommonMessages);
  const clientSession = useSessionStore((store) => store.session);
  const revision = useSessionStore((store) => store.sessionRevision);
  const session = revision === 0 ? serverSession ?? clientSession : clientSession;
  const data = getAppSidebarData({ session, billingEnabled });

  return (
    <Sidebar closeLabel={tCommon.close()} collapsible="icon" {...props}>
      {data?.teams?.length > 0 && (
        <SidebarHeader>
          <TeamSwitcher teams={data.teams} selectedTeamId={session?.selectedTeam} />
        </SidebarHeader>
      )}

      <SidebarContent>
        <NavMain items={data.navMain} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser session={session} billingEnabled={billingEnabled} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
