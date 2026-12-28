/** @aiPurpose Exercise actual public CSS utilities, admin entries and vendor scroll states without business dependencies. */
import { useState, type CSSProperties } from "react";
import { App, Button, ConfigProvider, Drawer, theme } from "antd";
import type { WorkbenchModuleProps } from "../../module-contract";
import { recipeCoverage } from "./coverage";
import { buildTimeTokens } from "../foundations/catalog";
import "@xsaas/saas-admin/features/_layouts/admin-page.styles.scss";
import "@xsaas/saas-admin/features/_layouts/admin-console.styles.css";
import "./recipes.scss";

const compactBreakpoint = buildTimeTokens.find((token) => token.name === "$compact-max")?.value ?? "未定义";
const scrollVariants = recipeCoverage.filter((entry) => entry.sample === "scroll");
const contentRows = Array.from({ length: 14 }, (_, index) => `内容 ${index + 1} · Scroll specimen`);

/** @aiPurpose Browse live canonical CSS behavior and select its runtime parameters.
 * @aiUsage Mount in the active style/mode canvas; onSelectToken opens the shell editor.
 * @aiBehavior Local controls alter specimen state only; production CSS and media breakpoints stay canonical. */
export function RecipesModule(props: WorkbenchModuleProps) {
  return (
    <section className="recipes-module" aria-labelledby="recipes-heading">
      <header className="recipe-heading"><h3 id="recipes-heading">公共类</h3><span>{recipeCoverage.length} 项</span></header>
      <SurfaceRecipes {...props} />
      <AdminRecipes {...props} />
      <ScrollRecipes />
      <details className="recipe-source-list"><summary>公开类覆盖与来源</summary><ul>{recipeCoverage.map((entry) => <li key={entry.name}><code>{entry.name}</code><small>{entry.source}</small></li>)}</ul></details>
    </section>
  );
}

function SurfaceRecipes({ onSelectToken }: WorkbenchModuleProps) {
  return (
    <section className="recipe-section" aria-label="基础公共样式">
      <div className="recipe-heading"><h4>文字、表面与网格</h4><TokenLinks names={["--background", "--foreground", "--border", "--grid-cell-size", "--grid-line-width"]} onSelectToken={onSelectToken} /></div>
      <div className="recipe-surface-grid">
        <div className="recipe-base-sample" data-recipe="base.css" data-design-source="packages/ui/src/styles/base.css"><h5>页面表面</h5><p>正文与边框</p><span>边框示例</span></div>
        <div className="recipe-balance-sample"><p className="text-balance" data-recipe="text-balance" data-design-source="packages/ui/src/styles/utilities.css">设计语言，让每个界面自然一致。</p><code>text-balance</code></div>
        <div className="bg-grid recipe-grid-sample" data-recipe="bg-grid" data-design-source="packages/ui/src/styles/utilities.css"><span>营销网格</span><code>bg-grid</code></div>
      </div>
    </section>
  );
}

function AdminRecipes({ mode, onSelectToken }: WorkbenchModuleProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [variant, setVariant] = useState("admin-page-detail");
  return (
    <section className="recipe-section" aria-label="后台公共样式">
      <div className="recipe-heading"><h4>后台布局</h4><TokenLinks names={["--layout-detail-max", "--layout-editor-max", "--layout-gutter-compact", "--admin-header-height", "--control-gap", "--border-width"]} onSelectToken={onSelectToken} /></div>
      <ConfigProvider theme={{ cssVar: { key: "workbench-recipe" }, algorithm: mode === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
        <App className="admin-console recipe-console css-var-workbench-recipe">
          <header className="admin-console-header" data-recipe="admin-console-header" data-design-source="packages/saas-admin/src/features/_layouts/admin-console.styles.css"><strong>导航栏</strong><Button onClick={() => setDrawerOpen(true)}>打开导航样本</Button></header>
          <div className="ant-pro-layout-content" data-recipe="admin-console .ant-pro-layout-content">
            <div className="recipe-admin-controls"><label>页面变体<select aria-label="后台页面变体" value={variant} onChange={(event) => setVariant(event.target.value)}>{["admin-page-detail", "admin-page-editor", "admin-page-workbench"].map((name) => <option key={name}>{name}</option>)}</select></label><span>compact ≤ {compactBreakpoint}</span></div>
            <section className={`admin-page ${variant}`} data-recipe={variant} data-design-source="packages/saas-admin/src/features/_layouts/admin-page.styles.scss">
              <div className="ant-pro-page-container-warp-page-header" data-recipe="compact"><div className="ant-page-header-heading"><h5 className="admin-page-title ant-page-header-heading-title" data-recipe="admin-page-title">页面标题与内容区域</h5></div></div>
              <div className="ant-pro-page-container-children-container"><div className="recipe-admin-content"><p>调整内容宽度、页边距，对比页面变体。</p><code>{variant}</code></div></div>
            </section>
          </div>
          <Drawer title="后台导航" rootClassName="admin-navigation-drawer recipe-drawer" open={drawerOpen} onClose={() => setDrawerOpen(false)} getContainer={false}><nav aria-label="公共类导航样本" data-recipe="admin-navigation-drawer .ant-drawer-body"><button type="button" onClick={() => setDrawerOpen(false)}>返回样本</button><p>导航菜单</p></nav></Drawer>
        </App>
      </ConfigProvider>
    </section>
  );
}

function ScrollRecipes() {
  const [size, setSize] = useState("10");
  const [direction, setDirection] = useState<"ltr" | "rtl">("ltr");
  const style = { "--scroll-fade-size": `calc(var(--spacing) * ${size})` } as CSSProperties;
  return (
    <section className="recipe-section" aria-label="滚动衰减公共样式">
      <div className="recipe-heading"><h4>滚动衰减</h4><label>衰减尺度<input aria-label="滚动衰减尺度" type="range" min="1" max="20" value={size} onChange={(event) => setSize(event.target.value)} /><output>{size} × spacing</output></label><label>文字方向<select aria-label="滚动衰减方向" value={direction} onChange={(event) => setDirection(event.target.value === "rtl" ? "rtl" : "ltr")}><option value="ltr">LTR</option><option value="rtl">RTL</option></select></label></div>
      <p className="recipe-note">滚动对比渐隐边界。</p>
      <div className="recipe-scroll-grid" dir={direction} style={style}>{scrollVariants.map((entry) => <ScrollSpecimen key={entry.name} name={entry.name} />)}</div>
    </section>
  );
}

function ScrollSpecimen({ name }: { name: string }) {
  const [position, setPosition] = useState("起点");
  const baseClass = name.endsWith("-8") ? name.slice(0, -2) : name === "scroll-fade-none" ? "scroll-fade" : "";
  const horizontal = ["scroll-fade-x", "scroll-fade-l", "scroll-fade-r", "scroll-fade-s", "scroll-fade-e", "scroll-fade-s-8", "scroll-fade-e-8"].includes(name);
  function updatePosition(element: HTMLDivElement) {
    const offset = horizontal ? Math.abs(element.scrollLeft) : element.scrollTop;
    const extent = horizontal ? element.scrollWidth - element.clientWidth : element.scrollHeight - element.clientHeight;
    setPosition(offset < 1 ? "起点" : offset >= extent - 1 ? "终点" : "中部");
  }
  return (
    <article className="recipe-scroll-specimen"><header><code>{name}</code><output>{position}</output></header><div className={`recipe-scroll-port ${horizontal ? "recipe-scroll-horizontal" : ""} ${baseClass} ${name}`} data-recipe={name} data-design-source="packages/ui/src/styles/vendor/scroll-fade.css" tabIndex={0} role="region" aria-label={`${name} 滚动样本`} onScroll={(event) => updatePosition(event.currentTarget)}>{contentRows.map((row) => <span key={row}>{row}</span>)}</div></article>
  );
}

function TokenLinks({ names, onSelectToken }: { names: string[]; onSelectToken: WorkbenchModuleProps["onSelectToken"] }) {
  return <div className="recipe-token-links">{names.map((name) => <button type="button" key={name} onClick={() => onSelectToken(name)}><code>{name}</code></button>)}</div>;
}
