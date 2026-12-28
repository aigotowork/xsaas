/** @aiPurpose Reuse the production console locale, theme and URL providers in isolated admin scenes. */
import { Suspense, useEffect, useMemo, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Skeleton } from "antd";
import type { Decorator } from "@storybook/nextjs-vite";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { fn } from "storybook/test";
import { ThemeProvider } from "next-themes";
import { AdminConsoleProvider } from "../console/console-provider";

/** @aiPurpose Supply production console context. @aiUsage Apply to admin CSF stories; the host supplies Intl catalogs. @aiBehavior Commit query updates to scene-local memory. */
export const adminScene: Decorator = (Story, { globals }) => (
  <ThemeProvider attribute="class" forcedTheme={globals.theme === "dark" ? "dark" : "light"}>
    <AdminSceneReads><AdminConsoleProvider><NuqsTestingAdapter hasMemory><div className="p-4"><Story /></div></NuqsTestingAdapter></AdminConsoleProvider></AdminSceneReads>
  </ThemeProvider>
);

/** @aiPurpose Observe clipboard requests without changing the system clipboard. @aiUsage Install through a story beforeEach and return its cleanup. */
export function controlledClipboard() {
  const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  clipboardWrite.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
  return () => {
    if (previous) {
      Object.defineProperty(navigator, "clipboard", previous);
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  };
}

/** @aiPurpose Retain clipboard calls for assertions. @aiUsage Use only with controlledClipboard. */
export const clipboardWrite = fn<(value: string) => Promise<void>>();

function AdminSceneReads({ children }: { children: ReactNode }) {
  const queryClient = useMemo(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }), []);
  useEffect(() => () => queryClient.clear(), [queryClient]);
  return <QueryClientProvider client={queryClient}><Suspense fallback={<Skeleton active />}>{children}</Suspense></QueryClientProvider>;
}
