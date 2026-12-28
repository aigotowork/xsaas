import { identityContract } from "@xsaas/saas-server/contracts/browser/identity.ts";
import { expect, test } from "vitest";
import { expectAppOperationRefusal, clickAppRole, expectAppPathname, expectAppText, expectAppToast, expectNoAppText, fillAppPlaceholder, loadAppFrame, navigateAppFrame } from "./app-frame";
import { AUTH_COPY, createVerifiedUserInLocalD1, DEFAULT_MESSAGES, NON_DEFAULT_LOCALE, passwordMinLengthMessage, SEEDED_ADMIN_EMAIL, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD, signInSeededMember, signInWithPassword, tooShort } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";

test("shows sign-in password validation before submitting", async () => {
  await loadAppFrame("/sign-in?redirect=%2Fdashboard", { waitForNetworkIdle: true });

  await fillAppPlaceholder(AUTH_COPY.Common.emailPlaceholder, SEEDED_ADMIN_EMAIL);
  await fillAppPlaceholder(AUTH_COPY.Common.passwordPlaceholder, tooShort(PASSWORD_MIN_LENGTH));
  await clickAppRole("button", AUTH_COPY.SignIn.signInWithPassword);

  await expectAppText(passwordMinLengthMessage(PASSWORD_MIN_LENGTH), { exact: true });
});

test("redirects anonymous users away from protected settings", async () => {
  await loadAppFrame("/settings");

  await expectAppPathname("/sign-in");
});

test("shows a visible error toast for invalid credentials", async () => {
  await loadAppFrame("/sign-in?redirect=%2Fdashboard", { waitForNetworkIdle: true });

  await fillAppPlaceholder(AUTH_COPY.Common.emailPlaceholder, SEEDED_ADMIN_EMAIL);
  await fillAppPlaceholder(AUTH_COPY.Common.passwordPlaceholder, "wrongpass");
  await expectAppOperationRefusal({
    operation: identityContract.signIn, status: 401, code: "NOT_AUTHORIZED", reason: "Client.Auth.SignIn.errorInvalidCredentials",
    act: async () => {
    await clickAppRole("button", AUTH_COPY.SignIn.signInWithPassword);
  
    await expectAppToast(AUTH_COPY.SignIn.errorInvalidCredentials);
    },
  });
});

test.skipIf(!NON_DEFAULT_LOCALE)("signs a user in under their stored locale", async () => {
  const preferredLocale = NON_DEFAULT_LOCALE!;
  const email = `preferred-locale-${Date.now()}@example.com`;

  await createVerifiedUserInLocalD1({ email, idPrefix: "usr_locale", preferredLocale });

  // The form is on the default locale; the stored preference must move the target under its prefix.
  await signInWithPassword({
    email,
    password: SEEDED_USER_PASSWORD,
    redirectPath: "/dashboard",
    expectedPathname: localizedPathname({ pathname: "/dashboard", locale: preferredLocale }),
  });
});

test("sanitizes unsafe sign-in redirect targets", async () => {
  await signInSeededMember("https://evil.example/phishing", "/dashboard");

  await expectAppPathname("/dashboard");
  await expectAppText(DEFAULT_MESSAGES.Client.Sidebar.nav.dashboard, { exact: true });
});

test("signs in with the seeded password user", async () => {
  await signInSeededMember();

  await expectAppText(DEFAULT_MESSAGES.Client.Sidebar.nav.dashboard, { exact: true });
  const storedHash = await queryLocalD1({
    sql: `select a.password from auth_account a join user u on u.id = a.userId
      where a.providerId = 'credential' and u.email = ${sqlStringLiteral(SEEDED_MEMBER_EMAIL)} limit 1;`,
  });
  expect(storedHash).toMatch(/^pbkdf2-sha256\$100000\$/);
});

test("redirects signed-in users away from auth pages", async () => {
  await signInSeededMember();
  await navigateAppFrame("/sign-in?redirect=%2Fsettings", { waitForNetworkIdle: true });

  await expectAppPathname("/settings");
});

test("keeps non-admin users out of the admin area", async () => {
  await signInSeededMember("/admin", "/");

  await expectAppPathname("/");
  await expectNoAppText("User Management", { exact: true });
});
