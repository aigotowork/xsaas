/** @aiPurpose Preserve the selected application's native Vinext image and Action constraints. */
import type { NextConfig } from "next";
import { SERVER_ACTION_BODY_SIZE_LIMIT } from "@xsaas/app/config/constants.ts";
import { IMAGE_DEVICE_SIZES } from "@xsaas/app/config/constants/images.ts";

const nextConfig: NextConfig = {
  cacheComponents: true,
  typedRoutes: true,
  experimental: {
    serverActions: { bodySizeLimit: SERVER_ACTION_BODY_SIZE_LIMIT },
    // Keep named imports typed while Vinext skips unused icon and highlighting catalogues.
    optimizePackageImports: ["@lucide/icons", "lowlight"],
  },
  images: { deviceSizes: IMAGE_DEVICE_SIZES },
};

export default nextConfig;
