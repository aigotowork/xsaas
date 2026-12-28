/** @aiPurpose Supply localized Ant Design tokens and application feedback across administration workspaces. */
"use client";

import "@ant-design/v5-patch-for-react-19";

import type { ReactNode } from "react";
import { App, ConfigProvider, theme, type ThemeConfig } from "antd";
// The package's locale shortcuts use CommonJS require, which is unavailable in Workers SSR.
import enUS from "antd/es/locale/en_US";
import esES from "antd/es/locale/es_ES";
import zhCN from "antd/es/locale/zh_CN";
import { ProConfigProvider, enUSIntl, esESIntl, zhCNIntl } from "@ant-design/pro-components";
import { useTheme } from "next-themes";
import { useIsClient } from "usehooks-ts";
import { useLocale } from "@xsaas/i18n/client.ts";
import { DEFAULT_LOCALE, isKnownLocale, LOCALE_DESCRIPTORS } from "@xsaas/app/config/i18n/config.ts";

const COMPONENT_LOCALES = { en: enUS, es: esES, zh: zhCN };
const PRO_LOCALES = { en: enUSIntl, es: esESIntl, zh: zhCNIntl };
const LIGHT_TOKENS = theme.getDesignToken({ algorithm: theme.defaultAlgorithm });
const DARK_TOKENS = theme.getDesignToken({ algorithm: theme.darkAlgorithm });

/** @aiPurpose Provide Ant Design locale, theme and application feedback. @aiUsage Wrap the full administration shell and business subtree. */
export function AdminConsoleProvider({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const { forcedTheme, resolvedTheme } = useTheme();
  const isClient = useIsClient();
  // The first browser render must match SSR; otherwise React retains the light CSS hash on reload.
  const dark = isClient && (forcedTheme ?? resolvedTheme) === "dark";
  const knownLocale = isKnownLocale(locale) ? locale : DEFAULT_LOCALE;
  const componentLocale = COMPONENT_LOCALES[knownLocale];
  const proLocale = PRO_LOCALES[knownLocale];
  return (
    <>
      <ConfigProvider
        locale={componentLocale}
        direction={LOCALE_DESCRIPTORS[knownLocale].direction}
        componentSize="middle"
        theme={consoleTheme(dark)}
      >
        <ProConfigProvider dark={dark} intl={proLocale}>
          <App>{children}</App>
        </ProConfigProvider>
      </ConfigProvider>
    </>
  );
}

function consoleColors(dark: boolean) {
  const tokens = dark ? DARK_TOKENS : LIGHT_TOKENS;
  const accentTextColor = dark ? tokens.blue8 : tokens.blue7;
  const accentTextHoverColor = dark ? tokens.blue9 : tokens.blue8;
  const accentTextActiveColor = dark ? tokens.blue10 : tokens.blue9;
  const errorTextColor = dark ? tokens.red8 : tokens.red7;
  const errorTextHoverColor = dark ? tokens.red9 : tokens.red8;
  const errorTextActiveColor = dark ? tokens.red10 : tokens.red9;
  return { tokens, accentTextColor, accentTextHoverColor, accentTextActiveColor, errorTextColor, errorTextHoverColor, errorTextActiveColor };
}

function consoleTheme(dark: boolean): ThemeConfig {
  const { tokens, accentTextColor, accentTextHoverColor, accentTextActiveColor, errorTextColor, errorTextHoverColor, errorTextActiveColor } = consoleColors(dark);
  return {
    // Native CSS classes consume the same resolved tokens as Ant Design components.
    cssVar: true,
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      borderRadius: 8,
      colorLink: tokens.blue8,
      colorLinkHover: tokens.blue9,
      colorLinkActive: tokens.blue10,
      // ProTable selection summaries consume tertiary text directly from the shared token.
      colorTextTertiary: tokens.colorTextSecondary,
      colorErrorText: errorTextColor,
      colorSuccessText: tokens.green8,
    },
    components: {
      Avatar: { colorTextPlaceholder: tokens.colorTextSecondary, colorTextLightSolid: tokens.colorBgContainer },
      Button: {
        // Loading remains readable while the native spinner and click guard express pending work.
        opacityLoading: 1,
        colorPrimary: dark ? tokens.blue6 : tokens.blue7,
        colorPrimaryHover: dark ? tokens.blue5 : tokens.blue8,
        colorPrimaryActive: dark ? tokens.blue4 : tokens.blue9,
        colorError: errorTextColor,
        colorErrorHover: errorTextHoverColor,
        colorErrorActive: errorTextActiveColor,
        // Filled danger buttons share this palette with danger text, so pair their foreground too.
        dangerColor: dark ? tokens.colorBgContainer : tokens.colorTextLightSolid,
      },
      Descriptions: { labelColor: tokens.colorTextSecondary },
      Empty: { colorTextDescription: tokens.colorTextSecondary },
      Form: {
        colorTextDescription: tokens.colorTextSecondary,
        colorError: errorTextColor,
        colorWarning: dark ? tokens.gold7 : tokens.gold9,
      },
      Menu: {
        itemSelectedColor: accentTextColor,
        subMenuItemSelectedColor: accentTextColor,
      },
      Select: { colorTextPlaceholder: tokens.colorTextSecondary, colorTextDisabled: tokens.colorTextSecondary },
      Table: { colorTextDisabled: tokens.colorTextSecondary },
      Tabs: {
        itemSelectedColor: accentTextColor,
        itemHoverColor: accentTextHoverColor,
        itemActiveColor: accentTextActiveColor,
      },
      Typography: { colorTextDescription: tokens.colorTextSecondary },
      Tag: {
        colorInfo: accentTextColor,
        colorSuccess: dark ? tokens.green7 : tokens.green8,
        colorWarning: dark ? tokens.gold7 : tokens.gold9,
        colorError: errorTextColor,
      },
    },
  };
}
