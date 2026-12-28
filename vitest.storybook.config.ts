/** @aiPurpose Run native Storybook stories across the declared viewport budgets. */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { STORYBOOK_TEST_INITIAL_GLOBALS_PROVIDE_KEY } from "@storybook/addon-vitest/constants";
import { playwright } from "@vitest/browser-playwright";
import { storybookViewports } from "./tools/storybook/viewports.ts";

// The addon injects this key without declaring it alongside other typed Vitest fixtures.
declare module "vitest" {
  export interface ProvidedContext {
    [STORYBOOK_TEST_INITIAL_GLOBALS_PROVIDE_KEY]: NonNullable<
      Parameters<typeof storybookTest>[0]
    >["initialGlobals"];
  }
}

export default defineConfig({
  plugins: [storybookTest({ configDir: fileURLToPath(new URL("./tools/storybook", import.meta.url)) })],
  test: {
    name: "storybook",
    setupFiles: [fileURLToPath(new URL("./tools/storybook/test-setup.ts", import.meta.url))],
    testTimeout: 20_000,
    // Vitest creates a separate browser pool per viewport; bound both pools to four sessions.
    maxWorkers: 2,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({ contextOptions: { reducedMotion: "reduce" } }),
      instances: Object.entries(storybookViewports).map(([name, viewport]) => ({
        browser: "chromium" as const,
        name,
        viewport,
        provide: { [STORYBOOK_TEST_INITIAL_GLOBALS_PROVIDE_KEY]: { viewport: { value: name } } },
      })),
    },
  },
});
