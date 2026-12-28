/** @aiPurpose Browse real component states by canonical category without losing local work when filtering. */
import { useState } from "react";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Label } from "@xsaas/ui/components/forms/label.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import validationMessages from "@xsaas/app/messages/zh/client/validation.json";
import sidebarMessages from "@xsaas/app/messages/zh/client/sidebar.json";
import type { WorkbenchModuleProps } from "../../module-contract";
import { componentCategories, componentCoverage } from "./catalog";
import { ComponentThemeContext } from "./preview-theme";
import "./components.scss";

/** @aiPurpose Render every canonical foundation component with meaningful local fixtures.
 * @aiUsage Mount in the workbench canvas with the current mode, resolved values and token-selection callback.
 * @aiBehavior Filters hide mounted previews; each fixture owns its interaction state and themed portals. */
export function ComponentsModule(props: WorkbenchModuleProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const normalizedQuery = query.trim().toLowerCase();
  const matches = componentCoverage.filter((item) => (category === "all" || category === item.category)
    && `${item.id} ${item.purpose} ${item.source} ${item.states.join(" ")}`.toLowerCase().includes(normalizedQuery));

  return (
    <AppIntlProvider locale="zh" messages={{ Client: { Validation: validationMessages.Client.Validation, Sidebar: sidebarMessages.Client.Sidebar } }}>
      <ComponentThemeContext.Provider value={props}>
        {/* Runtime canvas values are the only inline styling boundary in this module. */}
        <section className={`cw-module ${props.mode}`} style={props.values} aria-label="基础组件目录">
          <header className="cw-toolbar">
            <div><h2>基础组件 <Badge variant="secondary">{componentCoverage.length}</Badge></h2></div>
            <div className="cw-filters">
              <div className="cw-field"><Label htmlFor="cw-search">搜索组件</Label><Input id="cw-search" value={query} maxLength={120} placeholder="名称、用途或状态" onChange={(event) => setQuery(event.target.value)} /></div>
              <div className="cw-field"><Label htmlFor="cw-category">组件分组</Label><select id="cw-category" className="cw-category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">全部分组</option>{componentCategories.map((item) => <option key={item.id} value={item.id}>{item.label} · {componentCoverage.filter((entry) => entry.category === item.id).length}</option>)}</select></div>
              <Button variant="outline" size="sm" onClick={() => props.onSelectToken("--primary")}>检查主色</Button>
            </div>
            <output className="cw-result" aria-live="polite">{matches.length} / {componentCoverage.length} 个组件</output>
          </header>
          {matches.length === 0 && <p role="status">没有匹配组件。调整搜索或分组。</p>}
          {componentCategories.map((group) => (
            <section key={group.id} className="cw-group" hidden={!matches.some((item) => item.category === group.id)} aria-labelledby={`cw-group-${group.id}`}>
              <h3 id={`cw-group-${group.id}`}>{group.label}</h3>
              <div className="cw-catalog">
                {componentCoverage.filter((item) => item.category === group.id).map((item) => (
                  <article key={item.id} className="cw-sample" data-component={item.id} data-design-source={item.source} hidden={!matches.includes(item)}>
                    <header><h4>{item.name}</h4><p>{item.purpose}</p></header>
                    <div className="cw-stage"><item.Preview /></div>
                    <footer><div className="cw-states">{item.states.map((state) => <Badge key={state} variant="outline">{state}</Badge>)}</div><details><summary>来源</summary><code>{item.source}</code></details></footer>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </section>
      </ComponentThemeContext.Provider>
    </AppIntlProvider>
  );
}
