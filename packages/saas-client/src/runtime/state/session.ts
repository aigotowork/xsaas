/** @aiPurpose Keep the browser session projection and invalidate reads across authoritative state changes. */
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import { create } from 'zustand'
import { combine } from 'zustand/middleware'
type AppSession = NonNullable<SessionValidationResult>;

// Team member type extracted from AppSession for type safety
type TeamMember = NonNullable<AppSession['teams']>[number];

interface SessionState {
  session: SessionValidationResult | null;
  /** Only acknowledged logout owns the public document exit; anonymous updates retain it. */
  sessionExit: "sign-out" | null;
  isLoading: boolean;
  lastFetched: Date | null;
  hasHydratedSessionFromServer: boolean;
  sessionRevision: number;
}

interface SessionActions {
  setSession: (session: SessionValidationResult | null) => void;
  hydrateSessionFromServer: (session: SessionValidationResult) => void;
  clearSession: (options?: { reason?: "sign-out" }) => void;
  refetchSession: () => void;
  setSelectedTeam: (teamId: string | undefined) => void;

  // Team related selectors
  teams: () => AppSession['teams'] | undefined;
  selectedTeam: () => string | undefined;
  isTeamMember: (teamId: string) => boolean;
  hasTeamRole: (teamId: string, roleId: string, isSystemRole?: boolean) => boolean;
  hasTeamPermission: (teamId: string, permission: string) => boolean;
  getTeam: (teamId: string) => TeamMember | undefined;
}

function getLoadedSessionState(session: SessionValidationResult | null) {
  return {
    session,
    isLoading: false,
    lastFetched: new Date(),
  };
}

export const useSessionStore = create(
  combine<SessionState, SessionActions>(
    {
      session: null,
      sessionExit: null,
      isLoading: true,
      lastFetched: null,
      hasHydratedSessionFromServer: false,
      sessionRevision: 0,
    },
    (set, get) => ({
      setSession: (session: SessionValidationResult | null) => set((state) => ({
        ...getLoadedSessionState(session),
        sessionExit: session ? null : state.sessionExit,
        sessionRevision: state.sessionRevision + 1,
      })),
      hydrateSessionFromServer: (session: SessionValidationResult) => set((state) => ({
        ...getLoadedSessionState(session),
        hasHydratedSessionFromServer: true,
        sessionExit: session ? null : state.sessionExit,
        sessionRevision: state.sessionRevision + 1,
      })),
      clearSession: (options) => set((state) => ({
        session: null,
        sessionExit: options?.reason ?? state.sessionExit,
        isLoading: false,
        lastFetched: null,
        hasHydratedSessionFromServer: false,
        sessionRevision: state.sessionRevision + 1,
      })),
      refetchSession: () => set({ isLoading: true }),

      setSelectedTeam: (teamId: string | undefined) => {
        const currentSession = get().session;
        if (currentSession) {
          set({
            isLoading: false,
            sessionRevision: get().sessionRevision + 1,
            session: {
              ...currentSession,
              selectedTeam: teamId,
            }
          });
        }
      },

      // Team related selectors
      teams: () => get().session?.teams,

      selectedTeam: () => get().session?.selectedTeam,

      isTeamMember: (teamId: string) => {
        return !!get().session?.teams?.some(team => team.id === teamId);
      },

      hasTeamRole: (teamId: string, roleId: string, isSystemRole: boolean = false) => {
        const team = get().session?.teams?.find(t => t.id === teamId);
        if (!team) {
          return false;
        }

        if (isSystemRole) {
          return team.role.isSystemRole && team.role.id === roleId;
        }

        return !team.role.isSystemRole && team.role.id === roleId;
      },

      hasTeamPermission: (teamId: string, permission: string) => {
        const team = get().session?.teams?.find(t => t.id === teamId);
        if (!team) {
          return false;
        }

        return team.permissions.includes(permission);
      },

      getTeam: (teamId: string) => {
        return get().session?.teams?.find(t => t.id === teamId);
      }
    })
  )
)
