/** @aiPurpose Resolve native-header or framework Web attribution through explicit required readers. */
import "server-only";

import { parseCookies } from "better-auth/cookies";
import { ANALYTICS_CONTEXT_COOKIE } from "@xsaas/saas-server/modules/analytics/server/index.ts";
import type { AnalyticsRequestAttribution, AnalyticsRequestDependencies, AnalyticsRequestInput } from "./contracts";

/** @aiPurpose Keep raw native requests separate from App Router state. @aiUsage Inject one instance's contexts and the real Web cookie/session readers; failures yield absent attribution. */
export function createAnalyticsRequestAttribution({ contexts, readCookie, readActionSession }: AnalyticsRequestDependencies): AnalyticsRequestAttribution {
  return {
    readContext,
    readAccountWorkspaceAttribution: async (input) => ({ sourceSurface: "web", contextId: await readContext(input) }),
    readActionAttribution: async () => {
      try {
        const session = await readActionSession();
        if (session && session.kind !== "cookie") {
          return { sourceSurface: "web", contextId: null };
        }
        return { sourceSurface: "web", contextId: await readContext({ userId: session?.userId ?? null }) };
      } catch {
        return { sourceSurface: "web", contextId: null };
      }
    },
  };

  async function readContext({ userId, headers }: AnalyticsRequestInput): Promise<string | null> {
    if (headers) {
      return readAnalyticsHeaderContext({ contexts, headers, userId });
    }
    try {
      const contextToken = await readCookie();
      if (!contextToken) {
        return null;
      }
      return await contexts.getId({ contextToken, userId });
    } catch {
      return null;
    }
  }
}

/** @aiPurpose Read explicit native request attribution without framework cookies or session inference. */
export async function readAnalyticsHeaderContext({ contexts, headers, userId }: Pick<AnalyticsRequestDependencies, "contexts"> & Required<AnalyticsRequestInput>): Promise<string | null> {
  try {
    const contextToken = parseCookies(headers.get("cookie") ?? "").get(ANALYTICS_CONTEXT_COOKIE);
    return contextToken ? await contexts.getId({ contextToken, userId }) : null;
  } catch {
    return null;
  }
}
