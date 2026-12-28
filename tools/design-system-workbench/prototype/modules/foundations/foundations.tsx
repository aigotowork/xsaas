/** @aiPurpose Compare visual design decisions through real geometry, color pairs and typography, with sources behind disclosure. */
import { useEffect, useRef, useState } from "react";
import type { WorkbenchModuleProps } from "../../module-contract";
import { buildTimeTokens, tokens, type Token } from "./catalog";
import { visualGroup, visualGroups, visualLabel } from "./visuals/presentation";
import { MotionLab } from "../motion/motion-lab";
import { TokenVisual } from "./visuals/token-visual";
import "./foundations.scss";

/** @aiPurpose Browse tokens by the visible decision they control and select one for the host inspector.
 * @aiUsage Mount in the active CSS-variable context and pass shell token selection; optional selectedToken synchronizes the canvas.
 * @aiBehavior Uses the same passive TokenVisual as the inspector; aliases stay discoverable in one compact disclosure. */
export function FoundationsModule({ values, selectedToken, onSelectToken }: WorkbenchModuleProps) {
  const [group, setGroup] = useState<typeof visualGroups[number] | "动效">("颜色");
  const primary = tokens.filter((token) => token.layer !== "adapter" || token.kind === "font");
  const visible = primary.filter((token) => visualGroup(token) === group);
  const aliases = tokens.filter((token) => token.layer === "adapter" && token.kind !== "font");
  const [sampleText, setSampleText] = useState("清晰的设计 / Clear design 0123");
  const index = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const selected = tokens.find((token) => token.name === selectedToken);
    if (selected) {
      setGroup(visualGroup(selected));
      if (selected.layer === "adapter" && selected.kind !== "font" && index.current) {
        index.current.open = true;
      }
    }
  }, [selectedToken]);
  return (
    <section className="foundations-module" aria-label="基础与主题">
      <nav className="foundation-categories" aria-label="视觉用途">{visualGroups.map((name) => <button type="button" aria-pressed={group === name} key={name} onClick={() => setGroup(name)}>{name}<span>{primary.filter((token) => visualGroup(token) === name).length}</span></button>)}<button type="button" aria-pressed={group === "动效"} onClick={() => setGroup("动效")}>动效</button></nav>
      <div className={`foundation-comparison ${group === "颜色" ? "foundation-comparison-colors" : ""}`} role="group" aria-label={`${group}样本`}>
        {visible.map((token) => <TokenRow key={token.name} token={token} value={values[token.name]} selected={selectedToken === token.name} onSelectToken={onSelectToken} />)}
        {group === "圆角" && <DerivedRadii values={values} selectedToken={selectedToken} onSelectToken={onSelectToken} />}
        {group === "字体" && <TypographyScale text={sampleText} onChange={setSampleText} />}
      </div>
      <div hidden={group !== "动效"}><MotionLab /></div>
      <details ref={index} className="foundation-index"><summary>完整索引 <span>{tokens.length}</span><small>来源 / 引用 / 适配别名</small></summary><div className="foundation-aliases">{aliases.map((token) => <TokenRow key={token.name} token={token} value={values[token.name]} selected={selectedToken === token.name} onSelectToken={onSelectToken} compact />)}</div><SourceIndex onSelectToken={onSelectToken} /></details>
    </section>
  );
}

function TokenRow({ token, value, selected, onSelectToken, compact = false }: { token: Token; value: string; selected: boolean; onSelectToken: WorkbenchModuleProps["onSelectToken"]; compact?: boolean }) {
  return <button type="button" className="foundation-row" data-foundation={token.name} data-design-source={token.source} data-group={visualGroup(token)} aria-label={`编辑 ${token.name}`} aria-pressed={selected} onClick={() => onSelectToken(token.name)}><span className="foundation-row-identity"><span>{visualLabel(token)}</span><code>{token.name}</code></span><TokenVisual token={token} value={value} compact={compact} /><code className="foundation-row-value">{value}</code></button>;
}

function DerivedRadii({ values, selectedToken, onSelectToken }: Pick<WorkbenchModuleProps, "values" | "selectedToken" | "onSelectToken">) {
  const aliases = tokens.filter((token) => token.name.startsWith("--radius-"));
  return <div className="foundation-derived" aria-label="派生圆角"><span className="foundation-local-label">基值 → sm / md / lg / xl</span>{aliases.map((token) => <TokenRow key={token.name} token={token} value={values[token.name]} selected={selectedToken === token.name} onSelectToken={onSelectToken} />)}</div>;
}

function TypographyScale({ text, onChange }: { text: string; onChange: (value: string) => void }) {
  return <section className="foundation-type-scale" aria-label="Tailwind 字号预览"><label className="foundation-local-label">Tailwind 字号 · 本地预览<input type="text" aria-label="字号样文" maxLength={120} value={text} onChange={(event) => onChange(event.target.value)} /></label>{fontSizes.map((size) => <div className="foundation-type-row" key={size}><code>{size}</code><span className={size} data-font-size={size}>{text || "Aa 0123"}</span></div>)}</section>;
}

function SourceIndex({ onSelectToken }: Pick<WorkbenchModuleProps, "onSelectToken">) {
  return <div className="foundation-sources"><dl>{tokens.map((token) => <div key={token.name} data-design-source={token.source}><dt><button type="button" onClick={() => onSelectToken(token.name)}>{token.name}</button></dt><dd><code>{token.source}</code>{token.references.length > 0 && <span>← {token.references.map((name) => <button type="button" key={name} onClick={() => onSelectToken(name)}>{name}</button>)}</span>}</dd></div>)}</dl><p data-design-source="packages/ui/src/themes/ocean.theme.css">主题来源 <code>packages/ui/src/themes/ocean.theme.css</code></p>{buildTimeTokens.map((token) => <p key={token.name} data-design-source={token.source}><code>{token.name}: {token.value}</code><small>构建期 · 只读</small></p>)}</div>;
}

const fontSizes = ["text-xs", "text-sm", "text-base", "text-lg", "text-xl", "text-2xl", "text-3xl"];
