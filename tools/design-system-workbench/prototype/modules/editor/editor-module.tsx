import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, App, ConfigProvider, theme } from "antd";
import zhCN from "antd/locale/zh_CN";
import { EditorContent, EditorContext, useEditor } from "@tiptap/react";
import { Image } from "@tiptap/extension-image";
import { Markdown } from "@tiptap/markdown";
import { AppIntlProvider as IntlProvider } from "@xsaas/i18n/provider.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminEditorMessages } from "@xsaas/app/generated/i18n/messages.ts";
import messages from "@xsaas/app/messages/zh/client/admin/editor.json";
import { EditorMessagesProvider } from "@xsaas/ui/editor/messages.tsx";
import { getTiptapBaseExtensions } from "@xsaas/ui/editor/tiptap-base-extensions.ts";
import { PasteMarkdown } from "@xsaas/ui/editor/extensions/markdown-paste-extension.ts";
import { NodeBackground } from "@xsaas/ui/editor/extensions/node-background-extension.ts";
import { AlertBlockEditorExtension } from "@xsaas/ui/editor/nodes/alert-block/alert-block-editor-extension.tsx";
import { toEditableTiptapDoc } from "@xsaas/ui/editor/utilities/content.ts";
import { subscribeToTiptapErrors, type TiptapErrorNotice } from "@xsaas/ui/editor/utilities/errors.ts";
import contentTokens from "@xsaas/ui/adapters/tiptap/_content.tokens.scss?raw";
import editorTokens from "@xsaas/ui/adapters/tiptap/_editor.tokens.scss?raw";
import type { WorkbenchModuleProps } from "../../module-contract";
import { editorFixture, editorScenes, markdownFixture } from "./fixtures";
import { LocalMediaFixture } from "./media-fixture";
import { EditorToolbar } from "./toolbar";
import { EditorContracts, EditorIconGallery } from "./reference";
import { editorSourcePaths } from "./coverage";
import staticFixture from "./verification/static-fixture.html?raw";
import "./editor.scss";

const scopedTokens = scopeTokenDeclarations(`${contentTokens}\n${editorTokens}`);
const editorMessages = { Client: { Admin: { Editor: messages.Client.Admin.Editor } } };
const moduleViews = [{ id: "edit", label: "编辑" }, { id: "static", label: "节点静态" }, { id: "icons", label: "图标" }, { id: "contracts", label: "来源与契约" }] as const;

/**
 * @aiPurpose Compose native editor controls beneath selected catalog, AntD and TipTap contexts.
 * @aiUsage Mount in the shell or independent preview with canvas theme inputs; the module owns local editor state.
 */
export function EditorModule({ mode, values, onSelectToken }: WorkbenchModuleProps) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<(typeof moduleViews)[number]["id"]>("edit");
  return <div ref={host} className={`ds-editor-module ${mode === "dark" ? "dark" : ""}`} style={values} data-editor-mode={mode}>
    <style>{scopedTokens}</style>
    <IntlProvider locale="zh" messages={editorMessages}>
      <EditorCatalogProvider>
        <ConfigProvider locale={zhCN} theme={{ algorithm: mode === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm }} getPopupContainer={(trigger) => trigger?.closest<HTMLElement>(".ant-popover, .ant-dropdown") ?? host.current ?? document.body}>
          <App className={mode === "dark" ? "dark" : undefined} style={values}>
            <header className="ds-editor-heading"><div><h3>编辑器</h3></div><button type="button" onClick={() => onSelectToken("--background")}>检查背景</button></header>
            <div className="ds-editor-tabs" role="tablist" aria-label="编辑器模块视图">{moduleViews.map((item) => <button type="button" role="tab" id={`ds-editor-tab-${item.id}`} aria-controls={`ds-editor-panel-${item.id}`} aria-selected={view === item.id} key={item.id} onClick={() => setView(item.id)}>{item.label}</button>)}</div>
            <EditorWorkspace view={view} />
            <section id="ds-editor-panel-icons" role="tabpanel" aria-labelledby="ds-editor-tab-icons" hidden={view !== "icons"}><EditorIconGallery mode={mode} /></section>
            <section id="ds-editor-panel-contracts" role="tabpanel" aria-labelledby="ds-editor-tab-contracts" hidden={view !== "contracts"}><EditorContracts /></section>
          </App>
        </ConfigProvider>
      </EditorCatalogProvider>
    </IntlProvider>
  </div>;
}

function EditorCatalogProvider({ children }: { children: ReactNode }) {
  const labels = useMessages(clientAdminEditorMessages);
  return <EditorMessagesProvider messages={labels}>{children}</EditorMessagesProvider>;
}

function EditorWorkspace({ view }: { view: string }) {
  const t = useMessages(clientAdminEditorMessages);
  const [scene, setScene] = useState("document");
  const [readOnly, setReadOnly] = useState(false);
  const [failure, setFailure] = useState<TiptapErrorNotice | null>(null);
  const [snapshot, setSnapshot] = useState({ html: "", json: "" });
  const editor = useEditor({
    immediatelyRender: false,
    enableContentCheck: true,
    extensions: [
      ...getTiptapBaseExtensions({
        alertBlockExtension: AlertBlockEditorExtension,
        imageExtension: Image.configure({ allowBase64: true }),
        starterKitConfig: { link: { openOnClick: false, enableClickSelection: true } },
      }),
      Markdown,
      PasteMarkdown.configure({ errorMessage: t.errorPasteMarkdown() }),
      NodeBackground,
      LocalMediaFixture,
    ],
    content: toEditableTiptapDoc(editorFixture),
    editorProps: { attributes: { "aria-label": "本地编辑内容", role: "textbox", "aria-multiline": "true", class: "ds-editor-document" } },
    onCreate: ({ editor: active }) => setSnapshot({ html: active.getHTML(), json: JSON.stringify(active.getJSON(), null, 2) }),
    onUpdate: ({ editor: active }) => setSnapshot({ html: active.getHTML(), json: JSON.stringify(active.getJSON(), null, 2) }),
    onContentError: ({ error }) => setFailure({ id: "fixture-content", message: "文档不符合编辑器 schema", description: error.message }),
  });
  const context = useMemo(() => ({ editor }), [editor]);
  useEffect(() => subscribeToTiptapErrors(setFailure), []);

  function loadScene() {
    const selected = editorScenes.find((item) => item.id === scene);
    if (editor && selected) {
      editor.commands.setContent(selected.content);
      editor.commands.focus("start");
      setFailure(null);
    }
  }
  function setEditable(nextReadOnly: boolean) {
    setReadOnly(nextReadOnly);
    editor?.setEditable(!nextReadOnly);
  }
  function pasteMarkdown() {
    if (!editor || !editor.isEditable) {
      return;
    }
    // Dispatch the real clipboard event so PasteMarkdown's ProseMirror plugin runs.
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", markdownFixture);
    editor.commands.focus("end");
    editor.view.dom.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }

  return <EditorContext.Provider value={context}>
    <section id="ds-editor-panel-edit" role="tabpanel" aria-labelledby="ds-editor-tab-edit" hidden={view !== "edit"}>
      <div className="ds-editor-actions ds-editor-scene-controls">
        <select aria-label="编辑样本" value={scene} onChange={(event) => setScene(event.target.value)}>{editorScenes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
        <button type="button" disabled={!editor || readOnly} onClick={loadScene}>载入样本</button>
        <button type="button" disabled={!editor || readOnly} onClick={pasteMarkdown}>粘贴 Markdown 样本</button>
        <label><input type="checkbox" checked={readOnly} onChange={(event) => setEditable(event.target.checked)} />只读</label>
      </div>
      {failure && <Alert type="error" showIcon message={failure.message} description={failure.description} closable onClose={() => setFailure(null)} />}
      <div className="ds-editor-surface simple-editor-wrapper" data-editor-readonly={readOnly} data-design-source={editorSourcePaths("extensions/")}>
        <EditorToolbar />
        <div className="ds-editor-document-scroll" data-design-source={editorSourcePaths("nodes/").split(" ").filter((path) => !path.includes("code-block-static-extension")).join(" ")}><EditorContent editor={editor} /></div>
      </div>
      <div className="ds-editor-caption"><span role="status">{readOnly ? "只读文档" : "本地编辑中"}</span></div>
      <details className="ds-editor-json"><summary>当前文档 JSON</summary><pre aria-label="当前文档 JSON">{snapshot.json}</pre></details>
    </section>
    <EditorStaticPreview view={view} html={snapshot.html} />
  </EditorContext.Provider>;
}

function EditorStaticPreview({ view, html }: { view: string; html: string }) {
  const [staticSource, setStaticSource] = useState("fixture");
  const isFixture = staticSource === "fixture";
  const sourcePath = isFixture ? "packages/ui/src/editor/nodes/code-block-node/code-block-static-extension.ts" : undefined;
  const markup = { __html: isFixture ? staticFixture : html };
  return <section id="ds-editor-panel-static" role="tabpanel" aria-labelledby="ds-editor-tab-static" hidden={view !== "static"}>
    <div className="ds-editor-actions"><label>静态内容<select aria-label="静态内容来源" value={staticSource} onChange={(event) => setStaticSource(event.target.value)}><option value="fixture">完整 canonical 样本</option><option value="current">当前本地文档</option></select></label><span>{isFixture ? "完整样本" : "当前内容"}</span></div>
    <div id="editor-static" className="ds-editor-static-scroll" data-design-source={sourcePath}><div className="tiptap ProseMirror ds-editor-document" data-static-source={staticSource} dangerouslySetInnerHTML={markup} /></div>
  </section>;
}

// Read only canonical declaration blocks; the source files also contain global resets.
// Rebinding those blocks preserves one token source without leaking :root into the shell.
function scopeTokenDeclarations(source: string): string {
  return [...source.matchAll(/(:root|\.dark)\s*\{([^{}]*)\}/g)].map((match) => `${match[1] === ":root" ? ".ds-editor-module" : ".ds-editor-module.dark"} {${match[2]}}`).join("\n");
}
