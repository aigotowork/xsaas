import { runCli } from "../../../../../packages/cli-runtime/index.mjs";
import { operations, sdkRuntime } from "./operations.js";
import config from "./config.json";
void runCli({ config, operations, sdkRuntime });
