/** @aiPurpose Load selected native application inputs before configuring consumer unit coverage. */
import { defineConfig } from "vitest/config";
import unitConfig from "./vitest.unit.config.ts";
import { checkApplication } from "./scripts/checks/application.mjs";
import { importNativePackage } from "./scripts/checks/native-import.mjs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import type { ContentConfig } from "@xsaas/saas-server/modules/content/contracts.ts";

/** @aiPurpose Test the selected consumer's real capabilities while Starter retains full shared gates.
 * @aiUsage Await this factory through Vitest; application inputs load before runtime aliases are installed.
 */
export default defineConfig(async () => {
  const application = checkApplication();
  const app = relative(application.repoRoot, application.appRoot).replaceAll("\\", "/");
  const { contentFiles }: typeof import("@xsaas/tooling/build/content/plugin.ts") = await importNativePackage({ specifier: "@xsaas/tooling/build/content/plugin.ts" });
  const { contentConfig }: { contentConfig: ContentConfig } = await importNativePackage({ specifier: pathToFileURL(join(application.configRoot, "content-sources.ts")).href });

  return {
    ...unitConfig,
    plugins: [...(unitConfig.plugins ?? []), contentFiles({ config: contentConfig, rootDir: application.appRoot, release: "application-unit" })],
    test: {
      ...unitConfig.test,
      include: [
        `${app}/**/*.test.{ts,tsx,mjs,mts}`,
        "tests/unit/application-composition.test.mjs",
        "tests/unit/browser-composition.test.mjs",
      ],
      passWithNoTests: false,
    },
  };
});
