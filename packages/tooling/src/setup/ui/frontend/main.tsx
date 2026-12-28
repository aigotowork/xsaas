/** @aiPurpose Bootstrap an independent React workspace with Ant Design, Pro Components and reduced-motion support. */
import "@ant-design/v5-patch-for-react-19";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App, ConfigProvider, theme } from "antd";
import enUS from "antd/es/locale/en_US";
import esES from "antd/es/locale/es_ES";
import zhCN from "antd/es/locale/zh_CN";
import {
  ProConfigProvider,
  enUSIntl,
  esESIntl,
  zhCNIntl,
} from "@ant-design/pro-components";
import { MotionConfig, useReducedMotion } from "motion/react";
import { WizardApp } from "./app.tsx";
import en from "./messages/en.json";
import es from "./messages/es.json";
import zh from "./messages/zh.json";
import "./styles.scss";

const COMPONENT_LOCALES = { en: enUS, es: esES, zh: zhCN };
const PRO_LOCALES = { en: enUSIntl, es: esESIntl, zh: zhCNIntl };
const COPIES = { en, es, zh };
const WIZARD_THEME = {
  colorPrimary: "#292524",
  colorLink: "#44403c",
  colorLinkHover: "#292524",
  colorTextSecondary: "#57534e",
  colorTextDescription: "#57534e",
  colorTextTertiary: "#57534e",
  colorWarningText: "#854d0e",
  colorError: "#b42318",
  colorSuccessText: "#166534",
  borderRadius: 10,
};
const DARK_WIZARD_THEME = {
  ...WIZARD_THEME,
  colorPrimary: "#c5b7a5",
  colorTextLightSolid: "#1c1917",
  colorLink: "#c5b7a5",
  colorLinkHover: "#e7e5e4",
  colorTextSecondary: "#a8a29e",
  colorTextDescription: "#a8a29e",
  colorTextTertiary: "#a8a29e",
  colorWarningText: "#facc15",
  colorError: "#ff7875",
  colorSuccessText: "#86efac",
};
const PANEL_TRANSITION = { duration: 0.18 };

function WizardHost() {
  const reducedMotion = useReducedMotion();
  const [locale, setLocale] = useState<keyof typeof COMPONENT_LOCALES>(
    navigator.language.startsWith("zh")
      ? "zh"
      : navigator.language.startsWith("es")
        ? "es"
        : "en",
  );
  const [dark, setDark] = useState(
    matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = COPIES[locale].brand;
  }, [locale]);
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    function update() {
      setDark(query.matches);
      document.documentElement.classList.toggle("dark", query.matches);
    }
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return (
    <ConfigProvider
      locale={COMPONENT_LOCALES[locale]}
      theme={{
        cssVar: true,
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: { ...(dark ? DARK_WIZARD_THEME : WIZARD_THEME), motion: !reducedMotion },
        components: {
          Tag: {
            colorSuccess: dark ? DARK_WIZARD_THEME.colorSuccessText : WIZARD_THEME.colorSuccessText,
            colorWarning: dark ? DARK_WIZARD_THEME.colorWarningText : WIZARD_THEME.colorWarningText,
            colorError: dark ? DARK_WIZARD_THEME.colorError : WIZARD_THEME.colorError,
          },
        },
      }}
    >
      <ProConfigProvider dark={dark} intl={PRO_LOCALES[locale]}>
        <MotionConfig reducedMotion="user" transition={PANEL_TRANSITION}>
          <App className="setup-host">
            <WizardApp locale={locale} onLocaleChange={setLocale} />
          </App>
        </MotionConfig>
      </ProConfigProvider>
    </ConfigProvider>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<WizardHost />);
}
