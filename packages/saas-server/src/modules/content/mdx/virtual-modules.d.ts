/** @aiPurpose Type build-generated modules; none imports the compiler into application code. */
declare module "virtual:content-manifest" {
  const manifest: import("../file-types").FileContentManifest;
  export default manifest;
}
declare module "virtual:content-bodies" {
  const loaders: Record<string, () => Promise<import("../file-types").FileContentBodyModule>>;
  export default loaders;
}
declare module "virtual:content-text" {
  const loaders: Partial<Record<import("@xsaas/app/config/i18n/config.ts").Locale, () => Promise<{ default: Record<string, import("../file-types").FileContentText> }>>>;
  export default loaders;
}
declare module "virtual:content-diagnostics" {
  const diagnostics: readonly import("../file-types").FileContentDiagnostic[];
  export default diagnostics;
}
declare module "virtual:content-route-capabilities" {
  const capabilities: import("../file-types").FileContentRouteCapabilities;
  export default capabilities;
}
