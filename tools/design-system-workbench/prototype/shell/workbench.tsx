/** @aiPurpose Compose canonical design-system modules and isolated style drafts in one workspace. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ModulesIcon as Blocks, DarkModeIcon as Moon, LightModeIcon as Sun, ConfigurationIcon as SlidersHorizontal, AppearanceIcon as SwatchBook } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { SearchIcon as Search, CloseIcon as X, UndoIcon as RotateCcw } from "@xsaas/ui/assets/families/icons/actions.ts";
import { assetInventory } from "@xsaas/ui/assets/inventory.ts";
import { baseValues, draftCss, emptyOverrides, groups, makeDraft, modes, parseDraft, styles, tokens, validateValue, type Mode, type Style, type Overrides } from "../modules/foundations/catalog";
import { FoundationsModule } from "../modules/foundations";
import { ComponentsModule, componentCoverage } from "../modules/components";
import { RecipesModule, recipeCoverage } from "../modules/recipes";
import { EditorModule, editorCoverage } from "../modules/editor";
import { AssetBrowser } from "../modules/assets/asset-browser";
import type { ModuleDescriptor, ModuleId, WorkbenchModuleProps } from "../module-contract";
import { ModuleOverview } from "./module-overview";
import { TokenEditor } from "./token-editor";

/** @aiPurpose Inspect and adjust the system without changing canonical sources.
 * @aiUsage Render in Vite or offline HTML; visited modules retain their state across navigation. */
export function DesignSystemWorkbench() {
  const [style, setStyle] = useState<Style>("default");
  const [mode, setMode] = useState<Mode>("light");
  const [overrides, setOverrides] = useState<Overrides>(emptyOverrides);
  const { selected, group, setGroup, query, setQuery, inspectorOpen, setInspectorOpen, inspector, selectToken } = useTokenInspector();
  const [view, setView] = useState<ModuleId>("基础");
  const [visited, setVisited] = useState<ModuleId[]>(["基础"]);
  const [status, setStatus] = useState("无修改");
  const [name, setName] = useState("my-theme");
  const [invalidInputs, setInvalidInputs] = useState<Record<string, { message: string; value: string }>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const values = { ...baseValues({ style, mode }), ...overrides[style][mode] };
  const valuesByMode = {
    light: { ...baseValues({ style, mode: "light" }), ...overrides[style].light },
    dark: { ...baseValues({ style, mode: "dark" }), ...overrides[style].dark },
  };
  const cssDiff = useMemo(() => draftCss(overrides), [overrides]);
  const changes = styles.reduce((sum, theme) => sum + modes.reduce((count, item) => count + Object.keys(overrides[theme][item]).length, 0), 0);
  const token = tokens.find((item) => item.name === selected) ?? tokens[0];
  const invalidKey = style + ":" + mode + ":" + token.name;
  const hasInvalidInput = Object.keys(invalidInputs).length > 0;
  const visible = tokens.filter((item) => (group === "全部" || item.group === group) && (item.name + " " + item.description).toLowerCase().includes(query.toLowerCase()));
  const modules: ModuleDescriptor[] = [
    { id: "基础", count: tokens.length, unit: "tokens", description: "颜色、字体、尺度、引用关系与风格对照。" },
    { id: "基础组件", count: componentCoverage.length, unit: "组组件", description: "按用途分类的控件、布局、导航、反馈与浮层。" },
    { id: "公共类", count: recipeCoverage.length, unit: "项配方", description: "真实样式、可调参数、内容宽度和滚动行为。" },
    { id: "编辑器", count: editorCoverage.length, unit: "项能力", description: "节点、格式控件、表格、图标与渲染适配。" },
    { id: "资产", count: assetInventory.length, unit: "项绑定", description: "语义素材、模式对照、来源与许可。" },
  ];
  const moduleProps = { mode, values, selectedToken: selected, onSelectToken: selectToken };

  function selectView(next: ModuleId) {
    setView(next);
    setVisited((current) => current.includes(next) ? current : [...current, next]);
  }

  function applyValue(value: string) {
    setOverrides((current) => {
      const updated = { ...current, [style]: { ...current[style], [mode]: { ...current[style][mode] } } };
      if (value === token.values[style][mode]) {
        delete updated[style][mode][token.name];
      } else {
        updated[style][mode][token.name] = value;
      }
      return updated;
    });
    setStatus("草稿已修改");
  }

  function resetToken() {
    const value = token.values[style][mode];
    const message = validateValue({ token, value, style, mode, overrides });
    if (message) {
      setStatus(message);
      return;
    }
    setInvalidInputs((current) => {
      const next = { ...current };
      delete next[invalidKey];
      return next;
    });
    applyValue(value);
  }

  function resetMode() {
    const prefix = style + ":" + mode + ":";
    setInvalidInputs((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(prefix))));
    setOverrides((current) => ({ ...current, [style]: { ...current[style], [mode]: {} } }));
    setStatus("已恢复 " + style + " / " + mode);
  }

  function exportDraft(format: "json" | "css") {
    const safeName = name.trim().replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 60) || "theme-draft";
    const content = format === "json" ? JSON.stringify(makeDraft({ name: name.trim() || safeName, overrides }), null, 2) : draftCss(overrides);
    const blob = new Blob([content], { type: format === "json" ? "application/json" : "text/css" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safeName + ".theme." + format;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("已下载 " + link.download);
  }

  async function importDraft(file: File | undefined) {
    if (!file) {
      return;
    }
    try {
      if (file.size > 100_000) {
        throw new Error("草稿超过 100KB，未导入。");
      }
      const draft = parseDraft(await file.text());
      setOverrides(draft.overrides);
      setName(draft.name);
      setInvalidInputs({});
      setStatus("草稿已导入");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "读取草稿失败，未应用。");
    }
    if (fileInput.current) {
      fileInput.current.value = "";
    }
  }

  return (
    <div className="workbench">
      <header className="workbench-header">
        <div className="workbench-brand"><span className="workbench-mark"><Blocks /></span><h1>设计系统</h1></div>
        <div className="workbench-toolbar">
          <label className="workbench-style">风格<select aria-label="设计风格" value={style} onChange={(event) => setStyle(event.target.value as Style)}>{styles.map((item) => <option key={item} value={item}>{item === "default" ? "Default" : "Ocean"}</option>)}</select></label>
          <div className="workbench-segment" aria-label="主题">{modes.map((item) => <button type="button" key={item} aria-pressed={mode === item} onClick={() => setMode(item)}>{item === "light" ? <Sun /> : <Moon />}<span>{item === "light" ? "浅色" : "深色"}</span></button>)}</div>
          <button type="button" className="workbench-action" onClick={resetMode}><RotateCcw /><span>恢复此主题</span></button>
          <button type="button" className="workbench-action workbench-primary" onClick={() => dialog.current?.showModal()}><SwatchBook />草稿 <span className="workbench-count">{changes}</span></button>
        </div>
      </header>
      <nav className="workbench-views" aria-label="画布分类">{(["总览", ...modules.map((module) => module.id)] as ModuleId[]).map((item) => <button type="button" key={item} aria-pressed={view === item} onClick={() => selectView(item)}>{item}</button>)}</nav>
      <div className="workbench-layout">
        <WorkbenchCanvas view={view} visited={visited} mode={mode} style={style} values={values} valuesByMode={valuesByMode}
          moduleProps={moduleProps} modules={modules} onSelect={selectView} />
        <aside ref={inspector} className="workbench-inspector" aria-label="Token 检查与编辑">
          <details className="workbench-inspector-disclosure" open={inspectorOpen} onToggle={(event) => setInspectorOpen(event.currentTarget.open)}>
            <summary>检查 <code>{token.name}</code><SlidersHorizontal /></summary>
            <div className="workbench-inspector-body">
              <TokenEditor key={invalidKey} token={token} value={values[token.name]} values={values} mode={mode} changed={Boolean(overrides[style][mode][token.name])} invalid={invalidInputs[invalidKey]} onApply={applyValue} validate={(value) => validateValue({ token, value, style, mode, overrides })} onValidity={(issue) => setInvalidInputs((current) => { const next = { ...current }; if (issue) { next[invalidKey] = issue; } else { delete next[invalidKey]; } return next; })} onReset={resetToken} onSelectToken={selectToken} />
              <details className="workbench-token-disclosure">
                <summary>所有变量 <span>{tokens.length}</span></summary>
                <div className="workbench-token-content">
                  <div className="workbench-filters">
                    <label className="workbench-search"><Search /><input type="search" aria-label="搜索 token" placeholder="查找变量" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
                    <select aria-label="Token 分类" value={group} onChange={(event) => setGroup(event.target.value)}>{groups.map((item) => <option key={item}>{item}</option>)}</select>
                  </div>
                  <div className="workbench-token-list" aria-label="Token 列表">
                    {visible.map((item) => <TokenListItem key={item.name} item={item} selected={selected === item.name}
                      value={values[item.name]} changed={Boolean(overrides[style][mode][item.name])} onSelect={selectToken} />)}
                    {visible.length === 0 && <p className="workbench-empty">没有匹配的 token</p>}
                  </div>
                </div>
              </details>
            </div>
          </details>
        </aside>
      </div>
      <div className="workbench-status" role="status"><span className="workbench-status-dot" />{status}</div>
      <dialog ref={dialog} className="workbench-draft-dialog">
        <div className="workbench-dialog-heading"><h2>风格草稿</h2><button type="button" aria-label="关闭草稿" onClick={() => dialog.current?.close()}><X /></button></div>

        <label className="workbench-field">风格名称<input maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <div className="workbench-draft-summary">{styles.map((theme) => <div key={theme}>{theme} · 浅色 {Object.keys(overrides[theme].light).length} 项 · 深色 {Object.keys(overrides[theme].dark).length} 项</div>)}</div>
        {hasInvalidInput && <p className="workbench-error">先修正无效输入，或重置对应 token。</p>}
        <div className="workbench-dialog-actions"><button type="button" disabled={hasInvalidInput} onClick={() => exportDraft("json")}>下载 JSON</button><button type="button" disabled={hasInvalidInput} onClick={() => exportDraft("css")}>下载 CSS 覆盖</button><button type="button" onClick={() => fileInput.current?.click()}>导入 JSON</button></div>
        <input ref={fileInput} type="file" accept="application/json,.json" aria-label="导入草稿文件" className="workbench-file-input" onChange={(event) => { void importDraft(event.target.files?.[0]); }} />
        <details className="workbench-diff"><summary>查看差异</summary><pre>{cssDiff}</pre></details>

      </dialog>
    </div>
  );
}

function useTokenInspector() {
  const [selected, setSelected] = useState("--primary");
  const [group, setGroup] = useState("全部");
  const [query, setQuery] = useState("");
  const [inspectorOpen, setInspectorOpen] = useState(() => !window.matchMedia("(max-width: 720px)").matches);
  const inspector = useRef<HTMLElement>(null);
  useEffect(() => {
    const compact = window.matchMedia("(max-width: 720px)");
    function adaptInspector(event: MediaQueryListEvent) {
      setInspectorOpen(!event.matches);
    }
    compact.addEventListener("change", adaptInspector);
    return () => compact.removeEventListener("change", adaptInspector);
  }, []);
  function selectToken(next: string) {
    setSelected(next);
    setInspectorOpen(true);
    if (window.matchMedia("(max-width: 720px)").matches) {
      requestAnimationFrame(() => inspector.current?.scrollIntoView({ block: "start" }));
    }
  }
  return { selected, group, setGroup, query, setQuery, inspectorOpen, setInspectorOpen, inspector, selectToken };
}

function WorkbenchCanvas({ view, visited, mode, style, values, valuesByMode, moduleProps, modules, onSelect }: {
  view: ModuleId; visited: ModuleId[]; mode: Mode; style: Style; values: Record<string, string>;
  valuesByMode: Record<Mode, Record<string, string>>; moduleProps: WorkbenchModuleProps; modules: ModuleDescriptor[]; onSelect: (view: ModuleId) => void;
}) {
  return (
    <main className="workbench-main">
      {view === "总览" && <ModuleOverview modules={modules} onSelect={onSelect} />}
      <div className={"workbench-preview " + (mode === "dark" ? "dark" : "")} data-design-theme={style} data-testid="preview" style={values} hidden={view === "总览"}>
        <div hidden={view !== "基础"}>{visited.includes("基础") && <FoundationsModule {...moduleProps} />}</div>
        <div hidden={view !== "基础组件"}>{visited.includes("基础组件") && <ComponentsModule {...moduleProps} />}</div>
        <div hidden={view !== "公共类"}>{visited.includes("公共类") && <RecipesModule {...moduleProps} />}</div>
        <div hidden={view !== "编辑器"}>{visited.includes("编辑器") && <EditorModule {...moduleProps} />}</div>
        <div hidden={view !== "资产"}>{visited.includes("资产") && <AssetBrowser mode={mode} valuesByMode={valuesByMode} />}</div>
      </div>
    </main>
  );
}

function TokenListItem({ item, selected, value, changed, onSelect }: {
  item: typeof tokens[number]; selected: boolean; value: string; changed: boolean; onSelect: (name: string) => void;
}) {
  return <button type="button" aria-pressed={selected} className="workbench-token" data-token={item.name} onClick={() => onSelect(item.name)}><span className={"workbench-token-mark " + (item.kind === "color" ? "" : "workbench-type-mark")} style={{ "--sample-color": value } as CSSProperties}>{item.kind === "color" ? "" : item.kind === "font" ? "Aa" : "↔"}</span><span>{item.name}</span>{changed && <span className="workbench-change-dot" aria-label="已修改" />}</button>;
}
