import "server-only";

import { cache } from "react";

import { resolveConfig, resolveConfigDiagnostics } from "./resolve.ts";
import { readConfigEnvironment } from "./source.ts";

const getEnvironment = cache(readConfigEnvironment);

export const getServerConfig = cache(function getServerConfig() {
  return resolveConfig({ environment: getEnvironment() });
});

export const getConfigDiagnostics = cache(function getConfigDiagnostics() {
  return resolveConfigDiagnostics({ environment: getEnvironment() });
});
