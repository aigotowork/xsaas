/** @aiPurpose Render explicit resource grants from the public catalog's audience projection. */
"use client";
import { clientApiScopeSummaryresourcesMessages, clientApiScopesMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useId } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Checkbox } from "@xsaas/ui/components/forms/checkbox.tsx";
import { FormDescription, FormItem, FormMessage, useFormField } from "@xsaas/ui/components/forms/form.tsx";
import { projectApiScopeResources } from "@xsaas/saas-server/runtime/operation/scope-summary.ts";
import type { ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";

/** @aiPurpose Describe a supplied grant without importing its catalog into the browser.
 * @aiUsage Internal credential forms pass their server-projected names and descriptions through this generic contract.
 */
/** @aiPurpose Offer independent read/write grants without inventing unsupported actions.
 * @aiUsage Bind inside a scopes FormField; supply the route's fixed teamId and replace the selected set on change.
 */
export function ScopePicker(props: ScopePickerProps) {
  return <FormItem><ResourceScopeMatrix {...props} /><FormMessage /></FormItem>;
}

function ResourceScopeMatrix({ teamId, selectedScopes, onChange, disabled = false }: ScopePickerProps) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const tResources = useMessages(clientApiScopeSummaryresourcesMessages);
  const tScopes = useMessages(clientApiScopesMessages);
  const { formDescriptionId, formMessageId, error } = useFormField();
  const titleId = useId();
  const resources = projectApiScopeResources({ teamId });
  const businessScopes = resources.filter((resource) => !resource.sensitive)
    .flatMap((resource) => resource.actions.map((action) => action.scope));
  const allBusinessSelected = businessScopes.every((scope) => selectedScopes.includes(scope));

  function toggleScope(scope: ApiScope): void {
    onChange(selectedScopes.includes(scope)
      ? selectedScopes.filter((value) => value !== scope)
      : [...selectedScopes, scope]);
  }

  function toggleBusinessScopes(): void {
    onChange(allBusinessSelected
      ? selectedScopes.filter((scope) => !businessScopes.includes(scope))
      : [...new Set([...selectedScopes, ...businessScopes])]);
  }

  return (
    <fieldset disabled={disabled} aria-labelledby={titleId} aria-describedby={`${formDescriptionId} ${formMessageId}`} aria-invalid={Boolean(error)} className="flex min-w-0 flex-col gap-3">
        <legend id={titleId} className="text-sm font-medium">{t.scopesLabel()}</legend>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{t.scopesSelectedCount({
            selected: selectedScopes.length,
            total: resources.flatMap((resource) => resource.actions).length,
          })}</span>
          <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={toggleBusinessScopes}>
            {allBusinessSelected ? t.clearBusinessScopes() : t.selectBusinessScopes()}
          </Button>
        </div>
        <FormDescription>{t.independentGrants()}</FormDescription>
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                <th scope="col" className="p-3 text-left">{t.resourceLabel()}</th>
                <th scope="col" className="p-3">{t.readLabel()}</th>
                <th scope="col" className="p-3">{t.writeLabel()}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {resources.map((resource) => {
                const resourceKey = resource.id as Parameters<typeof tResources.format>[0];
                const name = tResources.format.has(resourceKey) ? tResources.format(resourceKey) : resource.id;
                return (
                  <tr key={resource.id}>
                    <th scope="row" className="p-3 text-left font-medium">
                      {name}
                      {resource.sensitive ? <p className="mt-1 text-xs font-normal text-muted-foreground">{t.sensitiveGrant()}</p> : null}
                    </th>
                    {(["read", "write"] as const).map((action) => {
                      const grant = resource.actions.find((item) => item.action === action);
                      return (
                        <td key={action} className="p-3 text-center">
                          {grant ? <Checkbox
                            aria-label={t.format(action === "read" ? "readResource" : "writeResource", { resource: name })}
                            title={tScopes.format.has(grant.scope) ? tScopes.format(grant.scope) : grant.scope}
                            checked={selectedScopes.includes(grant.scope)}
                            disabled={disabled}
                            onCheckedChange={() => toggleScope(grant.scope)}
                            className="mx-auto"
                          /> : <span className="text-xs text-muted-foreground">{t.unsupportedAction()}</span>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
    </fieldset>
  );
}

interface ScopePickerProps {
  teamId?: string | null;
  selectedScopes: ApiScope[];
  onChange: (scopes: ApiScope[]) => void;
  disabled?: boolean;
}
