import { fileURLToPath } from "node:url";

/** Native viewer build and input discovery share the actual config/HTML source. */
export function viewerInputs() {
  return { configFile: fileURLToPath(new URL("vite.config.mts", import.meta.url)), html: fileURLToPath(new URL("index.html", import.meta.url)) };
}
