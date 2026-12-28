/** @aiPurpose Reuse production admin context with isolated, in-memory URL state for database scenes. */
import type { Decorator } from "@storybook/nextjs-vite";
import { ThemeProvider } from "next-themes";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { AdminConsoleProvider } from "../../_components/console/console-provider";

/** @aiPurpose Keep explorer and dictionary state local to the scene. @aiUsage Story parameters.searchParams selects the initial tool without navigating the real app. */
export const withDatabaseConsole: Decorator = (Story, context) => (
  <ThemeProvider attribute="class" forcedTheme={context.globals.theme === "dark" ? "dark" : "light"}>
    <AdminConsoleProvider>
      <NuqsTestingAdapter hasMemory searchParams={context.parameters.searchParams ?? { inspector: "dictionary" }} onUrlUpdate={context.parameters.onUrlUpdate}><Story /></NuqsTestingAdapter>
    </AdminConsoleProvider>
  </ThemeProvider>
);
