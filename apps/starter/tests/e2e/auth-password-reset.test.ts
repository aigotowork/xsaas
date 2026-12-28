import { authenticationContract } from "@xsaas/saas-server/contracts/authentication/reset-password.ts";
import { identityContract } from "@xsaas/saas-server/contracts/browser/identity.ts";
import { test } from "vitest";
import { expectAppOperationRefusal, clickAppRole, expectAppPathnameStartsWith, expectAppText, expectAppToast, fillAppLabel, fillAppPlaceholder, loadAppFrame, navigateAppFrame } from "./app-frame";
import { AUTH_COPY, createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { waitForLocalEmailUrl } from "./local-wrangler-state";

test("keeps forgot-password responses enumeration-safe", async () => {
  await loadAppFrame("/forgot-password", { waitForNetworkIdle: true });

  await fillAppLabel({ label: AUTH_COPY.Common.emailLabel, value: "missing-user-e2e@example.com" });
  await clickAppRole("button", AUTH_COPY.ForgotPassword.sendInstructions);

  await expectAppToast(AUTH_COPY.ForgotPassword.toastSent);
  await expectAppText(AUTH_COPY.ForgotPassword.checkEmailTitle, { exact: true });
  await expectAppText(AUTH_COPY.ForgotPassword.checkEmailDescription, { exact: true });
});

test("resets a verified user's password and invalidates the reset token", async () => {
  const email = `password-reset-${Date.now()}@example.com`;
  const oldPassword = SEEDED_USER_PASSWORD;
  const newPassword = "new-password-strong";

  await createVerifiedUserInLocalD1({
    email,
    firstName: "Reset",
    lastName: "Account",
  });

  await loadAppFrame("/forgot-password", { waitForNetworkIdle: true });
  await fillAppLabel({ label: AUTH_COPY.Common.emailLabel, value: email });
  await clickAppRole("button", AUTH_COPY.ForgotPassword.sendInstructions);
  await expectAppToast(AUTH_COPY.ForgotPassword.toastSent);

  const resetUrl = await waitForLocalEmailUrl({
    email,
    pathname: "/reset-password",
  });

  await navigateAppFrame(`${resetUrl.pathname}${resetUrl.search}`, {
    waitForNetworkIdle: true,
  });

  await fillAppLabel({ label: AUTH_COPY.ResetPassword.newPasswordLabel, value: newPassword });
  await fillAppLabel({ label: AUTH_COPY.ResetPassword.confirmPasswordLabel, value: newPassword });
  await clickAppRole("button", AUTH_COPY.ResetPassword.submit);
  await expectAppToast(AUTH_COPY.ResetPassword.toastResetSuccess);
  await expectAppText(AUTH_COPY.ResetPassword.successTitle, { exact: true });

  await navigateAppFrame(`${resetUrl.pathname}${resetUrl.search}`, { waitForNetworkIdle: true });
  await fillAppLabel({ label: AUTH_COPY.ResetPassword.newPasswordLabel, value: newPassword });
  await fillAppLabel({ label: AUTH_COPY.ResetPassword.confirmPasswordLabel, value: newPassword });
  await expectAppOperationRefusal({
    operation: authenticationContract.resetPassword, status: 404, code: "NOT_FOUND", reason: "Client.Auth.ResetPassword.errorInvalidToken",
    act: async () => {
    await clickAppRole("button", AUTH_COPY.ResetPassword.submit);
    await expectAppToast(AUTH_COPY.ResetPassword.errorInvalidToken);
    },
  });

  await loadAppFrame("/sign-in?redirect=%2Fdashboard", { waitForNetworkIdle: true });
  await fillAppPlaceholder(AUTH_COPY.Common.emailPlaceholder, email);
  await fillAppPlaceholder(AUTH_COPY.Common.passwordPlaceholder, oldPassword);
  await expectAppOperationRefusal({
    operation: identityContract.signIn, status: 401, code: "NOT_AUTHORIZED", reason: "Client.Auth.SignIn.errorInvalidCredentials",
    act: async () => {
    await clickAppRole("button", AUTH_COPY.SignIn.signInWithPassword);
    await expectAppToast(AUTH_COPY.SignIn.errorInvalidCredentials);
    },
  });

  await signInWithPassword({
    email,
    password: newPassword,
  });
  await expectAppPathnameStartsWith("/dashboard");
});
