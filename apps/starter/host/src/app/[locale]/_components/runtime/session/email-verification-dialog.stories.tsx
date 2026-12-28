/** @aiPurpose Exercise real deferred verification feedback against an inert generated email Action. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { Toaster, toast } from "sonner";
import { sendVerificationAction } from "@xsaas/app/generated/actions/identity.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAuthEmailVerificationDialogMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { EmailVerificationDialog } from "./email-verification-dialog";
import { SessionFeedback } from "./session-feedback";

const verification = mocked(sendVerificationAction);
const session: CookieSession = {
  kind: "cookie", id: "preview-session", userId: "preview-user",
  createdAt: new Date("2026-01-01T00:00:00Z").getTime(), expiresAt: new Date("2100-01-01T00:00:00Z").getTime(),
  user: {
    id: "preview-user", email: "preview@example.test", firstName: "Preview", lastName: "Member", role: ROLES_ENUM.USER,
    emailVerified: false, emailVerifiedAt: null, avatar: null, preferredLocale: DEFAULT_LOCALE,
    createdAt: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date("2026-01-01T00:00:00Z"), bannedAt: null,
  },
};

const meta = {
  title: "Runtime/Session/Email verification",
  component: EmailVerificationDialog,
  subcomponents: { SessionFeedback },
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: "/dashboard" } },
    docs: { description: { component: "Production verification feedback, including the lazy root composition. A synthetic cookie session and the Storybook-only generated Action spy replace authentication/email delivery. Scenes restore the session store and dismiss only their own leftover toast on teardown; Worker admission, email receipt and cooldown expiry are outside this evidence." } },
  },
  beforeEach() {
    const previous = useSessionStore.getState();
    useSessionStore.setState({ session, isLoading: false });
    return () => {
      useSessionStore.setState(previous);
      toast.dismiss();
    };
  },
  render: () => <><EmailVerificationDialog /><Toaster /></>,
} satisfies Meta<typeof EmailVerificationDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify resend delivery feedback and the immediate repeat guard. @aiUsage Leaves the real modal/cooldown visible for accessibility checks. */
export const ResendAndCooldown: Story = {
  beforeEach() {
    verification.mockResolvedValue({ data: { success: true } });
  },
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const msg = await getMessages({ locale, module: clientAuthEmailVerificationDialogMessages });
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: msg.title() });
    await expect(dialog).toHaveTextContent(session.user.email ?? "");
    const resend = within(dialog).getByRole("button", { name: msg.resend() });
    await userEvent.click(resend);
    await waitFor(() => expect(verification).toHaveBeenCalledTimes(1));
    const cooldown = await within(dialog).findByRole("button", { name: msg.cooldown() });
    await expect(cooldown).toBeDisabled();
    await expect(await body.findByText(msg.toastSent())).toBeVisible();
    await userEvent.keyboard("{Enter}[Space]");
    await expect(cooldown).toBeDisabled();
    await expect(verification).toHaveBeenCalledTimes(1);
    await userEvent.tab();
    await expect(cooldown).not.toHaveFocus();
  },
};

/** @aiPurpose Demonstrate reset isolation after a successful delivery scene. @aiUsage Uses the host's default refusal without supplying any response override. */
export const HostDefaultRefusal: Story = {
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const msg = await getMessages({ locale, module: clientAuthEmailVerificationDialogMessages });
    const body = within(canvasElement.ownerDocument.body);
    await expect(verification).not.toHaveBeenCalled();
    const dialog = await body.findByRole("dialog", { name: msg.title() });
    await userEvent.click(within(dialog).getByRole("button", { name: msg.resend() }));
    await waitFor(() => expect(verification).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: msg.resend() })).toBeEnabled());
    await expect(within(dialog).queryByRole("button", { name: msg.cooldown() })).not.toBeInTheDocument();
    await expect(verification.mock.results[0]?.value).resolves.toMatchObject({ serverError: { code: "SCENARIO_REFUSAL" } });
  },
};

/** @aiPurpose Keep resend available when the email service refuses the request. @aiUsage Failure is synthetic; the real Action hook and toast/error UI handle it. */
export const RefusalAllowsRetry: Story = {
  beforeEach() {
    verification.mockResolvedValue({ serverError: { code: "SCENARIO_REFUSAL", message: "Preview email service unavailable" } });
  },
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const msg = await getMessages({ locale, module: clientAuthEmailVerificationDialogMessages });
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: msg.title() });
    await userEvent.click(within(dialog).getByRole("button", { name: msg.resend() }));
    await expect(await body.findByText("Preview email service unavailable")).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: msg.resend() })).toBeEnabled();
    await expect(verification).toHaveBeenCalledTimes(1);
  },
};

/** @aiPurpose Verify the root's real deferred composition reaches the same feedback. @aiUsage Uses the existing lazy component, not a copied dialog. */
export const DeferredFeedback: Story = {
  ...ResendAndCooldown,
  globals: { theme: "dark" },
  render: () => <><SessionFeedback /><Toaster /></>,
};

/** @aiPurpose Confirm verified sessions suppress the reminder and email effect. @aiUsage This deliberately has no modal. */
export const VerifiedSession: Story = {
  beforeEach() {
    useSessionStore.setState({ session: { ...session, user: { ...session.user, emailVerified: true } } });
  },
  async play({ canvasElement }) {
    await expect(within(canvasElement.ownerDocument.body).queryByRole("dialog")).not.toBeInTheDocument();
    await expect(verification).not.toHaveBeenCalled();
  },
};

/** @aiPurpose Keep verification pages usable without a reminder overlay. @aiUsage Uses the native router parameter and an unverified session. */
export const BypassVerificationPage: Story = {
  ...VerifiedSession,
  beforeEach() {
    useSessionStore.setState({ session });
  },
  parameters: { nextjs: { appDirectory: true, navigation: { pathname: "/verify-email" } } },
};
