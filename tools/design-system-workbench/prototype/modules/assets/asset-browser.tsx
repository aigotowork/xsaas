/** @aiPurpose Inspect canonical design resources with searchable roles and honest style/mode comparison. */
import { useState, type CSSProperties } from "react";
import { AssetView } from "@xsaas/ui/assets/asset-view.tsx";
import { assetInventory, type AssetInventoryEntry } from "@xsaas/ui/assets/inventory.ts";
import { resolveAsset } from "@xsaas/ui/assets/resolve.ts";
import type { AssetTheme, ResolvedAsset } from "@xsaas/ui/assets/contracts.ts";
import "@xsaas/ui/assets/families/editor/task-list.css";
import type { Mode } from "../foundations/catalog";
import "./assets.scss";

const categories = [...new Set(assetInventory.map((entry) => entry.category))];
const styles = [...new Set(assetInventory.flatMap((entry) => Object.keys(entry.asset.variants)))];
const kinds = { all: "全部类型", vector: "SVG / 图标", image: "图片 / 背景", sprite: "精灵图" };

/** @aiPurpose Browse the real asset catalogue and compare both modes without changing application theme authority.
 * @aiUsage Mount inside the workbench preview; token values color each independent comparison surface.
 * @aiBehavior Style selection is an inspection request, not a saved source override or a published theme. */
export function AssetBrowser({ mode, valuesByMode }: { mode: Mode; valuesByMode: Record<Mode, Record<string, string>> }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [kind, setKind] = useState("all");
  const [style, setStyle] = useState("default");
  const [selectedName, setSelectedName] = useState(assetInventory[0].asset.name);
  const selected = assetInventory.find((entry) => entry.asset.name === selectedName) ?? assetInventory[0];
  const visible = assetInventory.filter((entry) => (category === "all" || category === entry.category)
    && (kind === "all" || kind === entry.asset.kind)
    && `${entry.asset.name} ${entry.asset.description} ${entry.exportName} ${entry.category}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <section className="specimen-section asset-browser" aria-labelledby="assets-heading">
      <div className="specimen-heading"><h3 id="assets-heading">设计资产</h3><span>{assetInventory.length} 项</span></div>
      <div className="asset-filters">
        <input type="search" aria-label="搜索资产" placeholder="名称、用途或导出名" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select aria-label="资产分类" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">全部分类</option>{categories.map((item) => <option key={item}>{item}</option>)}</select>
        <select aria-label="资产类型" value={kind} onChange={(event) => setKind(event.target.value)}>{Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <label>资源风格<input aria-label="资产风格" list="asset-styles" maxLength={80} value={style} onChange={(event) => setStyle(event.target.value)} /><datalist id="asset-styles">{styles.map((item) => <option key={item} value={item} />)}</datalist></label>
      </div>
      <p className="asset-result-count" aria-live="polite">{visible.length} / {assetInventory.length} 个资产</p>
      <div className="asset-workspace">
        <div className="asset-gallery" aria-label="资产列表">
          {visible.map((entry) => <button type="button" className="asset-tile" key={entry.asset.name} aria-pressed={selectedName === entry.asset.name} aria-label={entry.asset.name} onClick={() => setSelectedName(entry.asset.name)}><AssetSample entry={entry} theme={{ style, mode }} /><span>{entry.asset.name}</span></button>)}
          {visible.length === 0 && <p className="asset-empty">没有匹配的资产。</p>}
        </div>
        <AssetInspector entry={selected} style={style} valuesByMode={valuesByMode} />
      </div>
      <details className="asset-css-resources"><summary>CSS 资源 · checklist mask</summary><div className="asset-mask-example"><span className="asset-task-check" aria-hidden="true" /><code>--asset-editor-task-check</code></div><p></p><code>packages/ui/src/assets/families/editor/</code></details>
    </section>
  );
}

function AssetInspector({ entry, style, valuesByMode }: { entry: AssetInventoryEntry; style: string; valuesByMode: Record<Mode, Record<string, string>> }) {
  return (
    <section className="asset-inspector" aria-label="资产详情">
      <h4>{entry.asset.name}</h4><p>{entry.asset.description}</p>
      <div className="asset-comparison">{(["light", "dark"] as const).map((mode) => <div key={mode} className={`asset-mode ${mode === "dark" ? "dark" : ""}`} style={valuesByMode[mode] as CSSProperties} data-testid={`asset-mode-${mode}`}><span>{mode}</span><AssetSample entry={entry} theme={{ style, mode }} details /></div>)}</div>
      <dl className="asset-metadata"><dt>分类 / 类型</dt><dd>{entry.category} / {entry.asset.kind}</dd><dt>声明变体</dt><dd>{Object.entries(entry.asset.variants).map(([name, variants]) => `${name}: ${Object.keys(variants).join(", ")}`).join("; ")}</dd><dt>风格回退</dt><dd>{entry.asset.fallbackStyle ?? "无；必须声明所请求的风格"}</dd><dt>消费入口</dt><dd><code>{`import { ${entry.exportName} } from "${entry.module}";`}</code></dd></dl>
    </section>
  );
}

function AssetSample({ entry, theme, details = false }: { entry: AssetInventoryEntry; theme: AssetTheme; details?: boolean }) {
  let resolved: ResolvedAsset;
  try {
    resolved = resolveAsset({ asset: entry.asset, theme });
  } catch {
    return <span className="asset-missing" data-asset-missing={entry.asset.name}>缺少 {theme.style || "（空）"}/{theme.mode} 变体</span>;
  }
  const inherited = resolved.matchedTheme.style !== theme.style;
  return <><AssetView asset={resolved} decorative className="asset-artwork" />{details && <dl className="asset-source" data-asset-source={resolved.source.id}><dt>匹配</dt><dd>{resolved.matchedTheme.style}/{resolved.matchedTheme.mode}{inherited ? " · 显式回退" : resolved.matchedTheme.mode === "common" ? " · 共用" : ""}</dd><dt>物理源</dt><dd>{resolved.source.id}</dd><dt>来源</dt><dd>{resolved.source.origin}</dd><dt>许可</dt><dd>{resolved.source.license ?? "未单独声明；遵循来源授权"}</dd></dl>}</>;
}
