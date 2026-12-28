import "server-only";
import { createExampleContent } from "./content.ts";
import { createExampleLibrary } from "./library.ts";

/** Each invocation owns a fresh native service; only its narrow read capability reaches business code. */
export function createExampleOperationContext() {
  return { library: createExampleLibrary({ content: createExampleContent(), now: () => new Date() }) };
}

