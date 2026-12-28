"use client";

import { Navigate } from "react-router";
import { clientDashboardTeamsMessages, clientDashboardWorkspaceMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { AddIcon as PlusIcon } from "@xsaas/ui/assets/families/icons/actions.ts";
import { TeamIcon as Users } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { PageHeader } from "../components/page-header";
import { PendingInvitations } from "./pending-invitations";
import { PageErrorState } from "../../feedback/page-error-state";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { useHttpRead } from "../../../runtime/use-http-read";
import { HttpResource } from "../../../runtime/product-session";
import { createBrowserHttpAction } from "../../../runtime/browser-http-client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { getPendingInvitationsForCurrentUserAction } from "@xsaas/app/generated/browser/workspaces.ts";

const readTeams = createBrowserHttpAction({ call: browserActionClient.listTeams });

/** @aiPurpose Read real shared teams and invitations with independent failure recovery.
 * @aiUsage Mount at /dashboard/teams inside the authenticated product router. */
export function TeamsScreen() {
  const state = useHttpRead({ key: "teams", workspaceId: null, read: (options) => readTeams({}, options) });
  const canCreateShared = isSharedWorkspaceCreationEnabled();
  const invitations = useHttpRead({ key: `invitations:${canCreateShared}`, workspaceId: null, read: (options) => canCreateShared ? getPendingInvitationsForCurrentUserAction(undefined, options) : Promise.resolve({ data: [] }) });
  return <HttpResource state={state}>{(teams) => <TeamsView teams={teams.filter((team) => team.kind !== "personal")} invitations={invitations} />}</HttpResource>;
}

function TeamsView({ teams, invitations }: {
  teams: NonNullable<Awaited<ReturnType<typeof readTeams>>["data"]>;
  invitations: ReturnType<typeof useHttpRead<NonNullable<NonNullable<Awaited<ReturnType<typeof getPendingInvitationsForCurrentUserAction>>>["data"]>>>;
}) {
  const t = useMessages(clientDashboardTeamsMessages);
  const tWorkspace = useMessages(clientDashboardWorkspaceMessages);
  const canCreateShared = isSharedWorkspaceCreationEnabled();
  const pendingInvitations = invitations.data ?? null;
  if (!canCreateShared && teams.length === 0) {
    return <Navigate to="/dashboard" replace />;
  }
  return (
    <>
      <PageHeader
        items={[
          {
            href: "/dashboard/teams",
            label: t.breadcrumb()
          }
        ]}
      />
      <div className="container mx-auto px-5 pb-12">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold">{t.title()}</h1>
            <p className="text-muted-foreground mt-2">{canCreateShared ? t.subtitle() : tWorkspace.historicalDescription()}</p>
          </div>
          {canCreateShared && <Link
            href={"/dashboard/teams/create"}
            className={buttonVariants()}
          >
              <PlusIcon className="h-4 w-4 mr-2" />
              {t.createTeam()}
          </Link>}
        </div>

        {canCreateShared && !invitations.isLoading && (pendingInvitations === null
          ? <div className="mb-8"><PageErrorState message={t.fetchInvitationsError()} /></div>
          : <PendingInvitations invitations={pendingInvitations} />)}

        {teams.length === 0 ? (
          <Card className="border-dashed border-2">
            <CardHeader>
              <CardTitle className="text-xl">{t.emptyTitle()}</CardTitle>
              <CardDescription>
                {t.emptyDescription()}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center py-8">
              <Users className="h-16 w-16 text-muted-foreground/50" />
            </CardContent>
            <CardFooter className="flex justify-center pb-8">
              <Link
                href={"/dashboard/teams/create"}
                className={buttonVariants()}
              >
                  <PlusIcon className="h-4 w-4 mr-2" />
                  {t.createFirstTeam()}
              </Link>
            </CardFooter>
          </Card>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {teams.map((team) => (
              <Link key={team.id} href={`/dashboard/teams/${team.slug}`}>
                <Card className="h-full transition-all hover:border-primary hover:shadow-md">
                  <CardHeader className="flex flex-row items-start gap-4">
                    {team.avatarUrl ? (
                      <div className="h-12 w-12 rounded-md overflow-hidden">
                        {/* oxlint-disable-next-line nextjs/no-img-element */}
                        <img
                          src={team.avatarUrl}
                          alt={t.logoAlt( { name: team.name })}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-md bg-muted">
                        <Users className="h-6 w-6" />
                      </div>
                    )}
                    <div className="space-y-1">
                      <CardTitle>{team.name}</CardTitle>
                      {team.role && (
                        <CardDescription>
                          {t.yourRole()} <span className="capitalize">{team.role.name}</span>
                        </CardDescription>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="line-clamp-2 text-muted-foreground">
                      {team.description || t.noDescription()}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ))}

            {canCreateShared && <Link href={"/dashboard/teams/create"}>
              <Card className="h-full border-dashed border-2 hover:border-primary transition-all">
                <CardHeader className="text-center pt-8">
                  <CardTitle className="text-xl">{t.createNewTeam()}</CardTitle>
                </CardHeader>
                <CardContent className="flex justify-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                    <PlusIcon className="h-8 w-8 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>
            </Link>}
          </div>
        )}
      </div>
    </>
  );
}
