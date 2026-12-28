/** @type {Readonly<Record<string, string>>} */
const VIRTUAL_MODULES = Object.freeze({
  "cloudflare:workers": 'export const env = { NEXT_PUBLIC_SITE_URL: "https://worker.example.com" };',
  "server-only": "",
});

/**
 * @param {{ entry: string, definitions: Record<string, string> }} input
 * @returns {{ entry: string, virtualModules: Readonly<Record<string, string>>, vite: import("vite").InlineConfig }}
 */
export function configSourceBuildInputs({ entry, definitions }) {
  return {
    entry,
    virtualModules: VIRTUAL_MODULES,
    vite: {
      configFile: false,
      envFile: false,
      logLevel: "silent",
      define: definitions,
      plugins: [{
        name: "config-source-fixture",
        enforce: "pre",
        resolveId(id) {
          if (Object.hasOwn(VIRTUAL_MODULES, id)) {
            return `\0${id}`;
          }
        },
        load(id) {
          if (id.startsWith("\0") && Object.hasOwn(VIRTUAL_MODULES, id.slice(1))) {
            return VIRTUAL_MODULES[id.slice(1)];
          }
        },
      }],
      build: { write: false, minify: false, lib: { entry, formats: ["es"] } },
    },
  };
}
