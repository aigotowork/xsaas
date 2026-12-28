export function runCli(options: {
  config: unknown;
  operations: readonly unknown[];
  sdkRuntime: unknown;
  argv?: string[];
}): Promise<void>;
