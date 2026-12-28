/** @aiPurpose Inject credential-read failures into real D1 primary sessions without replacing business services. */
import { env } from "cloudflare:workers";
import { vi } from "vitest";

/**
 * @aiPurpose Observe and fail selected authoritative table reads across newly created D1 sessions.
 * @aiUsage Install after fixture setup; always restore in finally before making independent storage assertions.
 */
export function injectApiKeyReadFailure({ tableName, atRead }: { tableName: string; atRead?: number }) {
  const state = { reads: 0, failures: 0 };
  const restoreSessions: (() => void)[] = [];
  const original = env.D1_DB.withSession.bind(env.D1_DB);
  const tableRead = new RegExp(`\\bfrom\\s+["\x60]?${tableName}["\x60]?\\b`, "i");
  const withSession = vi.spyOn(env.D1_DB, "withSession").mockImplementation((constraint) => {
    const session = original(constraint);
    const prepare = session.prepare.bind(session);
    const statement = vi.spyOn(session, "prepare").mockImplementation((query) => {
      if (/^\s*select\b/i.test(query) && tableRead.test(query)) {
        state.reads += 1;
        if (atRead === undefined || state.reads === atRead) {
          state.failures += 1;
          throw new Error("authoritative credential read unavailable");
        }
      }
      return prepare(query);
    });
    restoreSessions.push(() => statement.mockRestore());
    return session;
  });

  return {
    state,
    restore() {
      withSession.mockRestore();
      for (const restore of restoreSessions) {
        restore();
      }
    },
  };
}
