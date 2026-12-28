/** @aiPurpose Choose a workspace with optimistic feedback and reliable rollback after refusal. */
"use client"
import { clientDashboardTeamsMessages, clientDashboardWorkspaceMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useCallback, useRef, type ElementType } from "react"
import { OrganizationIcon as Building2 } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { ChooseIcon as ChevronsUpDown } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { AddIcon as Plus } from "@xsaas/ui/assets/families/icons/actions.ts";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@xsaas/ui/components/overlays/dropdown-menu.tsx"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@xsaas/ui/components/navigation/sidebar.tsx"
import { Link, usePathname, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx"
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts"
import { useAction } from "@xsaas/saas-client/runtime/action.ts"
import { updateSelectedTeamAction } from "@xsaas/app/generated/browser/workspaces.ts"
import { toast } from "sonner"
import { cn } from "@xsaas/ui/lib/utils.ts"
import { useMessages } from "@xsaas/i18n/client.ts"
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts"
import { isSharedWorkspaceCreationEnabled, selectWorkspace } from "@xsaas/saas-server/modules/workspaces/policy/index.ts"

/**
 * @aiPurpose Select a workspace while preserving historical shared access in personal mode.
 * @aiUsage Pass session workspaces and the server selection for consistent initial rendering.
 */
export function TeamSwitcher({
  teams,
  selectedTeamId: serverSelectedTeamId,
}: TeamSwitcherProps) {
  const t = useMessages(clientDashboardTeamsMessages)
  const tWorkspace = useMessages(clientDashboardWorkspaceMessages)
  const canCreateShared = isSharedWorkspaceCreationEnabled()
  const router = useRouter()
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  const session = useSessionStore()
  const selectedTeamId = session.selectedTeam() ?? serverSelectedTeamId
  const setSelectedTeam = session.setSelectedTeam
  const previousTeamId = useRef<string | undefined>(undefined)

  const { execute: updateSelectedTeam, isExecuting } = useAction(updateSelectedTeamAction, {
    onError: ({ error }) => {
      console.error("Failed to update selected team:", error);
      // Revert optimistic update
      setSelectedTeam(previousTeamId.current);
      toast.error(error.serverError?.message || t.toastUpdateSelectedTeamError());
    },
    // Wait for the KV write before navigation; an explicit workspace URL keeps its old tenant.
    onSuccess: () => {
      router.refresh()
      if (pathname.startsWith("/dashboard/teams/") && pathname !== "/dashboard/teams/create") {
        router.push(pathname.endsWith("/billing") ? "/dashboard/billing" : "/dashboard")
        return
      }
    },
  })

  const activeTeam = selectWorkspace({ teams, selectedTeamId })

  const LogoComponent = activeTeam?.logo || Building2

  const handleTeamChange = useCallback((team: typeof teams[0]) => {
    setOpenMobile(false)
    if (!canCreateShared) {
      router.push(team.kind === "personal" ? "/dashboard" : `/dashboard/teams/${team.slug}`)
      return
    }

    // Retain the pre-request selection across the optimistic store rerender for rollback.
    previousTeamId.current = selectedTeamId
    setSelectedTeam(team.id)

    // Call server action to persist
    // Error handling is done via the useAction onError callback
    updateSelectedTeam({ selectedTeam: team.id })
  }, [canCreateShared, router, selectedTeamId, setOpenMobile, setSelectedTeam, updateSelectedTeam])

  if (!canCreateShared && teams.every((team) => team.kind === "personal")) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <div className="flex items-center gap-2 px-2 py-3 text-sm font-semibold">
            <LogoComponent className="size-4 shrink-0" />
            <span className="truncate">{tWorkspace.personalName()}</span>
          </div>
        </SidebarMenuItem>
      </SidebarMenu>
    )
  }

  return (
    <WorkspaceSwitcherMenu
      teams={teams}
      activeTeam={activeTeam}
      canCreateShared={canCreateShared}
      isExecuting={isExecuting}
      onSelect={handleTeamChange}
    />
  )
}

function WorkspaceSwitcherMenu({ teams, activeTeam, canCreateShared, isExecuting, onSelect }: WorkspaceSwitcherMenuProps) {
  const t = useMessages(clientDashboardTeamsMessages)
  const tWorkspace = useMessages(clientDashboardWorkspaceMessages)
  const { isMobile, setOpenMobile } = useSidebar()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
              />
            }
          >
            <span className="sr-only">{tWorkspace.switchWorkspace()}</span>
            <WorkspaceIdentity team={activeTeam} />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-[var(--anchor-width)] min-w-56 rounded-lg"
            align="start"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {tWorkspace.switcherLabel()}
            </DropdownMenuLabel>
            {teams.length > 0 ? (
              teams.map((team, index) => (
                <DropdownMenuItem
                  key={team.id}
                  onClick={() => onSelect(team)}
                  className="gap-2 p-2"
                  disabled={isExecuting}
                >
                  <div className="flex size-6 items-center justify-center rounded-sm border">
                    <team.logo className="size-4 shrink-0" />
                  </div>
                  {team.kind === "personal" ? tWorkspace.personalName() : team.name}
                  <DropdownMenuShortcut>⌘{index + 1}</DropdownMenuShortcut>
                </DropdownMenuItem>
              ))
            ) : (
              <DropdownMenuItem disabled className="gap-2 p-2">
                <div className="flex size-6 items-center justify-center rounded-sm border">
                  <Building2 className="size-4 shrink-0" />
                </div>
                {t.switcherNoTeams()}
              </DropdownMenuItem>
            )}
            </DropdownMenuGroup>
            {canCreateShared && <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
            <DropdownMenuItem
              className="gap-2 p-2 cursor-pointer"
              render={
                <Link
                  href="/dashboard/teams/create"
                  prefetch={false}
                  onClick={() => setOpenMobile(false)}
                />
              }
            >
                <div className="flex size-6 items-center justify-center rounded-md border bg-background">
                  <Plus className="size-4" />
                </div>
                <div className="font-medium text-muted-foreground">{t.switcherAddTeam()}</div>
            </DropdownMenuItem>
            </DropdownMenuGroup>
            </>}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}


function WorkspaceIdentity({ team }: { team?: SwitcherWorkspace }) {
  const t = useMessages(clientDashboardTeamsMessages)
  const tWorkspace = useMessages(clientDashboardWorkspaceMessages)
  const workspace: Pick<SwitcherWorkspace, "name" | "role" | "logo" | "kind"> = team ?? {
    name: tWorkspace.personalName(),
    role: "",
    logo: Building2,
  }
  const activeName = workspace.kind === "personal" ? tWorkspace.personalName() : workspace.name
  const LogoComponent = workspace.logo

  return (
    <>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <LogoComponent className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">
                  {activeName || tWorkspace.personalName()}
                </span>
                <span className={cn("truncate text-xs", workspace.role && "capitalize")}>
                  {workspace.kind === "personal" ? tWorkspace.personalRole() : workspace.role || t.memberRole()}
                </span>
              </div>
              <ChevronsUpDown className="ml-auto" />
    </>
  )
}

interface SwitcherWorkspace {
  id: string
  name: string
  slug: string
  kind?: WorkspaceKind
  logo: ElementType
  role: string
}

interface TeamSwitcherProps {
  teams: SwitcherWorkspace[]
  selectedTeamId?: string
}

interface WorkspaceSwitcherMenuProps {
  teams: SwitcherWorkspace[]
  activeTeam?: SwitcherWorkspace
  canCreateShared: boolean
  isExecuting: boolean
  onSelect: (team: SwitcherWorkspace) => void
}
