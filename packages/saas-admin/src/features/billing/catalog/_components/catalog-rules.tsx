/** @aiPurpose Explain native effects and pricing strategies without calculating a second rule engine. */
"use client";
import type { ReactNode } from "react";
import { Alert, Card, Space } from "antd";
import { ProDescriptions, ProTable } from "@ant-design/pro-components";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { CatalogDefinition, CatalogEntry, CatalogIdentity } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";
import type { PackageEffect, MeterDebit } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { catalogDetailHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";

/** @aiPurpose Present the exact released rules as typed business descriptions. @aiUsage Fixed-version detail, never a customer balance or quote. */
export function CatalogRules({
  definition,
  related,
  returnTo,
  locale,
}: {
  definition: CatalogDefinition;
  related: CatalogEntry[];
  returnTo: string;
  locale: string;
}) {
  function objectLink(identity: CatalogIdentity) {
    return (
      <Link href={catalogDetailHref({ identity, returnTo })}>
        {identity.id}@{identity.revision}
      </Link>
    );
  }
  function unit(identity: CatalogIdentity) {
    const target = related.find(
      (entry) =>
        entry.collection === identity.collection &&
        entry.id === identity.id &&
        entry.revision === identity.revision,
    )?.definition;
    return target && "unit" in target ? target.unit.id : "";
  }
  if ("price" in definition) {
    return <ProductRules definition={definition} objectLink={objectLink} locale={locale} />;
  }
  if (definition.kind === "package") {
    return <PackageRules definition={definition} objectLink={objectLink} unit={unit} />;
  }
  if (definition.kind === "meter") {
    return <MeterRules definition={definition} objectLink={objectLink} unit={unit} />;
  }
  return <DefinitionRules definition={definition} />;
}

function ProductRules({ definition, objectLink, locale }: { definition: Extract<CatalogDefinition, { price: unknown }>; objectLink: CatalogRuleReferences["objectLink"]; locale: string; }) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  const price = formatPrice({ amount: definition.price.amountMinor, currency: definition.price.currency, locale, trailingZeroes: true });
  return (
    <Card title={t.purchaseTerms()}>
      <ProDescriptions bordered column={{ xs: 1, sm: 2 }}>
        <ProDescriptions.Item label={t.kind()}>
          {t.format(definition.kind)}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.price()}>
          {price}
          {definition.price.interval && ` / ${t.format(definition.price.interval)}`}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.maximumQuantity()}>
          {definition.maximumQuantity}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.trialDays()}>
          {definition.trialDays ?? t.none()}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.packages()}>
          <Space wrap>
            {definition.packages.map((ref) => (
              <span key={`${ref.id}@${ref.revision}`}>
                {objectLink({ collection: "packages", ...ref })}
              </span>
            ))}
          </Space>
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.meters()}>
          <Space wrap>
            {definition.meters.length === 0
              ? t.none()
              : definition.meters.map((ref) => (
                  <span key={`${ref.id}@${ref.revision}`}>
                    {objectLink({ collection: "meters", ...ref })}
                  </span>
                ))}
          </Space>
        </ProDescriptions.Item>
      </ProDescriptions>
    </Card>
  );

}

function PackageRules({ definition, objectLink, unit }: { definition: Extract<CatalogDefinition, { kind: "package" }>; objectLink: CatalogRuleReferences["objectLink"]; unit: CatalogRuleReferences["unit"]; }) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  return (
    <Card title={t.effects()}>
      <ProTable<PackageEffect>
        rowKey="id"
        search={false}
        options={false}
        pagination={false}
        dataSource={definition.effects}
        scroll={{ x: 850 }}
        columns={[
          { title: t.effect(), dataIndex: "id" },
          { title: t.kind(), render: (_, effect) => t.format(effect.kind) },
          {
            title: t.to(),
            render: (_, effect) =>
              objectLink(
                effect.kind === "credit_grant"
                  ? { collection: "wallets", ...effect.wallet }
                  : { collection: "entitlements", ...effect.entitlement },
              ),
          },
          {
            title: t.amount(),
            render: (_, effect) =>
              effect.kind === "feature"
                ? t.enabled()
                : `${effect.amount} ${unit(effect.kind === "credit_grant" ? { collection: "wallets", ...effect.wallet } : { collection: "entitlements", ...effect.entitlement })}`,
          },
          {
            title: t.combination(),
            render: (_, effect) =>
              "mode" in effect ? t.format(effect.mode) : t.none(),
          },
          {
            title: t.validity(),
            render: (_, effect) =>
              effect.kind === "credit_grant" ? (
                <Space direction="vertical">
                  <span>{t.format(effect.eligibility)}</span>
                  <span>
                    {effect.schedule.kind === "payment_once"
                      ? t.payment_once()
                      : `${t.recurringGrant({ interval: t.format(effect.schedule.interval) })} · ${t.format(effect.schedule.anchor)}`}
                  </span>
                  <span>
                    {effect.expiry.kind === "after_days"
                      ? t.after_days({ days: effect.expiry.days })
                      : t.format(effect.expiry.kind)}
                  </span>
                </Space>
              ) : (
                t.format(effect.validity)
              ),
          },
        ]}
      />
      <Alert showIcon type="info" message={t.packageHelp()} />
    </Card>
  );

}

function MeterRules({ definition, objectLink, unit }: { definition: Extract<CatalogDefinition, { kind: "meter" }>; objectLink: CatalogRuleReferences["objectLink"]; unit: CatalogRuleReferences["unit"]; }) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  return (
    <Card title={t.meterRules()}>
      <ProDescriptions bordered column={{ xs: 1, sm: 2 }}>
        <ProDescriptions.Item label={t.scope()}>
          {definition.scope.kind === "resource"
            ? t.resourceScope({ type: definition.scope.resourceType })
            : t.workspaceScope()}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.usageUnit()}>
          {definition.usageUnit.id}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.maximumUsage()}>
          {definition.usageUnit.maximum}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.requiredFeatures()}>
          <Space wrap>
            {definition.requiredFeatures.length === 0
              ? t.none()
              : definition.requiredFeatures.map((ref) => (
                  <span key={`${ref.id}@${ref.revision}`}>
                    {objectLink({ collection: "entitlements", ...ref })}
                  </span>
                ))}
          </Space>
        </ProDescriptions.Item>
      </ProDescriptions>
      <Alert
        type="info"
        showIcon
        message={t.format(
          definition.debits.length === 0 ? "noDebits" : "simultaneousDebits",
        )}
        description={t.zeroUsage()}
      />
      <ProTable<MeterDebit>
        rowKey={(_, index) => String(index)}
        search={false}
        options={false}
        pagination={false}
        dataSource={definition.debits}
        columns={[
          { title: t.kind(), render: (_, debit) => t.format(debit.kind) },
          {
            title: t.to(),
            render: (_, debit) =>
              objectLink(
                debit.kind === "credit"
                  ? { collection: "wallets", ...debit.wallet }
                  : { collection: "entitlements", ...debit.entitlement },
              ),
          },
          {
            title: t.unit(),
            render: (_, debit) =>
              unit(
                debit.kind === "credit"
                  ? { collection: "wallets", ...debit.wallet }
                  : { collection: "entitlements", ...debit.entitlement },
              ),
          },
          {
            title: t.formula(),
            render: (_, debit) =>
              t.format(debit.strategy.kind, {
                amount: debit.strategy.amount,
                size:
                  debit.strategy.kind === "block" ? debit.strategy.size : 1,
              }),
          },
        ]}
      />
    </Card>
  );

}

function DefinitionRules({ definition }: { definition: Exclude<CatalogDefinition, { price: unknown } | { kind: "package" | "meter" }>; }) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  return (
    <Card title={t.definitionRules()}>
      <ProDescriptions bordered column={{ xs: 1, sm: 2 }}>
        <ProDescriptions.Item label={t.kind()}>
          {t.format(definition.kind)}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.scope()}>
          {definition.scope.kind === "resource"
            ? t.resourceScope({ type: definition.scope.resourceType })
            : t.workspaceScope()}
        </ProDescriptions.Item>
        {definition.kind !== "feature" && (
          <ProDescriptions.Item label={t.unit()}>
            {definition.unit.id} ·{" "}
            {t.unitMaximum({ maximum: definition.unit.maximum })}
          </ProDescriptions.Item>
        )}
        {definition.kind === "credit_wallet" ? (
          <ProDescriptions.Item label={t.consumption()}>
            {t.format(definition.consumption)}
          </ProDescriptions.Item>
        ) : (
          <ProDescriptions.Item label={t.combination()}>
            {t.format(definition.combination)}
          </ProDescriptions.Item>
        )}
        {definition.kind === "period_quota" && (
          <ProDescriptions.Item label={t.period()}>
            {t.format(definition.period.interval)} · {t.format(definition.period.anchor)}
          </ProDescriptions.Item>
        )}
      </ProDescriptions>
      {definition.kind === "credit_wallet" && (
        <Alert showIcon type="info" message={t.walletHelp()} />
      )}
    </Card>
  );
}

interface CatalogRuleReferences {
  objectLink: (identity: CatalogIdentity) => ReactNode;
  unit: (identity: CatalogIdentity) => string;
}
