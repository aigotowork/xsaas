export interface ApplicationContext {
  readonly id: string;
  readonly projectName: string;
  readonly repoRoot: string;
  readonly appRoot: string;
  readonly configRoot: string;
  /** Source prerequisite selection; the billing command requires an explicit value. */
  readonly billingCatalog?: boolean;
  readonly catalogRoot: string;
  readonly catalogHistoryRoot?: string;
  readonly bindingsHistoryPath?: string;
  readonly hostRoot: string;
  readonly clientRoot: string;
  readonly adminRoot: string;
  readonly databaseRoot: string;
  readonly migrationRoot: string;
  readonly contentRoot: string;
  readonly publicRoot: string;
  readonly generatedRoot: string;
  readonly clientsRoot: string;
  readonly envExamplePath: string;
  readonly wranglerConfigPath: string;
  readonly outputRoot: string;
  readonly hostOutputRoot: string;
  readonly clientOutputRoot: string;
  readonly adminOutputRoot: string;
  readonly cacheRoot: string;
  readonly localStateRoot: string;
  readonly ports: Readonly<{ host: number; client: number; admin: number }>;
}

export function resolveApplicationContext(options?: { app?: string; root?: string }): ApplicationContext;
export function discoverApplications(options?: { root?: string }): ApplicationContext[];
export function appAliases(context: ApplicationContext): {
  vite: Array<{ find: string | RegExp; replacement: string }>;
  typescript: { paths: Record<string, string[]> };
  node: { appRoot: string; packageRoots: Record<string, string> };
};
export function resolveSourceSpecifier(options: { specifier: string; context: ApplicationContext }): string | undefined;
