/** @aiPurpose Shared local wizard request and safe report contracts; no credentials in result DTOs. */
import type { SetupWizardTargetInput } from "@xsaas/saas-server/contracts/schemas/setup-wizard.schema.ts";
import type { SetupReport } from "../report.ts";
import type { PreparationJob } from "./preparation-contracts.ts";

export type WizardTarget = SetupWizardTargetInput;

export interface WizardJob {
  id: string;
  action: "check" | "apply";
  target: WizardTarget;
  state: "running" | "ready" | "incomplete" | "failed";
  output: string;
  report?: SetupReport;
  code?: number;
  finishedAt?: number;
}

export interface WizardContext {
  setupCommand: string;
  target: WizardTarget;
  siteUrl?: string;
  inputs: { name: string; present: boolean }[];
  job?: WizardJob;
  planId?: string;
  preparation?: PreparationJob;
}
