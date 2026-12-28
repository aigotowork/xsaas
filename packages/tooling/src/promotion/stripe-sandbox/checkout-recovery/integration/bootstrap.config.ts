/** @aiPurpose Run the existing reset/build/setup once before immutable Checkout identities exist. */
import base from "../../../../../../../vitest.e2e.config.ts";
import { resolve } from "node:path";
import { resolveApplicationContext } from "../../../../application/context.mjs";
import { defineConfig } from "vitest/config";

const application = resolveApplicationContext();

export default defineConfig({ ...base, test: { ...base.test,
  include: [resolve(application.appRoot, "tests/e2e/billing-checkout-recovery-bootstrap.case.ts")],
  fileParallelism: false, maxWorkers: 1,
} });
