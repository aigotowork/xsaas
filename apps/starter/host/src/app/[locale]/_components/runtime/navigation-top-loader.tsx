/** @aiPurpose Defer the root navigation indicator while preserving native progress and accessible semantics. */
"use client";

import { lazy, Suspense, useLayoutEffect } from "react";
import { useIsClient } from "usehooks-ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { escapeHtml } from "@xsaas/saas-server/runtime/utils/escape-html.ts";

const NextTopLoader = lazy(async () => {
  const topLoaderModule = await import("nextjs-toploader");
  // @ts-expect-error - default is not a property of the module
  const Component = topLoaderModule.default?.default ?? topLoaderModule.default;

  function AccessibleTopLoader({ label }: AccessibleTopLoaderProps) {
    const { done, inc, isStarted } = topLoaderModule.useTopLoader();
    const template = `<div class="bar" role="progressbar" aria-label="${escapeHtml(label)}"><div class="peg"></div></div><div class="spinner"><div class="spinner-icon"></div></div>`;

    useLayoutEffect(() => {
      // The public actions return NProgress; acquire it without settling an active navigation.
      // Its default selectors use invalid ARIA roles, so configure selectors and markup together.
      const progress = isStarted() ? inc(0) : done();
      progress.configure({ barSelector: ".bar", spinnerSelector: ".spinner", template });

      // A route may start while the lazy chunk is loading; update that existing indicator too.
      const bar = document.querySelector("#nprogress .bar");
      bar?.setAttribute("role", "progressbar");
      bar?.setAttribute("aria-label", label);
      document.querySelector("#nprogress .spinner")?.removeAttribute("role");
    }, [done, inc, isStarted, label, template]);

    return (
      <Component
        initialPosition={0.15}
        shadow="0 0 10px #000, 0 0 5px #000"
        height={4}
        template={template}
      />
    );
  }

  return {
    default: AccessibleTopLoader,
  };
});

/** @aiPurpose Render named navigation progress after hydration. @aiUsage Mount once in the root runtime alongside NavigationProgress. */
export function NavigationTopLoader() {
  const t = useMessages(clientCommonMessages);
  // Server-rendered, the lazy chunk hydrates late: a Base UI popup opened first marks the loader's
  // `<style>` inert, and React reports a mismatch. It only matters on navigation, so mount it after.
  const isClient = useIsClient();

  if (!isClient) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <NextTopLoader label={t.navigationLoading()} />
    </Suspense>
  );
}

interface AccessibleTopLoaderProps {
  label: string;
}
