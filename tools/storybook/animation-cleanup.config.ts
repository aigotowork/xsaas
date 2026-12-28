/** @aiPurpose Run native host and dependency regressions outside ordinary story discovery. */
import { appAliases, resolveApplicationContext } from "../../packages/tooling/src/application/context.mjs";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import { storybookNextJsPlugin } from "@storybook/nextjs-vite/vite-plugin";

export default defineConfig({
  plugins: [storybookNextJsPlugin(), react(), tailwindcss()],
  define: { "import.meta.env.VITEST_STORYBOOK": JSON.stringify("false") },
  resolve: { alias: appAliases(resolveApplicationContext()).vite },
  test: {
    name: "storybook-native-regressions",
    include: ["tools/storybook/animation-cleanup.browser.test.tsx", "tools/storybook/focus-guard.browser.test.tsx"],
    setupFiles: ["./tools/storybook/test-setup.ts"],
    testTimeout: 20_000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium", viewport: { width: 390, height: 844 } }],
    },
  },
});
