import type { ApplicationContext } from "../../../../application/context.mjs";

interface CommandInvocation {
  command: string;
  args: string[];
}

interface PhaseInvocation extends CommandInvocation {
  producerRoot: string;
  cwd: string;
  application: ApplicationContext;
}

interface NativePhasePlan extends PhaseInvocation {
  config: string;
}

interface RecoveryPlan {
  bootstrap: PhaseInvocation;
  journey: PhaseInvocation;
  catalog: PhaseInvocation;
}

export function checkoutRecoveryInvocation(input: {
  application: ApplicationContext;
  name: string;
  args?: string[];
}): CommandInvocation | undefined;

export function checkoutRecoveryPhasePlan(input: {
  application: ApplicationContext;
  phase: string;
}): NativePhasePlan;

export function checkoutRecoveryPlan(input: {
  sourceApplication: ApplicationContext;
  targetApplication: ApplicationContext;
}): RecoveryPlan;
