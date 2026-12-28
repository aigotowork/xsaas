import "server-only";
import { cache } from "react";
import { resolveConfig } from "./resolve.ts";
import { readConfigEnvironment } from "./source.ts";

const getEnvironment = cache(readConfigEnvironment);

/** Resolve the native shared private configuration from this app's actual deployment scalars. */
export const getServerConfig = cache(() => resolveConfig({ environment: getEnvironment() }));

