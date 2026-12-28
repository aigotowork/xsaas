/** @aiPurpose Bind pure React features to localized Vinext navigation at the host boundary. */
"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { ClientNavigationProvider, type ClientNavigation } from "@xsaas/saas-client/runtime/navigation.tsx";
import { usePathname, useRouter } from "../i18n/navigation.ts";

/**
 * @aiPurpose Supply framework navigation to shared features rendered outside a SPA.
 * @aiUsage Mount under the locale provider; SPA entries override this with their own router provider.
 * @aiBehavior This adapter owns no history patch or query state; localized push/replace/refresh remain with Vinext.
 */
export function FrameworkNavigationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeParams = useParams();
  const search = searchParams.toString();
  const navigation = useMemo<ClientNavigation>(() => ({
    pathname,
    search: search ? `?${search}` : "",
    params: stringParams(routeParams),
    push: (href) => router.push(href),
    replace: (href) => router.replace(href),
    refresh: () => router.refresh(),
    back: () => router.back(),
    forward: () => router.forward(),
    prefetch: (href) => router.prefetch(href),
  }), [pathname, routeParams, router, search]);

  return <ClientNavigationProvider navigation={navigation}>{children}</ClientNavigationProvider>;
}

function stringParams(params: ReturnType<typeof useParams>): NonNullable<ClientNavigation["params"]> {
  return Object.fromEntries(Object.entries(params).flatMap(([key, value]) => typeof value === "string" || value === undefined ? [[key, value]] : []));
}
