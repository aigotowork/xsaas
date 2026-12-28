import type { ApplicationContext } from "../../../application/context.mjs";
export function resolveSandboxApplication(options: { projectRoot: string }): ApplicationContext;
export function sandboxBuildOutputs(context: ApplicationContext): string[];
