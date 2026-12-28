/** @aiPurpose Resolve localized prose while retaining native scenario and query identities. */
"use client";
import { clientAdminAnalyticsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useMessages } from "@xsaas/i18n/client.ts";
import type { AnalyticsScenario } from "@xsaas/saas-server/modules/analytics/index.ts";

/** @aiPurpose Share the same translated scenario facts between visible analysis and clipboard recipes. @aiUsage The native scenario ID keys all locale copy; machine fields remain native. */
export function useScenarioCopy(scenario: AnalyticsScenario) {
  const t = useMessages(clientAdminAnalyticsMessages);
  return {
    title: t.format(`scenarios.${scenario.id}.title`),
    question: t.format(`scenarios.${scenario.id}.question`),
    denominator: t.format(`scenarios.${scenario.id}.denominator`),
    steps: t.format(`scenarios.${scenario.id}.steps`).split("\n"),
    limits: t.format(`scenarios.${scenario.id}.limits`).split("\n"),
    fallback: t.format(`scenarios.${scenario.id}.fallback`),
    queryQuestions: t.format(`scenarios.${scenario.id}.queryQuestions`).split("\n"),
    window: t.windowValue( { days: scenario.dateWindow.lookbackDays }),
  };
}
