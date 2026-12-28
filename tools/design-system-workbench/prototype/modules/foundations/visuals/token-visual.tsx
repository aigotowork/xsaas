/** @aiPurpose Render each token through the actual CSS property it controls, in both the canvas and inspector. */
import type { CSSProperties } from "react";
import type { Token } from "../catalog";
import { colorPair, visualKind, visualLabel } from "./presentation";
import { useLength } from "./use-length";
import "./visuals.scss";

/** @aiPurpose Show an editable token's visual meaning with real CSS geometry, color pairs or type specimens.
 * @aiUsage Supply the canonical token and current expression inside the full active CSS-variable context; compact fits an inspector.
 * @aiBehavior This passive preview owns no theme/draft state or focusable control; long rulers show their actual scale explicitly. */
export function TokenVisual({ token, value, compact = false }: { token: Token; value: string; compact?: boolean }) {
  const kind = visualKind(token);
  const style = { "--token-visual-value": value } as CSSProperties;
  return (
    <span className="token-visual" data-visual={kind} data-token-visual={token.name} data-compact={compact || undefined} style={style} role="img" aria-label={`${visualLabel(token)} · ${value}`}>
      <TokenSpecimen kind={kind} token={token} compact={compact} />
    </span>
  );
}

function TokenSpecimen({ kind, token, compact }: { kind: string; token: Token; compact: boolean }) {
  switch (kind) {
    case "color":
      return <ColorVisual token={token} />;
    case "font":
      return <FontVisual />;
    case "radius":
    case "radius-offset":
      return <RadiusVisual token={token} />;
    case "border":
      return <BorderVisual />;
    case "height":
      return <HeaderVisual />;
    case "grid":
      return <GridVisual />;
    case "padding":
      return <BoxVisual padding />;
    case "gap":
      return <BoxVisual />;
    default:
      return <RulerVisual compact={compact} />;
  }
}

function RulerVisual({ compact }: { compact: boolean }) {
  const { host, probe, pixels, available } = useLength();
  const drawn = Math.min(pixels, available);
  const scale = pixels > 0 && drawn > 0 ? pixels / drawn : 1;
  const style = { "--token-ruler-length": `${drawn}px` } as CSSProperties;
  return <span ref={host} className="token-ruler" data-pixels={pixels} data-scale={scale} style={style}><span ref={probe} className="token-length-probe" /><span className="token-ruler-track"><span className="token-ruler-middle" /></span><span className="token-ruler-labels"><span>0</span><span>{formatPixels(pixels)}px</span></span>{(!compact || scale > 1) && <span className="token-ruler-scale">{scale > 1 ? `1:${formatPixels(scale)} · 缩放` : "1:1"}</span>}</span>;
}

function BoxVisual({ padding = false }: { padding?: boolean }) {
  return <span className={`token-box-model ${padding ? "token-box-padding" : "token-box-gap"}`}><span className="token-box-content">A</span><span className="token-box-content">B</span><span className="token-box-dimension">{padding ? "padding" : "gap"}</span></span>;
}

function BorderVisual() {
  return <span className="token-border-example"><span className="token-border-line" /><span className="token-border-control">边界 Border</span></span>;
}

function RadiusVisual({ token }: { token: Token }) {
  const offset = token.name.includes("offset");
  const style = offset ? { "--token-radius-result": "calc(var(--radius) - var(--token-visual-value))" } as CSSProperties : undefined;
  return <span className="token-radius-example" style={style}><span className="token-radius-baseline" /><span className="token-radius-shape" /><span className="token-radius-caption">{offset ? "radius − offset" : "90°"}</span></span>;
}

function FontVisual() {
  return <span className="token-font-example"><span>设计始于清晰</span><span>Ag 0123 · Clarity</span></span>;
}

function ColorVisual({ token }: { token: Token }) {
  const pair = colorPair(token);
  const role = token.name.replace(/^--(?:color-)?/, "");
  const boundary = ["border", "input", "ring", "sidebar-border", "sidebar-ring"].includes(role);
  const chart = role.startsWith("chart-");
  const style = { "--token-pair-background": pair.background === token.name ? "var(--token-visual-value)" : `var(${pair.background})`, "--token-pair-foreground": pair.foreground === token.name ? "var(--token-visual-value)" : `var(${pair.foreground})` } as CSSProperties;
  if (chart) {
    return <span className="token-chart-example" style={style}><span className="token-chart-bar" /><span className="token-chart-bar" /><span className="token-chart-bar" /><span className="token-chart-caption">{role}</span></span>;
  }
  return <span className={`token-color-pair ${boundary ? "token-color-boundary" : ""}`} data-color-surface={pair.background} data-color-content={pair.foreground} style={style}><span className="token-color-letter">Aa</span><span className="token-color-dot" /></span>;
}

function HeaderVisual() {
  return <span className="token-height-example"><span>Header</span><span>Content</span></span>;
}

function GridVisual() {
  return <span className="token-grid-example"><span>Grid</span></span>;
}

function formatPixels(value: number): string {
  return Number(value.toFixed(2)).toString();
}
