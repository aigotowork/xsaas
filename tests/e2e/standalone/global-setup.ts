import type { TestProject } from "vitest/node";
import { createStandaloneEnvironment } from "./environment.mjs";

/** Run only through the dedicated serial config under the repository supervisor. */
export default async function setupStandalone(project: TestProject) {
  const environment = createStandaloneEnvironment();
  try {
    await environment.start();
    project.provide("standalone", environment.fixture);
  } catch (error) {
    await environment.stop();
    throw error;
  }
  return () => environment.stop();
}
