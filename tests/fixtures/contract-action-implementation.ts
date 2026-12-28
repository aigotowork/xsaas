/** @aiPurpose Preserve isolated Action-body suites with explicitly supplied native capabilities. */
import type { AnyRouter, RouterClient } from "@orpc/server";

/** @aiPurpose Bind handlers through an existing safe-action stub and a caller-owned context.
 * @aiUsage Body fixtures only; this does not model transport pre-input admission, quotas or provider ordering. */
export function mockContractImplementation<Context extends object>({ contract, actionClient, createContext }: {
  contract: Record<string, { "~orpc": { inputSchema?: unknown } }>;
  actionClient: FixtureActionClient;
  createContext: () => Context | Promise<Context>;
}) {
  const implementation = {
    $context: () => implementation,
    use: () => implementation,
    router: (router: Record<string, unknown>) => router,
    ...Object.fromEntries(Object.entries(contract).map(([name, operation]) => [name, {
      handler: (handler: (args: { input: unknown; context: Context }) => unknown) => actionClient
        .inputSchema(operation["~orpc"].inputSchema)
        .action(async ({ parsedInput }) => handler({ input: parsedInput, context: await createContext() })),
    }])),
  };
  return implementation;
}

/** @aiPurpose Reflect the callable runtime installed by the body fixture. @aiUsage Only use for routers built through mockContractImplementation. */
export function fixtureRouterClient<Router extends AnyRouter>(router: Router): RouterClient<Router> {
  return router as unknown as RouterClient<Router>;
}

interface FixtureActionClient {
  inputSchema: (schema: unknown) => FixtureActionClient;
  action: (handler: (args: { parsedInput: unknown }) => unknown) => unknown;
}
