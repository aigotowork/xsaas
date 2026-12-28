"use client";
import { clientDashboardBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useState } from "react";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { toast } from "sonner";
import { RemoveIcon as Minus, AddIcon as Plus } from "@xsaas/ui/assets/families/icons/actions.ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { TEAM_ADDONS, TEAM_ADDON_IDS, getAddonAmount, getAddonMaxQuantity, type TeamAddonId, type TeamAddonQuantities } from "@xsaas/app/config/constants/addons.ts";
import type { BillingInterval } from "@xsaas/app/config/constants/plans.ts";
import { getStripeSubscriptionTransitionPolicy } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { updateAddonQuantityAction } from "@xsaas/app/generated/browser/billing.ts";

import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";
import { isWorkspaceAddonAvailable } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";

interface AddonCardsProps {
  workspaceKind?: WorkspaceKind;
  teamId: string;
  // Add-on units currently on the subscription (the reconciled team-row snapshot).
  addons: TeamAddonQuantities;
  // Billing interval of the current subscription; add-on prices must match it.
  currentInterval: BillingInterval | null;
  status: string | null;
  cancelAtPeriodEnd: boolean;
  canManage: boolean;
}

/** @aiPurpose Display configured workspace add-ons and submit authorized quantity changes.
 * @aiUsage Supply the native subscription snapshot and billing permission; no provider reads run during render. */
export function AddonCards({
  teamId,
  workspaceKind = "shared",
  addons,
  currentInterval,
  status,
  cancelAtPeriodEnd,
  canManage,
}: AddonCardsProps) {
  const t = useMessages(clientDashboardBillingMessages);
  const router = useRouter();

  const { execute, isExecuting } = useAction(updateAddonQuantityAction, {
    onSuccess: () => {
      toast.success(t.addonUpdated());
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError?.message ?? t.errorPaymentProvider()),
  });

  const visibleAddonIds = TEAM_ADDON_IDS.filter((id) =>
    isWorkspaceAddonAvailable({ kind: workspaceKind, limits: TEAM_ADDONS[id].limits }) || (addons[id] ?? 0) > 0
  );

  if (!visibleAddonIds.length) {
    return null;
  }

  const hasPaidAccess = Boolean(getStripeSubscriptionTransitionPolicy(status)?.grantsPaidAccess);
  // A subscription already ending should not take on new recurring items.
  const canEdit = canManage && hasPaidAccess && !cancelAtPeriodEnd;

  return (
    <div>
      <h2 className="text-2xl font-semibold">{t.addonsTitle()}</h2>
      <p className="mt-1 text-muted-foreground">{t.addonsSubtitle()}</p>
      {!hasPaidAccess && (
        <p className="mt-2 text-sm text-muted-foreground">{t.addonsRequirePaidPlan()}</p>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {visibleAddonIds.map((addonId) => (
          <AddonCard
            key={addonId}
            addonId={addonId}
            workspaceKind={workspaceKind}
            canPurchase={isWorkspaceAddonAvailable({ kind: workspaceKind, limits: TEAM_ADDONS[addonId].limits })}
            active={addons[addonId] ?? 0}
            interval={currentInterval ?? "month"}
            canEdit={canEdit}
            isExecuting={isExecuting}
            onUpdate={(quantity) => execute({ teamId, addonId, quantity })}
          />
        ))}
      </div>
    </div>
  );
}

interface AddonCardProps {
  workspaceKind: WorkspaceKind;
  canPurchase: boolean;
  addonId: TeamAddonId;
  // Units currently on the subscription.
  active: number;
  interval: BillingInterval;
  canEdit: boolean;
  isExecuting: boolean;
  onUpdate: (quantity: number) => void;
}

function AddonCard({ addonId, workspaceKind, canPurchase, active, interval, canEdit, isExecuting, onUpdate }: AddonCardProps) {
  const t = useMessages(clientDashboardBillingMessages);
  const locale = useLocale();
  const addon = TEAM_ADDONS[addonId];
  const unitAmount = getAddonAmount({ addon, interval });

  // Marketing copy is optional per add-on, mirroring the plans' planContent.
  // TeamAddonId is editable data; the cast stays within add-on copy, and has()
  // still guards the actual lookup for IDs without a description.
  const descriptionKey = `${addonId}.description` as Parameters<typeof t.addonContent.format>[0];
  const description = workspaceKind !== "personal" && t.addonContent.format.has(descriptionKey)
    ? t.addonContent.format(descriptionKey)
    : null;

  return (
    <Card className={active > 0 ? "border-primary" : undefined}>
      <CardHeader className="space-y-2">
        <div className="flex items-center justify-between">
          <CardTitle>{addon.name}</CardTitle>
          {active > 0 && (
            <Badge variant="secondary">{t.addonActiveBadge( { quantity: active })}</Badge>
          )}
        </div>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        <div className="text-3xl font-bold">
          {t.addonUnitPrice.rich({
            price: formatPrice({ amount: unitAmount, currency: addon.currency, locale }),
            interval,
            period: (chunks) => <span className="text-base font-normal text-muted-foreground">{chunks}</span>,
          })}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <AddonQuantityEditor
          addon={addon}
          workspaceKind={workspaceKind}
          canPurchase={canPurchase}
          active={active}
          interval={interval}
          canEdit={canEdit}
          isExecuting={isExecuting}
          onUpdate={onUpdate}
        />
      </CardContent>
    </Card>
  );
}

function AddonQuantityEditor({ addon, workspaceKind, canPurchase, active, interval, canEdit, isExecuting, onUpdate }: AddonQuantityEditorProps) {
  const t = useMessages(clientDashboardBillingMessages);
  const [quantity, setQuantity] = useState(active);
  const maxQuantity = getAddonMaxQuantity(addon);
  const isDirty = quantity !== active;

  return (
    <>
      {canPurchase && (
        <AddonQuantityControls
          quantity={quantity}
          maxQuantity={maxQuantity}
          disabled={!canEdit || isExecuting}
          onChange={setQuantity}
        />
      )}

      {canEdit && !canPurchase && (
        <Button className="w-full" disabled={isExecuting} onClick={() => onUpdate(0)}>{t.addonRemove()}</Button>
      )}

      <AddonQuantitySummary addon={addon} workspaceKind={workspaceKind} quantity={quantity} interval={interval} />

      {canEdit && canPurchase && isDirty && (
        <AddonUpdateButton active={active} quantity={quantity} isExecuting={isExecuting} onUpdate={onUpdate} />
      )}
    </>
  );
}

function AddonQuantityControls({ quantity, maxQuantity, disabled, onChange }: AddonQuantityControlsProps) {
  const t = useMessages(clientDashboardBillingMessages);
  return (
    <div className="flex items-center gap-3">
      <Button
        variant="outline"
        size="icon"
        aria-label={t.addonDecrease()}
        disabled={disabled || quantity <= 0}
        onClick={() => onChange(quantity - 1)}
      >
        <Minus className="h-4 w-4" />
      </Button>
      <span className="min-w-8 text-center text-lg font-semibold tabular-nums">{quantity}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t.addonIncrease()}
        disabled={disabled || quantity >= maxQuantity}
        onClick={() => onChange(quantity + 1)}
      >
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  );
}

function AddonUpdateButton({ active, quantity, isExecuting, onUpdate }: AddonUpdateButtonProps) {
  const t = useMessages(clientDashboardBillingMessages);
  const label = active === 0 ? "addonAdd" : quantity === 0 ? "addonRemove" : "addonUpdate";
  return <Button className="w-full" disabled={isExecuting} onClick={() => onUpdate(quantity)}>{t.format(label)}</Button>;
}

function AddonQuantitySummary({ addon, workspaceKind, quantity, interval }: AddonQuantitySummaryProps) {
  const t = useMessages(clientDashboardBillingMessages);
  const locale = useLocale();
  if (quantity <= 0) {
    return null;
  }

  // The draft quantity drives both granted capacity and the recurring price preview.
  const unitAmount = getAddonAmount({ addon, interval });
  const { seats: grantedSeats, projects: grantedProjects } = getAddonCapacity({ addon, quantity });
  const summary = [
    workspaceKind !== "personal" && grantedSeats > 0 ? t.addonSeatsGrant( { seats: grantedSeats }) : null,
    grantedProjects > 0 ? t.addonProjectsGrant( { projects: grantedProjects }) : null,
    t.recurringPrice.markup({
      price: formatPrice({ amount: unitAmount * quantity, currency: addon.currency, locale }),
      interval,
      period: (chunks) => chunks,
    }),
  ].filter(Boolean).join(" · ");

  return <p className="text-sm text-muted-foreground">{summary}</p>;
}

function getAddonCapacity({ addon, quantity }: Pick<AddonQuantitySummaryProps, "addon" | "quantity">) {
  return {
    seats: (addon.limits?.seats ?? 0) * quantity,
    projects: (addon.limits?.projects ?? 0) * quantity,
  };
}

interface AddonQuantityEditorProps extends Omit<AddonCardProps, "addonId"> {
  addon: (typeof TEAM_ADDONS)[TeamAddonId];
}

interface AddonQuantitySummaryProps {
  addon: (typeof TEAM_ADDONS)[TeamAddonId];
  workspaceKind: WorkspaceKind;
  quantity: number;
  interval: BillingInterval;
}

interface AddonQuantityControlsProps {
  quantity: number;
  maxQuantity: number;
  disabled: boolean;
  onChange: (quantity: number) => void;
}

interface AddonUpdateButtonProps {
  active: number;
  quantity: number;
  isExecuting: boolean;
  onUpdate: (quantity: number) => void;
}
