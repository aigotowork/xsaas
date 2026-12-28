/** @aiPurpose Share the fixed preparation command catalog and safe job state between the host and browser. */
export const PREPARATION_COMMANDS = {
  "node-version": { command: "node", args: ["--version"] },
  "pnpm-version": { command: "pnpm", args: ["--version"] },
  "github-status": { command: "gh", args: ["auth", "status", "--hostname", "github.com"] },
  "wrangler-status": { command: "pnpm", args: ["exec", "wrangler", "whoami"] },
  "github-login": { command: "gh", args: ["auth", "login", "--hostname", "github.com", "--web", "--git-protocol", "https", "--skip-ssh-key"] },
  "wrangler-login": { command: "pnpm", args: ["exec", "wrangler", "login", "--device", "--browser=false"] },
  "google-connectivity": {
    command: "node",
    args: ["--use-env-proxy", "--input-type=module", "-e", 'try { const response = await fetch("https://accounts.google.com/.well-known/openid-configuration", { signal: AbortSignal.timeout(15000), redirect: "error" }); console.log("Google connectivity HTTP " + response.status); process.exitCode = response.ok ? 0 : 1; } catch { console.log("Google connectivity failed; check network or proxy settings."); process.exitCode = 1; }'],
  },
} as const;

export type PreparationActionId = keyof typeof PREPARATION_COMMANDS;

export interface PreparationJob {
  id: string;
  action: PreparationActionId;
  state: "running" | "succeeded" | "failed" | "cancelled";
  output: string;
  code?: number;
  reason?: "timeout" | "output-limit" | "start-failed";
  finishedAt?: number;
}
