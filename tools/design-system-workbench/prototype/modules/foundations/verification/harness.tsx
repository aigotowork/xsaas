/** @aiPurpose Mount only foundations and recipes for scoped browser verification, without the shared shell. */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { FoundationsModule, TokenVisual } from "../index";
import { baseValues, styles, modes, type Style, type Mode } from "../catalog";
import * as api from "../catalog";
import { RecipesModule, recipeCoverage } from "../../recipes";
import "../../../preview.css";

Object.assign(window, { foundationApi: api, recipeCoverage });
const root = document.getElementById("root");
if (!root) {
  throw new Error("Verification root is missing");
}
createRoot(root).render(<Harness />);

function Harness() {
  const [style, setStyle] = useState<Style>("default");
  const [mode, setMode] = useState<Mode>("light");
  const [selected, setSelected] = useState("--primary");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const values = { ...baseValues({ style, mode }), ...overrides };
  const token = api.tokens.find((item) => item.name === selected) ?? api.tokens[0];
  return <main><h1>Foundations verification</h1><label>Style<select aria-label="test-style" value={style} onChange={(event) => setStyle(event.target.value as Style)}>{styles.map((name) => <option key={name}>{name}</option>)}</select></label><label>Mode<select aria-label="test-mode" value={mode} onChange={(event) => setMode(event.target.value as Mode)}>{modes.map((name) => <option key={name}>{name}</option>)}</select></label><output aria-label="selected-token">{selected}</output><label>定向样本值<input aria-label="定向样本值" value={values[selected]} onChange={(event) => setOverrides((current) => ({ ...current, [selected]: event.target.value }))} /></label><div data-testid="foundation-canvas" className={mode === "dark" ? "dark" : ""} data-design-theme={style} style={values}><FoundationsModule mode={mode} values={values} selectedToken={selected} onSelectToken={setSelected} /><aside aria-label="紧凑视觉检查器"><TokenVisual token={token} value={values[token.name]} compact /></aside><RecipesModule mode={mode} values={values} onSelectToken={setSelected} /></div></main>;
}
