import { fileURLToPath } from "node:url";
import base from "../../../../../../../vitest.e2e.config.ts";

// Keep original resolution/plugins/conditions; omit browser setup for this import-only regression.
const config = { ...base, test: { ...base.test, globalSetup: [],
  include: [fileURLToPath(new URL("./helper-import.test.ts", import.meta.url))],
  maxWorkers: 1, fileParallelism: false } };

export default config;
