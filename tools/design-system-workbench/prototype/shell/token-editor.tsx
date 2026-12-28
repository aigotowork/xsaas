/** @aiPurpose Edit a token through its visual result, unit-aware controls and exact CSS input. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { UndoIcon as RotateCcw } from "@xsaas/ui/assets/families/icons/actions.ts";
import { TokenVisual } from "../modules/foundations";
import type { Mode, Token } from "../modules/foundations/catalog";

/** @aiPurpose Inspect one token without applying invalid input to the canvas.
 * @aiUsage Supply the active variable context and draft validator; visual controls create explicit overrides. */
export function TokenEditor({ token, value, values, mode, changed, invalid, onApply, onValidity, onReset, onSelectToken, validate }: TokenEditorProps) {
  const [input, setInput] = useState(invalid?.value ?? value);
  const numeric = token.kind === "length" || token.kind === "radius";
  const { probe, pixels, hex } = useTokenProbe({ token, numeric, value, values });
  useEffect(() => { setInput(invalid?.value ?? value); }, [invalid?.value, value]);

  function edit(next: string) {
    const issue = validate(next);
    setInput(next);
    onValidity(issue ? { message: issue, value: next } : null);
    if (!issue) {
      onApply(next);
    }
  }

  return (
    <section className="workbench-editor" aria-label="当前 token">
      <div className="workbench-editor-title"><h2>{token.name}</h2><button type="button" onClick={onReset} aria-label="重置当前 token" title="重置"><RotateCcw /></button></div>
      <div className={"workbench-token-preview " + (mode === "dark" ? "dark" : "")} style={values}>
        <TokenVisual token={token} value={value} compact />
        <span ref={probe} className="workbench-value-probe" aria-hidden="true" style={tokenProbeStyle({ numeric, token, value })} />
      </div>
      <TokenValueControls token={token} numeric={numeric} pixels={pixels} hex={hex} onEdit={edit} />
      <label className="workbench-field">CSS 值<textarea aria-invalid={Boolean(invalid)} aria-describedby={invalid ? "token-error" : undefined} readOnly={!token.editable} value={input} onChange={(event) => edit(event.target.value)} spellCheck={false} rows={2} /></label>
      {invalid && <p className="workbench-error" id="token-error">{invalid.message}</p>}
      <TokenValueState changed={changed} token={token} numeric={numeric} pixels={pixels} />
      <TokenDetails token={token} onSelectToken={onSelectToken} />
    </section>
  );
}

function TokenValueControls({ token, numeric, pixels, hex, onEdit }: { token: Token; numeric: boolean; pixels: number; hex: string; onEdit: (value: string) => void }) {
  return <>
      {numeric && token.editable && <LengthControl token={token} pixels={pixels} onEdit={onEdit} />}
      {token.kind === "color" && token.editable && <label className="workbench-color-picker"><input type="color" aria-label="选择 sRGB 颜色" value={hex} onChange={(event) => onEdit(event.target.value)} /><span>颜色</span><code>{hex}</code></label>}
  </>;
}

function TokenValueState({ changed, token, numeric, pixels }: { changed: boolean; token: Token; numeric: boolean; pixels: number }) {
  return (
    <div className="workbench-value-state">{changed ? "已修改" : token.derived ? "关联变量" : "默认值"}{numeric && <output>{round(pixels)} px</output>}</div>
  );
}

function TokenDetails({ token, onSelectToken }: { token: Token; onSelectToken: (name: string) => void }) {
  return (
    <details className="workbench-token-details">
      <summary>引用与来源</summary>
      {token.references.length > 0 && <div className="workbench-reference-links">{token.references.map((name) => <button type="button" key={name} onClick={() => onSelectToken(name)}>{name}</button>)}</div>}
      <dl><dt>用途</dt><dd>{token.usage}</dd><dt>来源</dt><dd>{token.source}</dd></dl>
    </details>
  );
}

function useTokenProbe({ token, numeric, value, values }: { token: Token; numeric: boolean; value: string; values: Record<string, string> }) {
  const [pixels, setPixels] = useState(0);
  const [hex, setHex] = useState("#000000");
  const probe = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!probe.current) {
      return;
    }
    const computed = getComputedStyle(probe.current);
    if (numeric) {
      setPixels(Number.parseFloat(computed.width) || 0);
    }
    if (token.kind === "color") {
      setHex(colorToHex(computed.color));
    }
  }, [numeric, token.kind, value, values]);

  return { probe, pixels, hex };
}

function tokenProbeStyle({ numeric, token, value }: { numeric: boolean; token: Token; value: string }) {
  if (numeric) {
    return { width: value };
  }
  return token.kind === "color" ? { color: value } : undefined;
}

function LengthControl({ token, pixels, onEdit }: { token: Token; pixels: number; onEdit: (value: string) => void }) {
  const [unit, setUnit] = useState("px");
  const factor = unit === "rem" ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize) : 1;
  const number = round(pixels / factor);
  const maximum = Math.max(/content|layout-.*max/.test(token.name) ? 2048 : 128, 2 ** Math.ceil(Math.log2(pixels || 1))) / factor;
  const label = token.kind === "radius" || token.name.includes("radius") ? "圆角" : "长度";
  return <div className="workbench-length-control">
    <div><label>{label}<input type="number" aria-label={label + "数值"} min="0" max="16384" step={unit === "px" ? "1" : "0.025"} value={number} onChange={(event) => { if (Number.isFinite(event.target.valueAsNumber)) { onEdit(event.target.valueAsNumber + unit); } }} /></label><select aria-label="长度单位" value={unit} onChange={(event) => setUnit(event.target.value)}><option value="px">px</option><option value="rem">rem</option></select></div>
    <input type="range" aria-label={"调整" + label} min="0" max={maximum} step={unit === "px" ? "1" : "0.025"} value={number} onChange={(event) => onEdit(event.target.value + unit)} />
  </div>;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function colorToHex(value: string): string {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!context) {
    return "#000000";
  }
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  return "#" + [red, green, blue].map((channel) => channel.toString(16).padStart(2, "0")).join("");
}

interface TokenEditorProps {
  token: Token;
  value: string;
  values: Record<string, string>;
  mode: Mode;
  changed: boolean;
  invalid: { message: string; value: string } | undefined;
  onApply: (value: string) => void;
  onValidity: (issue: { message: string; value: string } | null) => void;
  onReset: () => void;
  onSelectToken: (name: string) => void;
  validate: (value: string) => string;
}
