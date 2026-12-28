/** @aiPurpose Keeps localhost verification links available without invoking remote email. */
import "server-only";
import type { EmailDependencies } from "../ports";

export function createLocalEmailLogger({ simulated }: { simulated: boolean }): EmailDependencies["logSimulation"] {
  return logLocalEmail;

  /** @aiUsage Only after a committed simulated acceptance; never emits content on remote sites. */
  function logLocalEmail({ to, subject, text, html, type }: {
    to: string; subject: string; text?: string; html?: string; type: string;
  }): void {
    if (!simulated) {
      return;
    }
    console.warn([
      `\n\n=== ${type} email - logged, not sent (localhost) ===`,
      `To: ${to}`,
      `Subject: ${subject}`,
      "",
      text ?? html ?? "",
      "=== end of email ===\n",
    ].join("\n"));
  }

}
