/** @aiPurpose Exercise native credential creation, retained validation and one-time secret acknowledgement. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, spyOn, userEvent, waitFor, within } from "storybook/test";
import { Toaster } from "sonner";
import { createApiKeyAction } from "@xsaas/app/generated/browser/api-keys.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientCommonMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { apiKeyDeliveryFixture, apiKeyFixture, apiKeySecretFixture } from "@xsaas/saas-client/features/api-access/api-keys/api-key.fixture.ts";
import { ApiKeyCreationDialog } from "@xsaas/saas-client/features/api-access/api-keys/creation/api-key-creation-dialog.tsx";
import { ApiKeySecretPanel } from "@xsaas/saas-client/features/api-access/api-keys/creation/api-key-secret-panel.tsx";
import { ApiKeySecretReveal } from "@xsaas/saas-client/features/api-access/api-keys/creation/api-key-secret-reveal.tsx";
import { CreateApiKeyDialog } from "@xsaas/saas-client/features/api-access/api-keys/creation/create-api-key-dialog.tsx";
import { CreateApiKeyForm } from "@xsaas/saas-client/features/api-access/api-keys/creation/create-api-key-form.tsx";

const meta = {
  title: "Workspace/API access/Create credential",
  component: CreateApiKeyDialog,
  subcomponents: { ApiKeyCreationDialog, CreateApiKeyForm, ApiKeySecretReveal, ApiKeySecretPanel },
  decorators: [(Story) => <><Story /><Toaster /></>],
  parameters: { docs: { description: { component: "Production form and one-time delivery. Root preview mocks the generated Action module; responses use native serialized contracts. Clipboard is local and refresh uses the framework mock. This does not prove issuance, capacity enforcement or real provider access." } } },
  beforeEach() {
    const clipboard = spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    return () => clipboard.mockRestore();
  },
} satisfies Meta<typeof CreateApiKeyDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Keep invalid input mounted with an associated field error. @aiUsage Leaves the real invalid dialog open for the accessibility addon. */
export const Validation: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: t.createButton() }));
    const dialog = await body.findByRole("dialog", { name: t.createDialogTitle() });
    const fields = within(dialog);
    await userEvent.click(fields.getByRole("button", { name: t.createButton() }));
    await waitFor(() => expect(fields.getByRole("textbox", { name: t.nameLabel() })).toHaveAttribute("aria-invalid", "true"));
    await expect(createApiKeyAction).not.toHaveBeenCalled();
  },
};

/** @aiPurpose Save, copy and acknowledge the ephemeral secret, then reopen a clean draft. @aiUsage Escape cannot erase unsaved delivery and no secret survives acknowledgement. */
export const OneTimeDelivery: Story = {
  beforeEach() {
    mocked(createApiKeyAction).mockResolvedValue({ data: { secret: apiKeySecretFixture, key: apiKeyDeliveryFixture } });
  },
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const [t, common] = await Promise.all([getMessages({ locale, module: clientSettingsApiKeysMessages }), getMessages({ locale, module: clientCommonMessages })]);
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: t.createButton() });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = await body.findByRole("dialog", { name: t.createDialogTitle() });
    const fields = within(dialog);
    await userEvent.type(fields.getByRole("textbox", { name: t.nameLabel() }), apiKeyFixture.name);
    await userEvent.click(fields.getAllByRole("checkbox")[0]);
    await userEvent.click(fields.getByRole("button", { name: t.createButton() }));
    await body.findByRole("dialog", { name: t.secretTitle() });
    await userEvent.keyboard("{Escape}");
    await expect(fields.getByRole("button", { name: t.secretDone() })).toBeVisible();
    await userEvent.click(fields.getByRole("button", { name: t.copySecret() }));
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(apiKeySecretFixture);
    await fields.findByRole("button", { name: common.copied() });
    await userEvent.click(fields.getByRole("button", { name: t.secretDone() }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(canvasElement.ownerDocument.body.textContent).not.toContain(apiKeySecretFixture);
    await expect(createApiKeyAction).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Enter}");
    const fresh = await body.findByRole("dialog", { name: t.createDialogTitle() });
    await expect(within(fresh).getByRole("textbox", { name: t.nameLabel() })).toHaveValue("");
  },
};

/** @aiPurpose Retain the draft after a refused create and recover using the same input. @aiUsage Failure comes from a generated Action response, not a replacement form implementation. */
export const RetainedFailure: Story = {
  async beforeEach({ globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    mocked(createApiKeyAction).mockResolvedValue({ data: { secret: apiKeySecretFixture, key: apiKeyDeliveryFixture } })
      .mockResolvedValueOnce({ serverError: { code: "PRECONDITION_FAILED", message: t.toastCreateError() } });
  },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.createButton() }));
    const body = within(canvasElement.ownerDocument.body);
    const dialog = within(await body.findByRole("dialog", { name: t.createDialogTitle() }));
    await userEvent.type(dialog.getByRole("textbox", { name: t.nameLabel() }), apiKeyFixture.name);
    await userEvent.click(dialog.getAllByRole("checkbox")[0]);
    await userEvent.click(dialog.getByRole("button", { name: t.createButton() }));
    await expect(await dialog.findByRole("alert")).toHaveTextContent(t.toastCreateError());
    await expect(dialog.getByRole("textbox", { name: t.nameLabel() })).toHaveValue(apiKeyFixture.name);
    await userEvent.click(dialog.getByRole("button", { name: t.createButton() }));
    await body.findByRole("dialog", { name: t.secretTitle() });
    await expect(mocked(createApiKeyAction).mock.calls[1]).toEqual(mocked(createApiKeyAction).mock.calls[0]);
  },
};

/** @aiPurpose Demonstrate the reusable dialog/form/reveal contract outside the route wrapper. @aiUsage Uses the same Action response and exact public reveal as the production composition. */
export const ComposedDelivery: Story = { ...OneTimeDelivery, render: () => <CreationComposition /> };

/** @aiPurpose Demonstrate the secret-only slot used by alternate credential surfaces. @aiUsage The real generic dialog owns acknowledgement and clears the secret. */
export const SecretPanel: Story = { ...OneTimeDelivery, render: () => <CreationComposition plainSecret /> };

/** @aiPurpose Keep translated validation visible using dark tokens. @aiUsage Runs the same real field association in Spanish. */
export const SpanishDarkValidation: Story = { ...Validation, globals: { locale: "es", theme: "dark" } };

/** @aiPurpose Prove an unconfigured scene refuses the Action and inherits no previous success or calls. @aiUsage Uses the host's default refusal without configuring or calling the Action outside the real form. */
export const HostDefaultRefusal: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    await expect(createApiKeyAction).not.toHaveBeenCalled();
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.createButton() }));
    const body = within(canvasElement.ownerDocument.body);
    const dialog = within(await body.findByRole("dialog", { name: t.createDialogTitle() }));
    await userEvent.type(dialog.getByRole("textbox", { name: t.nameLabel() }), apiKeyFixture.name);
    await userEvent.click(dialog.getAllByRole("checkbox")[0]);
    await userEvent.click(dialog.getByRole("button", { name: t.createButton() }));
    await dialog.findByRole("alert");
    await expect(createApiKeyAction).toHaveBeenCalledTimes(1);
    await expect(mocked(createApiKeyAction).mock.results[0]?.value).resolves.toMatchObject({ serverError: { code: "SCENARIO_REFUSAL" } });
    await expect(dialog.getByRole("textbox", { name: t.nameLabel() })).toHaveValue(apiKeyFixture.name);
    await expect(body.queryByRole("dialog", { name: t.secretTitle() })).not.toBeInTheDocument();
  },
};

function CreationComposition({ plainSecret = false }: { plainSecret?: boolean }) {
  const t = useMessages(clientSettingsApiKeysMessages);
  return <ApiKeyCreationDialog triggerLabel={t.createButton()}
    renderForm={({ onCreated, onPendingChange }) => <CreateApiKeyForm onCreated={onCreated} onPendingChange={onPendingChange} />}
    renderSecret={({ secret, key, onDone }) => plainSecret
      ? <ApiKeySecretPanel secret={secret} title={t.secretTitle()} description={t.secretDescription()} onDone={onDone} />
      : <ApiKeySecretReveal secret={secret} apiKey={key} onDone={onDone} />}
  />;
}
