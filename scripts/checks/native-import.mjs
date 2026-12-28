import { createRequire } from "node:module";

const nativeRequire = createRequire(import.meta.url);
const loadNativeModule = nativeRequire("./native-import.cjs");

/** Load real packages or selected config URLs after the Vite configuration runner has closed. */
export function importNativePackage({ specifier }) {
  return loadNativeModule({ specifier });
}
