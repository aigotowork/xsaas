/** @aiPurpose Expose native GA Data API bodies, exact filters and setup requirements alongside translated query intent. */
"use client";
import { clientAdminAnalyticsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Card, Collapse, Descriptions, Empty, Flex, Typography } from "antd";
import { CopyIcon as Copy } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useAdminCopy } from "@xsaas/saas-admin/features/_components/console/use-admin-copy.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { getAnalyticsQueryCoverage, getAnalyticsScenarioCoverage, type AnalyticsQueryRecipe, type AnalyticsScenario } from "@xsaas/saas-server/modules/analytics/index.ts";
import { serializeAnalyticsQuery } from "../presentation";
import { useScenarioCopy } from "./scenario-copy";
import { SourceCoverage } from "./source-coverage";

/** @aiPurpose Provide useful query requests without credentials or speculative Explore links. @aiUsage Query execution and Property authorization remain in Google's own tools. */
export function ScenarioQueries({ scenario }: { scenario: AnalyticsScenario }) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const copy = useScenarioCopy(scenario);
  const coverage = getAnalyticsScenarioCoverage(scenario);
  if (scenario.queries.length === 0) {
    return <Empty description={copy.fallback} />;
  }
  return (
    <section aria-label={t.views.queries()} className="space-y-3">
      <Typography.Title level={2} className="m-0 text-base">{copy.title}</Typography.Title>
      <SourceCoverage coverage={coverage} automaticEvents={coverage.automaticEvents} />
      <Alert type="info" showIcon message={t.querySetup()} description={t.queryRequirements()} />
      <Typography.Paragraph>{t.denominator()}: {copy.denominator}</Typography.Paragraph>
      {scenario.queries.map((query, index) => <QueryRecipe key={query.id} recipe={query} question={copy.queryQuestions[index]} />)}
      <Alert type="info" showIcon message={`${t.fallback()} · ${scenario.fallback.system}`} description={copy.fallback} />
    </section>
  );
}

function QueryRecipe({ recipe, question }: { recipe: AnalyticsQueryRecipe; question: string }) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const clipboard = useAdminCopy();
  const body = serializeAnalyticsQuery(recipe.request);
  return (
    <Card size="small" title={<h3 className="m-0 text-base">{question}</h3>}>
      <SourceCoverage coverage={getAnalyticsQueryCoverage(recipe)} />
      <Flex wrap gap="small" justify="space-between" align="center">
        <Typography.Text code>{recipe.id}</Typography.Text>
        <Button icon={<Copy size={14} aria-hidden="true" />} onClick={() => { void clipboard.copy({ value: body }); }}>{t.copyJson()}</Button>
        <Button onClick={() => { void clipboard.copy({ value: recipe.endpoint }); }}>{t.copyEndpoint()}</Button>
      </Flex>
      <Typography.Paragraph className="mt-3 break-all"><code>{recipe.method} {recipe.endpoint}</code></Typography.Paragraph>
      <Descriptions size="small" column={1} items={[
        { key: "grain", label: t.unit(), children: t.format(`units.${recipe.grain}`) },
        { key: "dimensions", label: t.dimensions(), children: <code className="break-all">{recipe.request.dimensions.map(({ name }) => name).join(", ")}</code> },
        { key: "metrics", label: t.metrics(), children: <code className="break-all">{recipe.request.metrics.map(({ name }) => name).join(", ")}</code> },
        { key: "custom", label: t.customDefinitions(), children: <code className="break-all">{recipe.customDefinitions.join(", ") || t.none()}</code> },
      ]} />
      <pre className="analytics-recipe" aria-label={t.requestBody()} tabIndex={0}><code>{body}</code></pre>
      <Collapse size="small" items={[{ key: "limits", label: t.limitations(), children: <ul className="space-y-2 ps-5">{t.queryLimits().split("\n").map((limit) => <li key={limit}>{limit}</li>)}</ul> }]} />
    </Card>
  );
}
