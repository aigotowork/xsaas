import { loadEnv, type Plugin } from "vite";

import { CONFIG_VARIABLE_DEFINITIONS } from "@xsaas/app/config/definitions.ts";
import type { ApplicationContext } from "../application/context.mjs";

const PUBLIC_PREFIX = "NEXT_PUBLIC_";
const IDENTIFIER_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export function publicEnvironment({ context }: { context: Pick<ApplicationContext, "hostRoot"> }): Plugin {
  return {
    name: "xsaas:public-environment",
    config(_config, { mode }) {
      const environment = loadEnv(mode, context.hostRoot, PUBLIC_PREFIX);
      for (const [name, value] of Object.entries(process.env)) {
        if (name.startsWith(PUBLIC_PREFIX) && value !== undefined) {
          environment[name] = value;
        }
      }

      const names = new Set([
        ...CONFIG_VARIABLE_DEFINITIONS.filter(({ name }) => name.startsWith(PUBLIC_PREFIX)).map(({ name }) => name),
        ...Object.keys(environment).filter((name) => IDENTIFIER_PATTERN.test(name)),
      ]);
      return {
        define: Object.fromEntries([...names].map((name) => [
          `process.env.${name}`,
          environment[name] === undefined ? "undefined" : JSON.stringify(environment[name]),
        ])),
      };
    },
  };
}
