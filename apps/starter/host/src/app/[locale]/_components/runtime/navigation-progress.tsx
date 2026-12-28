/** @aiPurpose Synchronize the root navigation progress indicator with App Router transitions. */
"use client";

import { useEffect } from "react";
import { useTopLoader } from "nextjs-toploader";
import { usePathname, useRouter, useSearchParams, useParams } from "next/navigation";
import { patchRouterRefreshForLoader } from "@xsaas/saas-vinext/utils/router-refresh-loader.ts";

/** @aiPurpose Start and settle the shared route progress indicator. @aiUsage Mount once inside a Suspense boundary in the root runtime. */
export function NavigationProgress() {
  const { start, done } = useTopLoader()
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const params = useParams();

  useEffect(() => {
    const originalPush = router.push;
    const restoreRefresh = patchRouterRefreshForLoader({ router, start });

    // App Router has no navigation-start event; restore the patched methods on cleanup.
    router.push = (href, options) => {
      start();
      originalPush.call(router, href, options);
    };

    return () => {
      router.push = originalPush;
      restoreRefresh();
    };
  }, [router, start])

  useEffect(() => {
    done();
  }, [pathname, searchParams, params]);

  return null;
}

