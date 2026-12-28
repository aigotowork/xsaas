/** @aiPurpose Run only the frozen original staff journey against an already running same-D1 wrapper. */
import base from "../../../../../../../vitest.e2e.config.ts";
import { resolve } from "node:path";
import { resolveApplicationContext } from "../../../../application/context.mjs";
import { defineConfig } from "vitest/config";

const application = resolveApplicationContext();

export default defineConfig({ ...base, test: { ...base.test, globalSetup: [],
  include: [resolve(application.appRoot, "tests/e2e/billing-checkout-recovery-sandbox.case.ts")],
  fileParallelism: false, maxWorkers: 1,
} });
