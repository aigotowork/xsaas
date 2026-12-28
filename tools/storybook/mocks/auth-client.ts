/** @aiPurpose Keep OAuth and passkey calls inside typed Storybook spies instead of browser/network providers. */
import { fn } from "storybook/test";
import type { authClient as NativeClient } from "@xsaas/saas-server/modules/identity/auth/client.ts";

/** @aiPurpose Expose only the currently consumed browser auth capabilities. @aiUsage Configure individual typed spies in a story; the host resets them to refusal. */
export const authClient = {
  signIn: {
    social: fn<typeof NativeClient.signIn.social>(),
    passkey: fn<typeof NativeClient.signIn.passkey>(),
  },
  linkSocial: fn<typeof NativeClient.linkSocial>(),
  passkey: {
    addPasskey: fn<typeof NativeClient.passkey.addPasskey>(),
    deletePasskey: fn<typeof NativeClient.passkey.deletePasskey>(),
  },
  useListPasskeys: fn<typeof NativeClient.useListPasskeys>(),
};

/** @aiPurpose Clear auth responses and calls between stories. @aiUsage The preview hook invokes this before scene-specific configuration. */
export function resetAuthClient() {
  for (const effect of [authClient.signIn.social, authClient.signIn.passkey, authClient.linkSocial, authClient.passkey.addPasskey, authClient.passkey.deletePasskey]) {
    effect.mockReset().mockRejectedValue(new Error("Unconfigured Storybook auth effect"));
  }
  authClient.useListPasskeys.mockReset().mockImplementation(() => {
    throw new Error("Configure the passkey query fixture in story beforeEach");
  });
}
