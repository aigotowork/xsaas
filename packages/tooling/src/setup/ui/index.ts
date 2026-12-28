/** @aiPurpose Launch the standalone initialization workspace without the SaaS runtime. */
import { startSetupWizard } from "./server.ts";

const wizard = await startSetupWizard();
console.log(
  `Setup wizard: ${wizard.url}\nLocal operator tool; Ctrl+C closes it. Credentials stay in the ignored .env or private inputs.`,
);
process.once("SIGINT", wizard.stop);
process.once("SIGTERM", wizard.stop);
