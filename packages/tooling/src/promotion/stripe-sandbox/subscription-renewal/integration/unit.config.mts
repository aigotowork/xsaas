import { fileURLToPath } from "node:url";
import base from "../../../../../../../vitest.unit.config.ts";

const config = { ...base, test: { ...base.test,
  include: ["lifecycle.test.ts", "renewal.test.ts"].map((name) => fileURLToPath(new URL(name, import.meta.url))),
  maxWorkers: 1, fileParallelism: false } };

export default config;
