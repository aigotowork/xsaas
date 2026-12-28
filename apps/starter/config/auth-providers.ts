import "server-only";

import { cache } from "react";

import { getRuntimeFeatures } from "./features/runtime";
import { selectAuthProviders } from "./public";
import { getServerConfig } from "./server";

export const getConfiguredAuthProviders = cache(async function getConfiguredAuthProviders() {
  const features = await getRuntimeFeatures();
  return selectAuthProviders({ config: getServerConfig(), features });
});
