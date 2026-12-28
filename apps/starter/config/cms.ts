// Vite and the isolated OpenAPI generator inject the same deployment capability.
declare const __CMS_ENABLED__: boolean;

export const CMS_ENABLED = typeof __CMS_ENABLED__ === "undefined" ? true : __CMS_ENABLED__;
