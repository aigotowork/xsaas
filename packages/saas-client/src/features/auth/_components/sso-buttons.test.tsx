import React, { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";

import type { AuthProvider } from "@xsaas/app/config/contracts.ts";
import { resolveConfig } from "@xsaas/app/config/resolve.ts";
import { projectPublicConfig } from "@xsaas/app/config/public.ts";
import { REDIRECT_AFTER_SIGN_IN } from "@xsaas/app/config/constants.ts";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { clientAuthCommonMessages, type ClientAuthCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { getPathname } from "@xsaas/saas-client/runtime/navigation.tsx";

const runtime = vi.hoisted(() => ({
  states: [] as unknown[], cursor: 0, error: null as string | null, locale: "en" as Locale,
  messages: null as ClientAuthCommonMessages | null,
  providers: [] as AuthProvider[], signIn: vi.fn(), link: vi.fn(),
}));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => {
    const index = runtime.cursor++;
    if (!(index in runtime.states)) {
      runtime.states[index] = initial;
    }
    return [runtime.states[index], (value: unknown) => { runtime.states[index] = value; }];
  },
}));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-client/runtime/navigation.tsx")>(),
  useSearchParams: () => new URLSearchParams(runtime.error ? { error: runtime.error } : {}),
}));
vi.mock("@xsaas/saas-server/modules/identity/auth/client.ts", () => ({ authClient: { signIn: { social: runtime.signIn }, linkSocial: runtime.link } }));
vi.mock("@xsaas/i18n/client.ts", () => ({ useLocale: () => runtime.locale, useMessages: () => runtime.messages }));
vi.mock("@xsaas/saas-client/runtime/state/public-config.ts", () => ({
  usePublicConfigStore: (select: (state: unknown) => unknown) => select({ publicConfig: { authProviders: runtime.providers } }),
}));
vi.mock("@xsaas/ui/components/actions/button.tsx", () => ({ Button: "button" }));

const { default: SSOButtons } = await import("@xsaas/saas-client/features/auth/_components/sso-buttons.tsx");
const PROVIDERS: AuthProvider[] = [
  { id: "google", name: "Google", type: "social" },
  { id: "github", name: "GitHub", type: "social" },
  { id: "company", name: "Company SSO", type: "oidc" },
];

beforeEach(async () => {
  runtime.states = [];
  runtime.cursor = 0;
  runtime.error = null;
  runtime.locale = "en";
  runtime.providers = PROVIDERS;
  runtime.messages = await getMessages({ locale: "en", module: clientAuthCommonMessages });
  runtime.signIn.mockReset().mockResolvedValue({ data: { url: "https://identity.example.test" }, error: null });
  runtime.link.mockReset().mockResolvedValue({ data: { url: "https://identity.example.test" }, error: null });
});

function renderButtons(props: Parameters<typeof SSOButtons>[0] = {}) {
  runtime.cursor = 0;
  const tree = SSOButtons(props);
  const children = tree.props.children as ReactNode;
  const controls = React.Children.toArray(children).filter(React.isValidElement<{ onClick?: () => void; disabled?: boolean }>).filter((control) => control.type === "button");
  return { tree, controls, markup: renderToStaticMarkup(tree) };
}

test.each(LOCALES)("renders all provider names and starts sign-in with a localized destination in %s", async (locale) => {
  runtime.locale = locale;
  runtime.messages = await getMessages({ locale, module: clientAuthCommonMessages });
  const view = renderButtons({ isSignIn: true });
  for (const provider of PROVIDERS) {
    expect(view.markup).toContain(runtime.messages.signInWithProvider({ provider: provider.name }));
  }
  view.controls[2]?.props.onClick?.();
  expect(runtime.signIn).toHaveBeenCalledWith({
    provider: "company", callbackURL: getPathname({ href: REDIRECT_AFTER_SIGN_IN, locale }),
    errorCallbackURL: getPathname({ href: "/sign-in", locale }),
  });
  expect(runtime.link).not.toHaveBeenCalled();
});

test("linking is explicit, omits already linked accounts and returns to security settings", () => {
  runtime.locale = "es";
  const view = renderButtons({ mode: "link", linkedProviderIds: ["google", "company"] });
  expect(view.controls).toHaveLength(1);
  view.controls[0]?.props.onClick?.();
  const callbackURL = getPathname({ href: "/settings/security", locale: "es" });
  expect(runtime.link).toHaveBeenCalledWith({ provider: "github", callbackURL, errorCallbackURL: callbackURL });
  expect(runtime.signIn).not.toHaveBeenCalled();
});

test.each(["response", "network"])("a %s failure clears pending state and retains a translated recovery message", async (failure) => {
  if (failure === "network") {
    runtime.signIn.mockRejectedValue(new Error("private-network-details"));
  } else {
    runtime.signIn.mockResolvedValue({ error: { message: "private-provider-details" } });
  }
  renderButtons({ isSignIn: true }).controls[0]?.props.onClick?.();
  expect(renderButtons({ isSignIn: true }).controls.every((button) => button.props.disabled)).toBe(true);
  await vi.waitFor(() => {
    const view = renderButtons({ isSignIn: true });
    expect(view.markup).toContain(runtime.messages?.socialStartError({ provider: "Google" }));
    expect(view.controls.every((button) => !button.props.disabled)).toBe(true);
    expect(view.markup).not.toContain("private-");
  });
});

test.each(["account_not_linked", "email_does_not_match", "access_denied"])("callback refusal %s shows safe recovery copy", (error) => {
  runtime.error = error;
  const view = renderButtons({ isSignIn: true });
  const expected = error === "account_not_linked" ? runtime.messages?.socialAccountNotLinked()
    : error === "email_does_not_match" ? runtime.messages?.socialLinkConflict() : runtime.messages?.socialCallbackError();
  expect(view.markup).toContain(expected);
  expect(view.markup).toContain('role="alert"');
});

test("live disabled Google metadata removes its control while other providers remain", () => {
  const config = resolveConfig({ environment: {
    GOOGLE_CLIENT_ID: "google", GOOGLE_CLIENT_SECRET: "private-google", FEATURE_GOOGLE_LOGIN_ENABLED: "false",
    GITHUB_CLIENT_ID: "github", GITHUB_CLIENT_SECRET: "private-github",
  } });
  runtime.providers = [...projectPublicConfig({ config }).authProviders];
  const view = renderButtons({ isSignIn: true });
  expect(view.controls).toHaveLength(1);
  expect(view.markup).toContain(runtime.messages?.signInWithProvider({ provider: "GitHub" }));
  expect(view.markup).not.toContain("Google");
});
