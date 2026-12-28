/** @aiPurpose Request-cached effective feature states from deployment defaults and primary D1. */
import "server-only";

import { cache } from "react";

import { getServerConfig } from "../server";
import type { RuntimeFeatures } from "./contracts";
import { selectRuntimeFeatures } from "./selector";
import { readFeatureOverrides } from "./store";

/**
 * @aiPurpose Resolve feature admission once per React request, failing when D1 is unavailable.
 * @aiUsage Await at server admission or public projection; a new request observes durable writes.
 */
export const getRuntimeFeatures = cache(async function getRuntimeFeatures(): Promise<RuntimeFeatures> {
  const config = getServerConfig();
  const overrides = await readFeatureOverrides();
  return selectRuntimeFeatures({ config, overrides });
});
