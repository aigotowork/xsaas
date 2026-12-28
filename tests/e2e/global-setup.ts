import { createE2EEnvironment } from "./environment.mjs";

export default async function setupE2EPreview(): Promise<() => void> {
  const sandboxEnabled = process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN === "1";
  const runtimeEnvFile = sandboxEnabled ? process.env.PROMOTION_STRIPE_SANDBOX_RUNTIME_ENV_FILE : undefined;
  if (sandboxEnabled && !runtimeEnvFile) {
    throw new Error("Stripe Sandbox preview requires its verified temporary runtime environment file");
  }
  const e2eEnvironment = createE2EEnvironment({ runtimeEnvFile });

  e2eEnvironment.registerSignalHandlers();
  try {
    await e2eEnvironment.prepareAndStart();
  } catch (error) {
    e2eEnvironment.stopAll();
    throw error;
  }

  return () => {
    e2eEnvironment.stopAll();
  };
}
