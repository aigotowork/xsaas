import type { SetupFinding } from "./report.ts";

export interface SetupTarget {
  projectName: string;
  hostname: string;
  repository: string;
  email: string;
}

export interface CommandInput {
  command: string;
  args?: string[];
  input?: string;
  env?: Record<string, string | undefined>;
}

export interface CommandResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface RunCommand {
  (input: CommandInput): Promise<CommandResult>;
}

export interface ConfigUpdate {
  path: (string | number)[];
  value: unknown;
}

export interface SetupChanges {
  findings?: SetupFinding[];
  wrangler: ConfigUpdate[];
  env: Record<string, string>;
  messages: string[];
  manualActions: string[];
}

export interface SetupProviderInput {
  target: SetupTarget;
  env: Record<string, string | undefined>;
  run: RunCommand;
}

export interface SetupSqlQuery {
  sql: string;
  params: unknown[];
}

export interface SetupQueryDatabase {
  // Execute the array as one atomic D1 batch, preserving statement order and bound parameters.
  (queries: SetupSqlQuery[]): Promise<{ results: Record<string, unknown>[] }[]>;
}
