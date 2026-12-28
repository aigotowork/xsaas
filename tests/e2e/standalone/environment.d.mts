export interface StandaloneProbe {
  path: string;
  pathname: string;
}

export interface StandaloneFixture {
  applicationId: string;
  runRoot: string;
  stateRoot: string;
  origins: { host: string; client: string; admin: string };
  hmr: { client: StandaloneProbe; admin: StandaloneProbe };
}

declare module "vitest" {
  export interface ProvidedContext {
    standalone: StandaloneFixture;
  }
}

export interface StandaloneEnvironment {
  readonly fixture: StandaloneFixture;
  start(): Promise<void>;
  stop(): Promise<void>;
}

/** Start native selected dev servers against a disposable migration/seed replay. */
export function createStandaloneEnvironment(): StandaloneEnvironment;
