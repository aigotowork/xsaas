/** @aiPurpose Exercise a real share-link candidate through password signup and trusted email verification. */
import { expect, test } from "vitest";
import { AUTH_COPY, createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { clickAppRole, expectAppPathname, expectAppToast, fillAppPlaceholder, getAppCookie, loadAppFrame, navigateAppFrame } from "./app-frame";
import { queryLocalD1, sqlStringLiteral, waitForLocalEmailUrl } from "./local-wrangler-state";
import { uniqueSuffix } from "./team-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { NAME_MIN_LENGTH } from "../../config/constants";

test("fixes share attribution at account creation and preserves it through first verification", async () => {
  const suffix = uniqueSuffix();
  const inviter = `promotion-inviter-${suffix}@example.com`;
  const invitee = `promotion-invitee-${suffix}@example.com`;
  const code = `invite-${suffix}`;
  await createVerifiedUserInLocalD1({ email: inviter });
  await signInWithPassword({ email: inviter, password: SEEDED_USER_PASSWORD });
  await queryLocalD1({ sql: `INSERT INTO promotion_referral_code (referralCodeId, userId, workspaceId, code, createdAt, revokedAt)
    SELECT ${sqlStringLiteral(`code-${suffix}`)}, u.id, t.id, ${sqlStringLiteral(code)}, ${Date.now()}, NULL
    FROM user u JOIN team t ON t.personalOwnerId = u.id WHERE u.email = ${sqlStringLiteral(inviter)};` });

  await loadAppFrame(`/r/${encodeURIComponent(code)}`);
  await expectAppPathname("/sign-up");
  const candidate = await getAppCookie("promotion_referral");
  expect(candidate).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(candidate).not.toBe(code);
  await fillAppPlaceholder(AUTH_COPY.Common.emailPlaceholder, invitee);
  await fillAppPlaceholder(AUTH_COPY.SignUp.firstNamePlaceholder, "N".repeat(Math.max(NAME_MIN_LENGTH, 3)));
  await fillAppPlaceholder(AUTH_COPY.SignUp.lastNamePlaceholder, "A".repeat(Math.max(NAME_MIN_LENGTH, 3)));
  await fillAppPlaceholder(AUTH_COPY.Common.passwordPlaceholder, "a".repeat(Math.max(PASSWORD_MIN_LENGTH, 24)));
  await clickAppRole("button", AUTH_COPY.SignUp.createAccountWithPassword);
  await expectAppPathname("/verify-email");
  const relationSql = `SELECT r.referralCode FROM promotion_registration r JOIN user u ON u.id = r.userId WHERE u.email = ${sqlStringLiteral(invitee)};`;
  expect(await queryLocalD1({ sql: relationSql })).toBe(code);
  const verification = await waitForLocalEmailUrl({ email: invitee, pathname: "/verify-email" });
  await navigateAppFrame(`${verification.pathname}${verification.search}`);
  await expectAppToast(AUTH_COPY.VerifyEmail.toastVerifySuccess);
  await expectAppPathname("/dashboard");
  expect(await queryLocalD1({ sql: relationSql })).toBe(code);
  expect(Number(await queryLocalD1({ sql: `SELECT r.verifiedAt FROM promotion_registration r JOIN user u ON u.id = r.userId WHERE u.email = ${sqlStringLiteral(invitee)};` }))).toBeGreaterThan(0);
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_registration r JOIN user u ON u.id = r.userId WHERE u.email = ${sqlStringLiteral(invitee)};` })).toBe("1");
}, scaleE2ETimeout(60_000));
