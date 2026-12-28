/** @aiPurpose Supply deterministic cookie-session and workspace facts to real shell scenarios. */
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";

const createdAt = new Date("2026-01-01T00:00:00.000Z");

/** @aiPurpose Supply a user with personal ownership and a historical shared membership. @aiUsage Preview facts only; no authentication authority. */
export const shellSession = {
  kind: "cookie",
  id: "session-fixture",
  userId: "user-fixture",
  createdAt: createdAt.getTime(),
  expiresAt: createdAt.getTime() + 86_400_000,
  user: {
    id: "user-fixture", firstName: "Morgan", lastName: "Rivera", email: "morgan@example.com",
    role: "user", emailVerified: true, emailVerifiedAt: createdAt, avatar: null,
    preferredLocale: null, bannedAt: null, createdAt, updatedAt: createdAt,
  },
  selectedTeam: "personal-fixture",
  teams: [
    { id: "personal-fixture", name: "Personal workspace", slug: "personal-fixture", kind: "personal", role: { id: "owner", name: "owner", isSystemRole: true }, permissions: [], planId: null, subscriptionStatus: null },
    { id: "shared-fixture", name: "Field research workspace", slug: "field-research", kind: "shared", role: { id: "member", name: "member", isSystemRole: true }, permissions: [], planId: null, subscriptionStatus: null },
  ],
} satisfies CookieSession;

/** @aiPurpose Isolate session state between shell examples. @aiUsage Return the cleanup from a Storybook beforeEach hook. */
export function installShellSession(session: CookieSession | null = shellSession) {
  const previous = useSessionStore.getState();
  useSessionStore.getState().setSession(session);
  return () => useSessionStore.setState(previous, true);
}
