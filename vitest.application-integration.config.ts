/** @aiPurpose Select consumer integration coverage over the complete native Worker fixture. */
import { defineConfig } from "vitest/config";
import integrationConfig from "./vitest.integration.config.ts";
import { checkApplication } from "./scripts/checks/application.mjs";
import { relative } from "node:path";

const application = checkApplication();
const app = relative(application.repoRoot, application.appRoot).replaceAll("\\", "/");

/** @aiPurpose Keep consumer discovery scoped without bypassing native bootstrap or empty-suite failures.
 * @aiUsage Vitest supplies the config environment to this factory and its awaited base configuration.
 */
export default defineConfig(async (environment) => {
  const integration = await integrationConfig(environment);
  return {
    ...integration,
    test: {
      ...integration.test,
      include: ["tests/integration/application-resources.test.ts", `${app}/tests/integration/**/*.test.ts`],
      passWithNoTests: false,
    },
  };
});
