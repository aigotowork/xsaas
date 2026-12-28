import type { SandboxOverlayAuthority } from "../overlay/source";
export interface SandboxRenewalFixtureInput { projectRoot: string; sourceRoot?: string; authorityPath: string; runId: string; accountId: string }
export interface SandboxRenewalFixtureInstallInput extends SandboxRenewalFixtureInput { sourceRoot: string }
export interface SandboxRenewalFixture {
  schemaVersion: 1; runStartedAtSeconds: number; projectRoot: string; sourceRoot: string; authority: SandboxOverlayAuthority; authorityPath: string;
  wrapperPath: string; configPath: string; cacheDir: string;
}
export function installSandboxRenewalFixture(input: SandboxRenewalFixtureInstallInput): Promise<SandboxRenewalFixture>;
export function loadSandboxRenewalFixture(input: SandboxRenewalFixtureInput): Promise<SandboxRenewalFixture>;
export function cleanupSandboxRenewalFixture(input: SandboxRenewalFixtureInput): Promise<void>;
