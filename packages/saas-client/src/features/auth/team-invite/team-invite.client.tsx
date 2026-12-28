"use client";
import { clientAuthTeamInviteMessages, clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useEffect, useRef, useState, type RefObject, type Dispatch, type SetStateAction } from "react";
import { useSearchParams } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { toast } from "sonner";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useFetchSession } from "@xsaas/saas-client/hooks/use-fetch-session.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import type { ActionServerError } from "@xsaas/saas-client/runtime/action.ts";
import { acceptTeamInviteAction } from "@xsaas/app/generated/browser/identity.ts";
import { teamInviteSchema } from "@xsaas/saas-server/modules/identity/schemas/team-membership.schema.ts";
import { Spinner } from "@xsaas/ui/components/feedback/spinner.tsx";
import { AuthStatusCard } from "@xsaas/saas-client/features/auth/_components/auth-status-card.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Resolve and accept a native team invitation from the URL token.
 * @aiUsage Mount at the invitation route with authentication messages and navigation providers.
 * @aiBehavior Accept once and await the mutation session before slug navigation; reconciliation failure never replays acceptance. */
export default function TeamInviteClientComponent() {
  const router = useRouter();
  const fetchSession = useFetchSession();
  const session = useSessionStore((state) => state.session);
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const hasCalledAcceptInvite = useRef(false);
  const active = useRef(true);
  const [sessionSync, setSessionSync] = useState<SessionSync>("idle");
  const t = useMessages(clientAuthTeamInviteMessages);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const { execute: handleAcceptInvite, isExecuting, result } = useAppAction({
    action: acceptTeamInviteAction,
    feedback: {
      loading: t.toastProcessing(),
      success: t.toastAcceptSuccess(),
      error: t.toastAcceptError(),
    },
    onSuccess: ({ data }) => reconcileAcceptedInvitation({ data, session, active, fetchSession, setSessionSync, push: router.push }),
  });

  useEffect(() => {
    if (token && !hasCalledAcceptInvite.current) {
      const result = teamInviteSchema.safeParse({ token });
      if (result.success) {
        hasCalledAcceptInvite.current = true;
        handleAcceptInvite(result.data);
      } else {
        toast.error(t.toastInvalidToken());
        router.push("/sign-in");
      }
    }
  }, [token]);

  return <TeamInviteStatus token={token} sessionSync={sessionSync} isExecuting={isExecuting} error={result.serverError} onDashboard={() => router.push("/dashboard")} />;
}

function TeamInviteStatus({ token, sessionSync, isExecuting, error, onDashboard }: {
  token: string | null;
  sessionSync: SessionSync;
  isExecuting: boolean;
  error: ActionServerError | undefined;
  onDashboard: () => void;
}) {
  const t = useMessages(clientAuthTeamInviteMessages);
  if (isExecuting || sessionSync === "pending") {
    return (
      <AuthStatusCard
        title={t.acceptingTitle()}
        description={t.acceptingDescription()}
        headerClassName="text-center"
        headerContent={<Spinner size="large" />}
      />
    );
  }

  if (error || sessionSync === "failed") {
    return <TeamInviteErrorCard error={error} onDashboard={onDashboard} />;
  }

  if (!token) {
    return (
      <AuthStatusCard
        title={t.invalidLinkTitle()}
        description={t.invalidLinkDescription()}
        actionLabel={t.goToDashboard()}
        onAction={onDashboard}
      />
    );
  }

  return null;
}

function TeamInviteErrorCard({ error, onDashboard }: { error: ActionServerError | undefined; onDashboard: () => void }) {
  const t = useMessages(clientAuthTeamInviteMessages);
  const tErrors = useMessages(clientErrorsMessages);
  return (
    <AuthStatusCard
      title={error ? t.errorTitle() : tErrors.pageErrorTitle()}
      description={error ? error.message || t.errorDescriptionFallback() : tErrors.unexpected()}
      actionLabel={t.goToDashboard()}
      onAction={onDashboard}
      contentClassName="flex flex-col gap-4"
    >
      {error && (
        <p className="text-sm text-muted-foreground">
          {error.code === "CONFLICT"
            ? t.errorAlreadyMember()
            : error.reason === "Client.Dashboard.Teams.errorJoinLimit"
            ? t.errorTeamLimitReached()
            : t.errorExpiredOrRevoked()}
        </p>
      )}
    </AuthStatusCard>
  );
}

async function reconcileAcceptedInvitation({ data, session, active, fetchSession, setSessionSync, push }: {
  data: Awaited<ReturnType<typeof acceptTeamInviteAction>>["data"];
  session: ReturnType<typeof useSessionStore.getState>["session"];
  active: RefObject<boolean>;
  fetchSession: ReturnType<typeof useFetchSession>;
  setSessionSync: Dispatch<SetStateAction<SessionSync>>;
  push: ReturnType<typeof useRouter>["push"];
}) {
  if (!active.current) {
    return;
  }
  const previous = useSessionStore.getState().session;
  if (session && (previous?.id !== session.id || previous.user.id !== session.user.id)) {
    setSessionSync("failed");
    return;
  }
  setSessionSync("pending");
  await fetchSession({ reason: "mutation" });
  if (!active.current) {
    return;
  }
  const refreshed = useSessionStore.getState().session;
  if (!refreshed || (previous && (refreshed.id !== previous.id || refreshed.user.id !== previous.user.id))) {
    setSessionSync("failed");
    return;
  }
  // Team detail routes are slug-based. Keep the database ID out of the URL.
  push(data?.teamSlug ? `/dashboard/teams/${encodeURIComponent(data.teamSlug)}` : "/dashboard");
}

type SessionSync = "idle" | "pending" | "failed";
