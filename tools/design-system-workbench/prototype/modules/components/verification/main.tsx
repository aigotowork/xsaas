/** @aiPurpose Isolate component interactions from the shared shell while supplying resolved theme values. */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ComponentsModule } from "../index";
import type { WorkbenchModuleProps } from "../../../module-contract";
import "../../../preview.css";
import "@xsaas/ui/themes/ocean.theme.css";

function ComponentCheck() {
  const [mode, setMode] = useState<WorkbenchModuleProps["mode"]>("light");
  const [theme, setTheme] = useState("default");
  const [values, setValues] = useState(snapshot);
  const [token, setToken] = useState("");

  function update(next: { mode: WorkbenchModuleProps["mode"]; theme: string }) {
    document.documentElement.classList.toggle("dark", next.mode === "dark");
    document.documentElement.dataset.designTheme = next.theme;
    setMode(next.mode);
    setTheme(next.theme);
    setValues(snapshot());
  }

  return (
    <>
      <button type="button" onClick={() => update({ mode: mode === "light" ? "dark" : "light", theme })}>Harness mode: {mode}</button>
      <button type="button" onClick={() => update({ mode, theme: theme === "default" ? "ocean" : "default" })}>Harness theme: {theme}</button>
      <button type="button" onClick={() => setValues({ ...values, "--primary": "oklch(0.6 0.2 140)", "--popover": "oklch(0.8 0.04 140)" })}>Harness edit</button>
      <output aria-label="Selected token">{token}</output>
      <ComponentsModule mode={mode} values={values} onSelectToken={setToken} />
    </>
  );
}

function snapshot() {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(Array.from(css).filter((key) => key.startsWith("--")).map((key) => [key, css.getPropertyValue(key).trim()]));
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing component check root");
}
createRoot(root).render(<ComponentCheck />);
