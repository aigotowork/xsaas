/** @aiPurpose Demonstrate independent grants, sensitive bulk exclusions and retained full-set scope edits. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useForm } from "react-hook-form";
import { expect, mocked, userEvent, within } from "storybook/test";
import { updateApiKeyAction } from "@xsaas/app/generated/browser/api-keys.ts";
import { Form, FormField } from "@xsaas/ui/components/forms/form.tsx";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientApiScopeSummaryresourcesMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { projectApiScopeResources } from "@xsaas/saas-server/runtime/operation/scope-summary.ts";
import type { ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { apiKeyDeliveryFixture, apiKeyFixture } from "@xsaas/saas-client/features/api-access/api-keys/api-key.fixture.ts";
import { EditApiKeyScopesDialog } from "@xsaas/saas-client/features/api-access/api-keys/permissions/edit-api-key-scopes-dialog.tsx";
import { ScopePicker } from "@xsaas/saas-client/features/api-access/api-keys/permissions/scope-picker.tsx";

const meta = {
  title: "Workspace/API access/Credential permissions",
  component: EditApiKeyScopesDialog,
  subcomponents: { ScopePicker },
  args: { apiKey: apiKeyFixture },
  parameters: { docs: { description: { component: "Real scope matrix inside its required FormField. Catalog projection owns audience and sensitive grants. Generated Actions are mocked in the root preview; this demonstrates UI replacement payloads rather than server authorization." } } },
  beforeEach() {
    mocked(updateApiKeyAction).mockReset().mockResolvedValue({ data: apiKeyDeliveryFixture });
  },
} satisfies Meta<typeof EditApiKeyScopesDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Select business grants without silently selecting credential-management grants. @aiUsage The real controlled picker retains independent read/write selections. */
export const BusinessGrants: Story = {
  render: () => <ScopeField />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: t.selectBusinessScopes() }));
    const resources = projectApiScopeResources();
    const businessCount = resources.filter((resource) => !resource.sensitive).flatMap((resource) => resource.actions).length;
    await expect(canvas.getAllByRole("checkbox", { checked: true })).toHaveLength(businessCount);
    const totalCount = resources.flatMap((resource) => resource.actions).length;
    await expect(canvas.getAllByRole("checkbox")).toHaveLength(totalCount);
    await expect(canvas.getAllByRole("checkbox", { checked: false })).toHaveLength(totalCount - businessCount);
    await userEvent.click(canvas.getByRole("button", { name: t.clearBusinessScopes() }));
    await expect(canvas.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
    const first = canvas.getAllByRole("checkbox")[0];
    first.focus();
    await userEvent.keyboard(" ");
    await expect(first).toBeChecked();
    await expect(canvas.getAllByRole("checkbox", { checked: true })).toHaveLength(1);
  },
};

/** @aiPurpose Project only team-usable grants from the native catalog. @aiUsage Shows unsupported resource actions without manufacturing checkboxes. */
export const TeamAudience: Story = {
  render: () => <ScopeField teamId="team-preview" />,
  async play({ canvasElement }) {
    const count = projectApiScopeResources({ teamId: "team-preview" }).flatMap((resource) => resource.actions).length;
    await expect(within(canvasElement).getAllByRole("checkbox")).toHaveLength(count);
  },
};

/** @aiPurpose Keep scope controls immutable during a pending operation. @aiUsage Disabled state uses the production fieldset and checkbox props. */
export const DisabledMatrix: Story = {
  render: () => <ScopeField disabled />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("group", { name: t.scopesLabel() })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: t.selectBusinessScopes() })).toBeDisabled();
    const checkboxes = canvas.getAllByRole("checkbox");
    for (const checkbox of checkboxes) {
      await expect(checkbox).toHaveAttribute("aria-disabled", "true");
      await expect(checkbox).toHaveAttribute("tabindex", "-1");
      await expect(checkbox).not.toBeChecked();
    }
    const first = checkboxes[0];
    await userEvent.click(first);
    first.focus();
    await userEvent.keyboard(" ");
    await expect(canvas.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
    await expect(canvas.getByText(t.scopesSelectedCount({ selected: 0, total: checkboxes.length }))).toBeVisible();
  },
};

/** @aiPurpose Retain a failed replacement, then submit the exact same complete grant set. @aiUsage Leaves the refusal visible until the user retries. */
export const RetryScopeReplacement: Story = {
  async beforeEach({ globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    mocked(updateApiKeyAction).mockResolvedValueOnce({ serverError: { code: "PRECONDITION_FAILED", message: t.toastUpdateScopesError() } });
  },
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const [t, resources] = await Promise.all([getMessages({ locale, module: clientSettingsApiKeysMessages }), getMessages({ locale, module: clientApiScopeSummaryresourcesMessages })]);
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.editScopes() }));
    const body = within(canvasElement.ownerDocument.body);
    const dialog = within(await body.findByRole("dialog", { name: t.editScopesDialogTitle() }));
    const read = dialog.getByRole("checkbox", { name: t.readResource({ resource: resources.members() }) });
    const write = dialog.getByRole("checkbox", { name: t.writeResource({ resource: resources.members() }) });
    await userEvent.click(read);
    await userEvent.click(write);
    await expect(dialog.getByRole("status")).toHaveTextContent(t.scopeChanges({ added: 1, removed: 1 }));
    await userEvent.click(dialog.getByRole("button", { name: t.saveScopes() }));
    await expect(await dialog.findByRole("alert")).toHaveTextContent(t.toastUpdateScopesError());
    await expect(read).not.toBeChecked();
    await expect(write).toBeChecked();
    await expect(updateApiKeyAction).toHaveBeenCalledWith({ params: { keyId: apiKeyFixture.id }, body: { scopes: ["members:write"] } });
    await userEvent.click(dialog.getByRole("button", { name: t.saveScopes() }));
    await expect(mocked(updateApiKeyAction).mock.calls[1]).toEqual(mocked(updateApiKeyAction).mock.calls[0]);
  },
};

/** @aiPurpose Keep the failed scope edit discoverable in another locale and dark mode. @aiUsage Reuses the same native Action boundary and grant matrix. */
export const ChineseDarkRetry: Story = { ...RetryScopeReplacement, globals: { locale: "zh", theme: "dark" } };

function ScopeField({ teamId, disabled }: { teamId?: string; disabled?: boolean }) {
  const form = useForm<{ scopes: ApiScope[] }>({ defaultValues: { scopes: [] } });
  return <Form {...form}><FormField control={form.control} name="scopes" render={({ field }) => <ScopePicker teamId={teamId} selectedScopes={field.value} onChange={field.onChange} disabled={disabled} />} /></Form>;
}
