/** @aiPurpose Demonstrate real authentication feedback, configured provider states and safe initiation failures. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, mocked, userEvent, within } from "storybook/test";
import type { AuthProvider } from "@xsaas/app/config/contracts.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAuthCommonMessages, clientAuthForgotPasswordMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { authClient } from "@xsaas/saas-server/modules/identity/auth/client.ts";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { AuthStatusCard } from "@xsaas/saas-client/features/auth/_components/auth-status-card.tsx";
import { SeparatorWithText } from "@xsaas/saas-client/features/auth/_components/separator-with-text.tsx";
import SSOButtons from "@xsaas/saas-client/features/auth/_components/sso-buttons.tsx";

const providers: AuthProvider[] = [
  { id: "google", name: "Google", type: "social" },
  { id: "github", name: "GitHub", type: "social" },
  { id: "preview-oidc", name: "Workspace identity", type: "oidc" },
];
const returnToSignIn = fn();

const meta = {
  title: "Workspace/Authentication/Shared feedback",
  component: SSOButtons,
  subcomponents: { AuthStatusCard, SeparatorWithText },
  args: { providers, isSignIn: true },
  parameters: { docs: { description: { component: "Production auth chrome and provider controls. Provider labels are fixture configuration; catalog copy is shared with the app. Root preview mocks authClient initiation so no provider request or redirect occurs. Native sign-in/session/admission is outside this story." } } },
  beforeEach() {
    const previousConfig = usePublicConfigStore.getState().publicConfig;
    usePublicConfigStore.setState({ publicConfig: null });
    mocked(authClient.signIn.social).mockReset().mockRejectedValue(new Error("Preview provider unavailable"));
    mocked(authClient.linkSocial).mockReset().mockRejectedValue(new Error("Preview provider unavailable"));
    returnToSignIn.mockClear();
    return () => usePublicConfigStore.setState({ publicConfig: previousConfig });
  },
} satisfies Meta<typeof SSOButtons>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Recover from a failed provider start without leaving disabled controls. @aiUsage Both attempts stop at the authClient mock boundary. */
export const ProviderFailure: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAuthCommonMessages });
    const canvas = within(canvasElement);
    const provider = providers[0];
    const button = canvas.getByRole("button", { name: t.signInWithProvider({ provider: provider.name }) });
    button.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await canvas.findByRole("alert")).toHaveTextContent(t.socialStartError({ provider: provider.name }));
    await expect(button).toBeEnabled();
    await userEvent.click(button);
    await expect(authClient.signIn.social).toHaveBeenCalledTimes(2);
    await expect(authClient.linkSocial).not.toHaveBeenCalled();
  },
};

/** @aiPurpose Filter linked identities and use the separate explicit account-linking operation. @aiUsage The failure preserves the remaining provider action for recovery. */
export const LinkExistingAccount: Story = {
  args: { mode: "link", linkedProviderIds: [providers[0].id] },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAuthCommonMessages });
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: t.linkProvider({ provider: providers[0].name }) })).not.toBeInTheDocument();
    const provider = providers[1];
    await userEvent.click(canvas.getByRole("button", { name: t.linkProvider({ provider: provider.name }) }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(t.socialStartError({ provider: provider.name }));
    await expect(authClient.linkSocial).toHaveBeenCalledWith(expect.objectContaining({ provider: provider.id }));
    await expect(authClient.signIn.social).not.toHaveBeenCalled();
  },
};

/** @aiPurpose Show configuration still loading before provider availability is known. @aiUsage The public config store is restored after each story. */
export const LoadingProviders: Story = { args: { providers: undefined } };

/** @aiPurpose Respect an intentionally empty configured provider list. @aiUsage Password and recovery paths remain owned by their actual pages. */
export const ProvidersDisabled: Story = {
  args: { providers: [] },
  async play({ canvasElement }) {
    await expect(within(canvasElement).queryAllByRole("button")).toHaveLength(0);
  },
};

/** @aiPurpose Explain a callback conflict through the native read-only URL contract. @aiUsage Storybook supplies query state; no callback endpoint is invoked. */
export const CallbackConflict: Story = {
  parameters: { nextjs: { navigation: { query: { error: "account_not_linked" } } } },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAuthCommonMessages });
    await expect(within(canvasElement).getByRole("alert")).toHaveTextContent(t.socialAccountNotLinked());
  },
};

/** @aiPurpose Keep neutral recovery confirmation and its action understandable. @aiUsage The callback spy marks the page-owned navigation boundary. */
export const RecoveryConfirmation: Story = {
  render: () => <RecoveryConfirmationCard />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAuthCommonMessages });
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.backToSignIn() }));
    await expect(returnToSignIn).toHaveBeenCalledTimes(1);
  },
};

/** @aiPurpose Separate provider and password methods with the app's translated separator. @aiUsage Uses the real separator rather than a duplicate preview implementation. */
export const MethodSeparator: Story = { render: () => <AuthMethodSeparator /> };

/** @aiPurpose Preserve readable provider failure feedback in Spanish dark mode. @aiUsage Reuses the same controlled provider boundary and keyboard interaction. */
export const SpanishDarkFailure: Story = { ...ProviderFailure, globals: { locale: "es", theme: "dark" } };

function RecoveryConfirmationCard() {
  const forgot = useMessages(clientAuthForgotPasswordMessages);
  const common = useMessages(clientAuthCommonMessages);
  return <AuthStatusCard title={forgot.checkEmailTitle()} description={forgot.checkEmailDescription()} actionLabel={common.backToSignIn()} onAction={returnToSignIn} />;
}

function AuthMethodSeparator() {
  const t = useMessages(clientAuthCommonMessages);
  return <SeparatorWithText>{t.or()}</SeparatorWithText>;
}
