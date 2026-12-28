/** @aiPurpose Reuse the production administration provider and theme in SEO component scenarios. */
import type { Decorator } from "@storybook/nextjs-vite";
import { ThemeProvider } from "next-themes";
import { AdminConsoleProvider } from "../../_components/console/console-provider";

export const withSeoConsole: Decorator = (Story, context) => (
  <ThemeProvider attribute="class" forcedTheme={context.globals.theme === "dark" ? "dark" : "light"}>
    <AdminConsoleProvider><Story /></AdminConsoleProvider>
  </ThemeProvider>
);
