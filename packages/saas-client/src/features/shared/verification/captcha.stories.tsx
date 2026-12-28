/** @aiPurpose Exercise the real CAPTCHA deployment gate and validation feedback with an explicit inert challenge adapter. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { useForm } from "react-hook-form";
import type { ComponentProps } from "react";
import { Form, FormField, FormItem } from "@xsaas/ui/components/forms/form.tsx";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { publicConfigFixture } from "@xsaas/saas-client/runtime/public-config.fixture.ts";
import { Captcha } from "@xsaas/saas-client/features/shared/verification/captcha.tsx";

const meta = {
  title: "Runtime/Verification/Captcha",
  component: Captcha,
  args: { onSuccess: fn(), onExpire: fn(), onError: fn() },
  parameters: { docs: { description: { component: "The production deployment gate and field feedback. Storybook replaces only the external Turnstile widget with explicit completion/expiry/failure controls, so it never loads a challenge script or validates a real token. Native callback signatures and the real form context remain; Cloudflare and server token admission are outside this scene." } } },
  beforeEach() {
    const previous = usePublicConfigStore.getState();
    usePublicConfigStore.setState({ publicConfig: { ...publicConfigFixture, isTurnstileEnabled: true, turnstileSiteKey: "preview-site-key" } });
    return () => usePublicConfigStore.setState(previous);
  },
  render: (args) => <CaptchaForm {...args} />,
} satisfies Meta<typeof Captcha>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Demonstrate explicit callback completion, expiry and external refusal. @aiUsage All three transitions use the host's inert widget controls. */
export const ExplicitChallenge: Story = {
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const group = await canvas.findByRole("group", { name: "Preview challenge" });
    await userEvent.click(within(group).getByRole("button", { name: "Complete challenge" }));
    await expect(args.onSuccess).toHaveBeenCalledWith("storybook-challenge-token");
    await userEvent.click(within(group).getByRole("button", { name: "Expire challenge" }));
    await expect(args.onExpire).toHaveBeenCalledOnce();
    await userEvent.click(within(group).getByRole("button", { name: "Fail challenge" }));
    await expect(args.onError).toHaveBeenCalledWith("600000");
  },
};

/** @aiPurpose Expose server-provided validation feedback alongside an available challenge. @aiUsage The message is a synthetic service response, not application catalog copy. */
export const ValidationFailure: Story = {
  args: { validationError: "Preview challenge verification failed" },
  async play({ canvasElement }) {
    await expect(await within(canvasElement).findByText("Preview challenge verification failed")).toBeVisible();
    await expect(await within(canvasElement).findByRole("group", { name: "Preview challenge" })).toBeVisible();
  },
};

/** @aiPurpose Confirm disabled deployments render no challenge or effect. @aiUsage Preserves the native feature switch. */
export const DisabledDeployment: Story = {
  beforeEach() {
    usePublicConfigStore.setState({ publicConfig: publicConfigFixture });
  },
  async play({ canvasElement, args }) {
    await expect(within(canvasElement).queryByRole("group")).not.toBeInTheDocument();
    await expect(args.onSuccess).not.toHaveBeenCalled();
  },
};

function CaptchaForm(props: ComponentProps<typeof Captcha>) {
  const form = useForm({ defaultValues: { captchaToken: "" } });
  return <Form {...form}><FormField control={form.control} name="captchaToken" render={() => <FormItem className="p-6"><Captcha {...props} /></FormItem>} /></Form>;
}
