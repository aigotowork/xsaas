import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

const actionContext = new AsyncLocalStorage<boolean>();

/** Server Actions validate CAPTCHA before entering the native handler. Never trust an HTTP header for this. */
export function runWithValidatedAuthAction<T>(run: () => T): T {
  return actionContext.run(true, run);
}

export function isValidatedAuthAction(): boolean {
  return actionContext.getStore() === true;
}
