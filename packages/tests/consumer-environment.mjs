import { applicationEnvironment } from "../tooling/src/application/launcher.mjs";

const APPLICATION_KEYS = ["XSAAS_APP", "XSAAS_APP_ROOT", "XSAAS_WORKSPACE_ROOT"];

/** Preserve consumer settings while removing the repository launcher's target and resolver authority. */
export function detachedEnvironment({ context, env = process.env, credentialPrefixes = [] }) {
  const environment = Object.fromEntries(Object.entries(env).filter(([key]) =>
    !APPLICATION_KEYS.includes(key) && !credentialPrefixes.some((prefix) => key.startsWith(`${prefix}_`))));
  if (environment.NODE_OPTIONS) {
    const resolverOption = applicationEnvironment({ context, env: {} }).NODE_OPTIONS;
    const resolverToken = new RegExp(`(?:^|\\s)(?:${RegExp.escape(resolverOption)}|"${RegExp.escape(resolverOption)}")(?=\\s|$)`, "g");
    environment.NODE_OPTIONS = environment.NODE_OPTIONS.replace(resolverToken, "").trim();
    if (!environment.NODE_OPTIONS) {
      delete environment.NODE_OPTIONS;
    }
  }
  return environment;
}
